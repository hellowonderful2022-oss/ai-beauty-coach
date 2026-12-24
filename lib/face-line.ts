import { pixelsPerMm } from "./face-geometry";
import type { SkinMask } from "./face-segmenter";
import type { FaceLine, FaceLineGrade, Point3 } from "@/types/beauty";

/** 윤곽선이 안으로 이만큼(mm) 들어가면 꺼짐으로 본다. 앱이 정한 기준이다. */
export const LINE_LIMITS_MM = { slight: 1, clear: 3 };
/** 홍채 자로 잰 얼굴 폭이 이보다 좁으면 너무 가까이서 찍은 사진이다. */
const MIN_WIDTH_MM = 125;
const ROWS = 160;

const grade = (depth: number): FaceLineGrade =>
  depth >= LINE_LIMITS_MM.clear ? "뚜렷한 꺼짐" : depth >= LINE_LIMITS_MM.slight ? "살짝 꺼짐" : "꺼짐 없음";

interface Edge {
  y: number;
  /** 얼굴 가운데에서 윤곽까지 */
  out: number;
}

/** 윤곽을 고무줄로 감쌌을 때 고무줄과 윤곽 사이의 틈. 땅콩처럼 들어간 곳에서만 커진다. */
export function hollowDepths(edges: Edge[]): number[] {
  const hull: Edge[] = [];
  for (const p of edges) {
    while (hull.length > 1) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      if ((b.out - a.out) * (p.y - a.y) > (p.out - a.out) * (b.y - a.y)) break;
      hull.pop();
    }
    hull.push(p);
  }
  let k = 0;
  return edges.map((p) => {
    while (k < hull.length - 2 && hull[k + 1].y < p.y) k++;
    const a = hull[k];
    const b = hull[Math.min(k + 1, hull.length - 1)];
    const t = b.y === a.y ? 0 : (p.y - a.y) / (b.y - a.y);
    return Math.max(0, a.out + (b.out - a.out) * t - p.out);
  });
}

export function measureFaceLine(mask: SkinMask, landmarks: Point3[]): FaceLine | null {
  if (landmarks.length < 478) return null;
  const scale = pixelsPerMm(landmarks);
  // 고개가 기울어도 되도록 얼굴의 세로축을 따라 훑는다.
  const top = landmarks[10];
  const chin = landmarks[152];
  const length = Math.hypot(chin.x - top.x, chin.y - top.y);
  const [dx, dy] = [(chin.x - top.x) / length, (chin.y - top.y) / length];
  const along = (p: Point3) => (p.x - top.x) * dx + (p.y - top.y) * dy;

  const depthOf = (side: 1 | -1, brow: number, cheek: number, jaw: number) => {
    const edges: Edge[] = [];
    for (let row = 0; row < ROWS; row++) {
      const y = (row / ROWS) * length;
      let last = -1;
      let clipped = false;
      for (let out = 0; out < length; out++) {
        const px = Math.round(top.x + dx * y + side * dy * out);
        const py = Math.round(top.y + dy * y - side * dx * out);
        if (px < 0 || py < 0 || px >= mask.width || py >= mask.height) {
          clipped = last >= out - 3;
          break;
        }
        if (mask.isSkin(px, py)) last = out;
        else if (last >= 0 && out - last > 2 * scale) break;
      }
      if (last > 0 && !clipped) edges.push({ y, out: last });
    }
    if (edges.length < ROWS / 2) return null;
    const smooth = edges.map((edge, i) => {
      const near = edges.slice(Math.max(0, i - 3), i + 4);
      return { y: edge.y, out: near.reduce((sum, e) => sum + e.out, 0) / near.length };
    });
    const depths = hollowDepths(smooth);
    const deepest = (from: number, to: number) =>
      Math.max(0, ...depths.filter((_, i) => smooth[i].y >= from && smooth[i].y < to)) / scale;
    const [browY, cheekY, jawY] = [brow, cheek, jaw].map((i) => along(landmarks[i]));
    return { temple: deepest(browY - 12 * scale, cheekY), cheek: deepest(cheekY, jawY) };
  };

  const left = depthOf(-1, 70, 234, 172);
  const right = depthOf(1, 300, 454, 397);
  if (!left || !right) return null;
  const zone = (a: number, b: number) => {
    const depthMm = Math.round(Math.max(a, b) * 10) / 10;
    return { depthMm, grade: grade(depthMm) };
  };
  const widthMm = Math.round(Math.hypot(landmarks[454].x - landmarks[234].x, landmarks[454].y - landmarks[234].y) / scale);
  return {
    temple: zone(left.temple, right.temple),
    cheek: zone(left.cheek, right.cheek),
    tooClose: widthMm < MIN_WIDTH_MM,
  };
}
