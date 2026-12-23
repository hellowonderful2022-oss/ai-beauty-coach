import { MESH_VERTEX_COUNT, MIRROR_INDEX } from "./face-mesh";
import type { FaceMeasurements, Point3 } from "@/types/beauty";

const deg = (rad: number) => (rad * 180) / Math.PI;

/** 얼굴 폭 대비 평균 어긋남이 이 비율이면 100점으로 본다. */
const FULL_SCALE_DEVIATION = 0.08;

/**
 * 좌우 짝 랜드마크로 얼굴의 대칭면을 찾고, 한쪽을 반대쪽에 비췄을 때의 어긋남을 잰다.
 * 대칭면을 얼굴에서 직접 구하므로 고개를 살짝 돌리거나 기울여도 값이 크게 흔들리지 않는다.
 * 의료용 계측이 아니라 매일의 변화를 비교하기 위한 참고 지표다.
 */
export function measureFace(landmarks: Point3[]): Omit<FaceMeasurements, "pores"> {
  const pairs: [Point3, Point3][] = [];
  for (let i = 0; i < MESH_VERTEX_COUNT; i++) {
    const j = MIRROR_INDEX[i];
    if (i < j) pairs.push([landmarks[i], landmarks[j]]);
  }

  // 짝을 잇는 벡터의 합 = 대칭면의 법선 (항상 이미지 왼쪽 → 오른쪽)
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
  for (const [a, b] of pairs) {
    const sign = b.x >= a.x ? 1 : -1;
    nx += sign * (b.x - a.x);
    ny += sign * (b.y - a.y);
    nz += sign * (b.z - a.z);
    cx += (a.x + b.x) / 2;
    cy += (a.y + b.y) / 2;
    cz += (a.z + b.z) / 2;
  }
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length; ny /= length; nz /= length;
  cx /= pairs.length; cy /= pairs.length; cz /= pairs.length;

  let sum = 0;
  let width = 0;
  for (const [a, b] of pairs) {
    const d = 2 * ((a.x - cx) * nx + (a.y - cy) * ny + (a.z - cz) * nz);
    sum += Math.hypot(a.x - d * nx - b.x, a.y - d * ny - b.y, a.z - d * nz - b.z);
    width = Math.max(width, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  }
  const deviation = sum / pairs.length / (width || 1);

  return {
    asymmetryScore: Math.min(100, Math.round((deviation / FULL_SCALE_DEVIATION) * 100)),
    yawDeg: Math.round(deg(Math.atan2(nz, nx))),
    rollDeg: Math.round(deg(Math.atan2(ny, nx))),
  };
}

/** 사람의 홍채 가로 지름은 평균 11.7mm로 거의 일정해서 실제 크기의 기준이 된다. */
const IRIS_MM = 11.7;
/** 홍채 좌표가 없을 때(468점 메쉬) 쓰는 평균 얼굴 폭 */
const AVERAGE_FACE_WIDTH_MM = 140;

const distance = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y);

/** 1mm가 몇 픽셀인지 추정한다. */
export function pixelsPerMm(landmarks: Point3[]): number {
  if (landmarks.length >= 478) {
    return (distance(landmarks[469], landmarks[471]) + distance(landmarks[474], landmarks[476])) / 2 / IRIS_MM;
  }
  return distance(landmarks[234], landmarks[454]) / AVERAGE_FACE_WIDTH_MM;
}
