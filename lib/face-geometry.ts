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

/** 휴대폰 카메라의 초점거리 ÷ 사진 대각선(35mm 환산 26mm 렌즈). */
const FOCAL_PER_DIAGONAL = 0.6;
/** 성인 얼굴 폭으로 볼 수 있는 범위. 홍채 자로 잰 폭이 이보다 좁으면 가까이서 찍어 옆선이 말려 들어간 것이다. */
const PLAUSIBLE_WIDTH_MM = { min: 125, max: 140 };

export interface Straightened {
  landmarks: Point3[];
  /** 보정 전 얼굴 폭(mm). 좁을수록 가까이서 찍은 사진이다 */
  measuredWidthMm: number;
  corrected: boolean;
}

/**
 * 가까이서 찍은 셀카의 원근 왜곡을 편다. 렌즈에서 먼 귀·턱선은 작게, 가까운 코는 크게 찍힌 것을 되돌린다.
 * 초점거리는 가정이므로 얼굴 폭이 평균(약 140mm)을 넘지 않을 만큼만 편다.
 */
export function straightenSelfie(landmarks: Point3[], width: number, height: number): Straightened {
  const scale = pixelsPerMm(landmarks);
  const faceWidth = (points: Point3[]) => distance(points[234], points[454]) / scale;
  const measuredWidthMm = Math.round(faceWidth(landmarks));
  if (landmarks.length < 478 || measuredWidthMm >= PLAUSIBLE_WIDTH_MM.min) {
    return { landmarks, measuredWidthMm, corrected: false };
  }
  const near = (FOCAL_PER_DIAGONAL * Math.hypot(width, height)) / scale;
  const irisZ = (landmarks[468].z + landmarks[473].z) / 2;
  const at = (distanceMm: number) =>
    landmarks.map((p) => {
      const k = 1 + (p.z - irisZ) / scale / distanceMm;
      return { x: width / 2 + (p.x - width / 2) * k, y: height / 2 + (p.y - height / 2) * k, z: p.z };
    });
  let distanceMm = near;
  while (faceWidth(at(distanceMm)) > PLAUSIBLE_WIDTH_MM.max) distanceMm *= 1.03;
  return { landmarks: at(distanceMm), measuredWidthMm, corrected: true };
}
