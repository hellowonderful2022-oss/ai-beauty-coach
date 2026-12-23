import { pixelsPerMm } from "./face-geometry";
import { MIRROR_INDEX } from "./face-mesh";
import type { Point3, PoreMeasurement } from "@/types/beauty";

/** 이보다 해상도가 낮으면 0.3mm 모공이 두세 픽셀뿐이라 재지 않는다. */
const MIN_PIXELS_PER_MM = 7;
/** 방향은 모공 하나가 네다섯 픽셀은 되어야 구분된다. */
const MIN_PIXELS_PER_MM_FOR_SHAPE = 14;
const PATCH_MM = 15;
const MIN_PORE_MM = 0.15;
const MAX_PORE_MM = 1;
const MIN_PORES = 12;
/** 코 옆 볼. 화면 왼쪽 기준 */
const CHEEK = [36, 205, 50];

export interface GrayPatch {
  data: Float32Array;
  size: number;
}

interface Pore {
  diameter: number;
  ratio: number;
  /** 긴 축의 각도(라디안). 0이 가로 */
  angle: number;
}

/** 볼 피부에서 주변보다 어두운 작은 점을 찾아 크기와 방향을 잰다. */
export function measurePores(image: HTMLCanvasElement, landmarks: Point3[]): PoreMeasurement | null {
  const scale = pixelsPerMm(landmarks);
  if (landmarks.length < 478 || scale < MIN_PIXELS_PER_MM) return null;
  const context = image.getContext("2d")!;
  const size = Math.round(PATCH_MM * scale);
  const roll = Math.atan2(landmarks[454].y - landmarks[234].y, landmarks[454].x - landmarks[234].x);

  const pores: Pore[] = [];
  const texture: Pore[] = [];
  let patches = 0;
  for (const indices of [CHEEK, CHEEK.map((i) => MIRROR_INDEX[i])]) {
    const x = Math.round(indices.reduce((sum, i) => sum + landmarks[i].x, 0) / indices.length - size / 2);
    const y = Math.round(indices.reduce((sum, i) => sum + landmarks[i].y, 0) / indices.length - size / 2);
    if (x < 0 || y < 0 || x + size > image.width || y + size > image.height) continue;
    const rgba = context.getImageData(x, y, size, size).data;
    const data = new Float32Array(size * size);
    // 모공과 피부의 대비가 가장 큰 초록 채널을 쓴다.
    for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 1];
    pores.push(...findPores({ data, size }, scale));
    // 밝은 점은 모공이 아니라 피부결이다. 그 방향을 빼야 잔결을 모공 방향으로 착각하지 않는다.
    texture.push(...findPores({ data: data.map((value) => 255 - value), size }, scale));
    patches++;
  }
  const areaCm2 = (patches * PATCH_MM * PATCH_MM) / 100;
  return summarizePores(pores, texture, roll, areaCm2, scale >= MIN_PIXELS_PER_MM_FOR_SHAPE);
}

function boxBlur({ data, size }: GrayPatch, radius: number): Float32Array {
  const pass = (source: Float32Array, step: number, line: number) => {
    const out = new Float32Array(source.length);
    for (let l = 0; l < size; l++) {
      const at = (i: number) => source[l * line + Math.min(size - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < size; i++) {
        out[l * line + i * step] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    return out;
  };
  return pass(pass(data, 1, size), size, 1);
}

export function findPores(patch: GrayPatch, scale: number): Pore[] {
  const { size } = patch;
  const background = boxBlur(patch, Math.max(3, Math.round(scale * 0.7)));
  const depth = patch.data.map((value, i) => background[i] - value);
  const deviation = Math.sqrt(depth.reduce((sum, v) => sum + v * v, 0) / depth.length);
  const threshold = Math.max(2, deviation);
  /** 가장 어두운 곳이 이만큼은 어두워야 잔결이 아닌 모공으로 본다 */
  const peak = Math.max(5, deviation * 2.5);

  const seen = new Uint8Array(depth.length);
  const pores: Pore[] = [];
  for (let start = 0; start < depth.length; start++) {
    if (seen[start] || depth[start] < threshold) continue;
    const stack = [start];
    const pixels: number[] = [];
    let touchesEdge = false;
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      pixels.push(i);
      const x = i % size;
      const y = (i - x) / size;
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) {
        touchesEdge = true;
        continue;
      }
      for (const next of [i - 1, i + 1, i - size, i + size]) {
        if (!seen[next] && depth[next] >= threshold) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    const diameter = (2 * Math.sqrt(pixels.length / Math.PI)) / scale;
    if (touchesEdge || pixels.length < 4 || pixels.every((i) => depth[i] < peak) || diameter < MIN_PORE_MM || diameter > MAX_PORE_MM) continue;

    let mx = 0, my = 0;
    for (const i of pixels) {
      mx += i % size;
      my += Math.floor(i / size);
    }
    mx /= pixels.length;
    my /= pixels.length;
    // 픽셀 하나의 자체 크기(1/12)를 더해 작은 점이 과하게 길쭉해지지 않게 한다.
    let xx = 1 / 12, yy = 1 / 12, xy = 0;
    for (const i of pixels) {
      const dx = (i % size) - mx;
      const dy = Math.floor(i / size) - my;
      xx += (dx * dx) / pixels.length;
      yy += (dy * dy) / pixels.length;
      xy += (dx * dy) / pixels.length;
    }
    const spread = Math.hypot((xx - yy) / 2, xy);
    const ratio = Math.sqrt(((xx + yy) / 2 + spread) / ((xx + yy) / 2 - spread));
    // 머리카락이나 주름처럼 지나치게 긴 것은 모공이 아니다.
    if (ratio > 2.8) continue;
    pores.push({ diameter, ratio, angle: Math.atan2(2 * xy, xx - yy) / 2 });
  }
  return pores;
}

/** 길쭉한 방향의 평균. x가 음수면 세로, 양수면 가로 */
function direction(pores: Pore[], roll: number) {
  // 각도는 180도마다 같으므로 두 배로 늘려 평균 낸다. 길쭉할수록 비중이 크다.
  let x = 0, y = 0;
  for (const { ratio, angle } of pores) {
    x += ((ratio - 1) * Math.cos(2 * (angle - roll))) / pores.length;
    y += ((ratio - 1) * Math.sin(2 * (angle - roll))) / pores.length;
  }
  return { x, y };
}

export function summarizePores(
  pores: Pore[],
  texture: Pore[],
  roll: number,
  areaCm2: number,
  shapeVisible: boolean,
): PoreMeasurement | null {
  if (pores.length < MIN_PORES) return null;
  const mean = (pick: (pore: Pore) => number) => pores.reduce((sum, p) => sum + pick(p), 0) / pores.length;
  const pore = direction(pores, roll);
  const grain = direction(texture, roll);
  const x = pore.x - grain.x;
  const directed = Math.hypot(x, pore.y - grain.y) > 0.15 && Math.abs(x) > 0.1;
  return {
    averageMm: Math.round(mean((p) => p.diameter) * 100) / 100,
    orientation: !shapeVisible ? null : !directed ? "원형" : x < 0 ? "세로형" : "가로형",
    elongation: Math.round(mean((p) => p.ratio) * 10) / 10,
    perCm2: Math.round(pores.length / areaCm2),
  };
}
