import { MIRROR_INDEX } from "./face-mesh";
import type { Point3, SkinArea, VolumeLossArea } from "@/types/beauty";

/**
 * 부위 이름 → 얼굴 위 위치. 랜드마크 인덱스는 화면 왼쪽 얼굴 기준이며,
 * 반대쪽은 대칭 짝으로 자동 계산한다.
 */
const VOLUME_LANDMARKS: Record<VolumeLossArea, number[]> = {
  옆볼: [187, 147, 207, 192, 214],
  팔자: [206, 203, 216],
  눈밑: [230, 119, 120, 101],
  관자: [68, 71, 21, 54],
  턱선: [172, 136, 135, 169],
};

const SKIN_LANDMARKS: Record<SkinArea, { points: number[]; paired: boolean }> = {
  볼: { points: [117, 101, 36, 205, 123], paired: true },
  이마: { points: [108, 337, 151, 9], paired: false },
  코: { points: [5, 4, 45, 275], paired: false },
  입술: { points: [61, 291, 0, 17], paired: false },
  "코 옆": { points: [129, 102, 203, 142], paired: true },
  입가: { points: [57, 43, 202, 212], paired: true },
  턱: { points: [201, 421, 199, 175], paired: false },
};

export interface FaceRegion {
  center: Point3;
  /** 부위를 감싸는 사각형의 반폭/반높이 */
  halfWidth: number;
  halfHeight: number;
}

function toRegion(landmarks: Point3[], indices: number[]): FaceRegion {
  const points = indices.map((i) => landmarks[i]);
  const mean = (key: keyof Point3) => points.reduce((sum, p) => sum + p[key], 0) / points.length;
  const span = (key: "x" | "y") => {
    const values = points.map((p) => p[key]);
    return (Math.max(...values) - Math.min(...values)) / 2;
  };
  return {
    center: { x: mean("x"), y: mean("y"), z: mean("z") },
    halfWidth: span("x"),
    halfHeight: span("y"),
  };
}

const mirrored = (indices: number[]) => indices.map((i) => MIRROR_INDEX[i]);

/** [화면 왼쪽, 화면 오른쪽] */
export function volumeRegions(landmarks: Point3[], area: VolumeLossArea): [FaceRegion, FaceRegion] {
  const indices = VOLUME_LANDMARKS[area];
  return [toRegion(landmarks, indices), toRegion(landmarks, mirrored(indices))];
}

/** 좌우가 있는 부위는 2개, 가운데 부위는 1개 */
export function skinRegions(landmarks: Point3[], area: SkinArea): FaceRegion[] {
  const { points, paired } = SKIN_LANDMARKS[area];
  const left = toRegion(landmarks, points);
  return paired ? [left, toRegion(landmarks, mirrored(points))] : [left];
}

/** 처진 부위를 끌어올릴 방향의 기준점(양쪽 관자) */
export function liftAnchors(landmarks: Point3[]): [Point3, Point3] {
  return [landmarks[127], landmarks[MIRROR_INDEX[127]]];
}

const HAIRLINE = [127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356];

/**
 * 메쉬는 이마에서 끝나므로 두피선은 얼굴 중심에서 바깥으로 늘려 추정한다.
 * height 0이 헤어라인, 1이 정수리.
 */
export function scalpLine(landmarks: Point3[], height: number): Point3[] {
  const base = landmarks[168];
  const faceHeight = Math.hypot(
    landmarks[10].x - landmarks[152].x,
    landmarks[10].y - landmarks[152].y,
  );
  const up = {
    x: (landmarks[10].x - landmarks[152].x) / faceHeight,
    y: (landmarks[10].y - landmarks[152].y) / faceHeight,
  };
  return HAIRLINE.map((index, i) => {
    const p = landmarks[index];
    const arch = Math.sin((i / (HAIRLINE.length - 1)) * Math.PI);
    const rise = height * faceHeight * 0.3 * Math.sqrt(arch);
    return {
      x: p.x + (p.x - base.x) * 0.06 * height * arch + up.x * rise,
      y: p.y + up.y * rise,
      z: p.z,
    };
  });
}
