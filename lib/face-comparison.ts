import { CANONICAL_VERTICES, MESH_VERTEX_COUNT, MIRROR_INDEX } from "./face-mesh";
import { measureFace, pixelsPerMm, straightenSelfie } from "./face-geometry";
import type { FaceComparison, FaceFeatureComparison, FaceFeatureGroup, FrontalFace, Point3 } from "@/types/beauty";

type Vector = [number, number, number];
const toVector = (a: Point3, b: Point3): Vector => [b.x - a.x, b.y - a.y, b.z - a.z];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v: Vector): Vector => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** 고개 회전과 기울기를 없애 두 얼굴을 같은 정면 자세로 맞춘다. */
export function frontalize(landmarks: Point3[]): FrontalFace {
  const scale = pixelsPerMm(landmarks);
  // 좌우 짝을 잇는 방향을 모두 더하면 한두 점이 어긋나도 정면 방향이 흔들리지 않는다.
  const across: Vector = [0, 0, 0];
  MIRROR_INDEX.forEach((mirror, i) => {
    const left = CANONICAL_VERTICES[i].x < CANONICAL_VERTICES[mirror].x;
    if (left) toVector(landmarks[i], landmarks[mirror]).forEach((value, axis) => (across[axis] += value));
  });
  const right = unit(across);
  const down = toVector(landmarks[10], landmarks[152]);
  const lean = dot(down, right);
  const y = unit([down[0] - right[0] * lean, down[1] - right[1] * lean, down[2] - right[2] * lean]);
  const z = cross(right, y);
  const origin = landmarks[168];
  return landmarks.slice(0, MESH_VERTEX_COUNT).map((p) => {
    const v = toVector(origin, p);
    return { x: dot(v, right) / scale, y: dot(v, y) / scale, z: dot(v, z) / scale };
  });
}

/** 고개가 이보다 돌아가면 먼 쪽 절반은 가려져 모델이 추측한 값이 된다. */
const MAX_YAW_DEG = 12;

/** 사진에서 잘 보이는 쪽 절반을 반대쪽에 비춰 좌우 대칭인 정면 얼굴을 만든다. */
export function mirrorVisibleSide(landmarks: Point3[]): FrontalFace {
  const face = frontalize(landmarks);
  const span = (ear: number) => Math.abs(landmarks[ear].x - landmarks[168].x);
  const visible = span(234) > span(454) ? -1 : 1;
  // 옆모습에서는 깊이가 실제보다 얕게 추정되어 튀어나온 곳일수록 중심선이 옆으로 밀린다.
  // 좌우 짝의 가운데가 깊이에 따라 밀린 정도를 직선으로 구해 되돌린 뒤에 비춘다.
  const centers = face.map((p, i) => {
    const other = face[MIRROR_INDEX[i]];
    return { x: (p.x + other.x) / 2, z: (p.z + other.z) / 2 };
  });
  const meanX = centers.reduce((sum, p) => sum + p.x, 0) / centers.length;
  const meanZ = centers.reduce((sum, p) => sum + p.z, 0) / centers.length;
  const spread = centers.reduce((sum, p) => sum + (p.z - meanZ) ** 2, 0) || 1;
  const slope = centers.reduce((sum, p) => sum + (p.z - meanZ) * (p.x - meanX), 0) / spread;
  return face.map((p, i) => {
    const mirror = MIRROR_INDEX[i];
    if (mirror === i) return { ...p, x: 0 };
    const side = Math.sign(CANONICAL_VERTICES[i].x);
    const source = side === visible ? p : face[mirror];
    return { ...source, x: side * Math.abs(source.x - meanX - slope * (centers[i].z - meanZ)) };
  });
}

/* ── 마사지 후 예상 ───────────────────────────────────────── */

/**
 * 8주 동안 페이셜 롤러를 쓴 무작위 대조 시험(34명, 2025)에서 보고된 윤곽 감소가 약 3mm였다.
 * 이것을 얼굴 폭 전체의 최대치로 보고 양쪽에 나눈다. 뼈와 눈·코·입 위치는 바뀌지 않는다.
 */
export const MASSAGE_MAX_WIDTH_MM = 3;

const bump = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI));

export function applyMassage(face: FrontalFace): FrontalFace {
  const cheek = face[234].y;
  const chin = face[152].y;
  const halfWidth = (face[454].x - face[234].x) / 2;
  return face.map((p) => {
    const vertical = bump((p.y - cheek) / (chin - cheek));
    const outer = Math.min(1, Math.max(0, (Math.abs(p.x) / halfWidth - 0.35) / 0.35));
    return { ...p, x: p.x - (Math.sign(p.x) * MASSAGE_MAX_WIDTH_MM * vertical * outer) / 2 };
  });
}

/* ── 비율과 각도 ─────────────────────────────────────────── */

const deg = (radians: number) => (radians * 180) / Math.PI;
const gap = (face: FrontalFace, a: number, b: number) => Math.hypot(face[a].x - face[b].x, face[a].y - face[b].y);
/** 안쪽 점에서 바깥 점으로 갈 때 올라가면 양수. 좌우 평균 */
const rise = (face: FrontalFace, inner: number, outer: number) => {
  const one = (a: Point3, b: Point3) => deg(Math.atan2(a.y - b.y, Math.abs(b.x - a.x)));
  return (one(face[inner], face[outer]) + one(face[MIRROR_INDEX[inner]], face[MIRROR_INDEX[outer]])) / 2;
};
const both = (face: FrontalFace, a: number, b: number) =>
  (gap(face, a, b) + gap(face, MIRROR_INDEX[a], MIRROR_INDEX[b])) / 2;

interface Feature {
  id: string;
  group: FaceFeatureGroup;
  label: string;
  unit: "°" | "%";
  measure: (face: FrontalFace) => number;
  /** 이만큼 차이 나면 닮은 정도를 50점으로 본다 */
  half: number;
  /** [내가 더 클 때, 내가 더 작을 때] */
  words: [string, string];
  massage: string;
  /** 방향에 따라 다르면 [내가 더 클 때, 내가 더 작을 때] */
  makeup: string | [string, string];
  procedureIds: string[];
  /** 이 방향으로 다를 때만 시술을 보여 준다. 없으면 양쪽 모두 */
  procedureWhen?: "more" | "less";
}

const BONE = "뼈 비율이라 마사지로 바뀌지 않아요.";

const FEATURES: Feature[] = [
  { id: "face-length", group: "골격", label: "얼굴 길이 ÷ 폭", unit: "%", half: 12, words: ["얼굴이 더 길어요", "얼굴이 더 짧고 넓어요"],
    measure: (f) => (gap(f, 10, 152) / gap(f, 234, 454)) * 100, massage: BONE, makeup: "헤어라인과 턱 끝 또는 옆 광대에 음영을 넣어 길이를 조절해 보세요.", procedureIds: [] },
  { id: "jaw-width", group: "골격", label: "턱 폭 ÷ 얼굴 폭", unit: "%", half: 8, words: ["턱이 더 넓어요", "턱이 더 갸름해요"],
    measure: (f) => (gap(f, 172, 397) / gap(f, 234, 454)) * 100, massage: `부기가 빠지면 폭이 최대 ${MASSAGE_MAX_WIDTH_MM}mm 정도 줄 수 있어요. 뼈는 그대로예요.`, makeup: ["귀밑에서 턱선까지 셰이딩을 넣으면 좁아 보여요.", "이미 더 갸름하니 턱선 셰이딩은 빼도 돼요."], procedureIds: ["masseter-botox", "ultrasound-lifting"], procedureWhen: "more" },
  { id: "chin-angle", group: "골격", label: "턱끝 각도", unit: "°", half: 16, words: ["턱끝이 더 둥글어요", "턱끝이 더 뾰족해요"],
    measure: (f) => { const a = toVector(f[152], f[150]); const b = toVector(f[152], f[379]); return deg(Math.acos((a[0] * b[0] + a[1] * b[1]) / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1])))); }, massage: "턱 밑 부기만 조금 정리돼요.", makeup: "턱끝 양옆에 음영을 넣거나 가운데만 밝혀 모양을 잡아 보세요.", procedureIds: ["ultrasound-lifting"] },
  { id: "lower-face", group: "골격", label: "하관 ÷ 중안부", unit: "%", half: 18, words: ["하관이 더 길어요", "하관이 더 짧아요"],
    measure: (f) => (gap(f, 2, 152) / gap(f, 9, 2)) * 100, massage: BONE, makeup: "블러셔 위치를 올리거나 내려 중안부 비율을 조절해 보세요.", procedureIds: [] },
  { id: "brow-angle", group: "눈썹", label: "눈썹 각도", unit: "°", half: 8, words: ["눈썹꼬리가 더 올라가 있어요", "눈썹꼬리가 더 내려가 있어요"],
    measure: (f) => rise(f, 107, 70), massage: "이마 긴장을 풀면 인상이 부드러워지지만 각도는 거의 그대로예요.", makeup: "눈썹 정리와 펜슬만으로 거의 맞출 수 있어요.", procedureIds: ["brow-tattoo"] },
  { id: "brow-arch", group: "눈썹", label: "눈썹산 높이", unit: "%", half: 7, words: ["눈썹산이 더 높아요", "눈썹산이 더 완만해요"],
    measure: (f) => { const one = (a: number, m: number, b: number) => { const t = (f[m].x - f[a].x) / (f[b].x - f[a].x); return ((f[a].y + (f[b].y - f[a].y) * t - f[m].y) / gap(f, a, b)) * 100; }; return (one(107, 105, 70) + one(336, 334, 300)) / 2; }, massage: "마사지로 바뀌지 않아요.", makeup: "산 위쪽을 다듬거나 아래를 채워 높이를 조절해 보세요.", procedureIds: ["brow-tattoo"] },
  { id: "eye-tilt", group: "눈", label: "눈꼬리 각도", unit: "°", half: 5, words: ["눈꼬리가 더 올라가 있어요", "눈꼬리가 더 내려가 있어요"],
    measure: (f) => rise(f, 133, 33), massage: "눈꼬리 각도는 마사지로 바뀌지 않아요.", makeup: "아이라인 꼬리 방향으로 2~3° 정도 달라 보이게 할 수 있어요.", procedureIds: ["lateral-canthoplasty"] },
  { id: "eye-open", group: "눈", label: "눈 세로 ÷ 가로", unit: "%", half: 10, words: ["눈이 더 동그래요", "눈이 더 길어요"],
    measure: (f) => (both(f, 159, 145) / both(f, 33, 133)) * 100, massage: "눈 부기가 빠지면 조금 더 또렷해 보여요.", makeup: "속눈썹과 가운데 음영으로 동그랗게, 꼬리 라인으로 길게 보일 수 있어요.", procedureIds: ["ptosis-correction"], procedureWhen: "less" },
  { id: "eye-gap", group: "눈", label: "눈 사이 ÷ 눈 길이", unit: "%", half: 18, words: ["눈 사이가 더 넓어요", "눈 사이가 더 좁아요"],
    measure: (f) => (gap(f, 133, 362) / both(f, 33, 133)) * 100, massage: BONE, makeup: "눈머리나 눈꼬리 음영으로 간격을 조절해 보세요.", procedureIds: ["lateral-canthoplasty"] },
  { id: "nose-width", group: "코", label: "콧볼 폭 ÷ 얼굴 폭", unit: "%", half: 5, words: ["콧볼이 더 넓어요", "콧볼이 더 좁아요"],
    measure: (f) => (gap(f, 129, 358) / gap(f, 234, 454)) * 100, massage: "코 모양은 마사지로 바뀌지 않아요. 세게 누르지 마세요.", makeup: "콧볼 옆에 옅은 셰이딩을 넣으면 좁아 보여요.", procedureIds: ["alar-reduction"], procedureWhen: "more" },
  { id: "nose-length", group: "코", label: "코 길이 ÷ 얼굴 길이", unit: "%", half: 6, words: ["코가 더 길어요", "코가 더 짧아요"],
    measure: (f) => (gap(f, 168, 2) / gap(f, 10, 152)) * 100, massage: BONE, makeup: "하이라이터를 짧게 끊거나 길게 이어 길이를 조절해 보세요.", procedureIds: [] },
  { id: "mouth-corner", group: "입", label: "입꼬리 각도", unit: "°", half: 6, words: ["입꼬리가 더 올라가 있어요", "입꼬리가 더 내려가 있어요"],
    measure: (f) => { const center = (f[13].y + f[14].y) / 2; const one = (i: number) => deg(Math.atan2(center - f[i].y, Math.abs(f[i].x - f[13].x))); return (one(61) + one(291)) / 2; }, massage: "입 주변 긴장이 풀리면 편안해 보여요. 각도 변화는 작고 일시적이에요.", makeup: "입꼬리에 컨실러를 바르고 립 라인을 살짝 올려 그려 보세요.", procedureIds: ["mouth-corner-botox"], procedureWhen: "less" },
  { id: "lip-fullness", group: "입", label: "입술 두께 ÷ 입 폭", unit: "%", half: 14, words: ["입술이 더 도톰해요", "입술이 더 얇아요"],
    measure: (f) => (gap(f, 0, 17) / gap(f, 61, 291)) * 100, massage: "마사지로 두께는 바뀌지 않아요.", makeup: ["도톰한 건 장점이에요. 맞추고 싶으면 가장자리를 누르고 안쪽만 발라요.", "오버립과 가운데 글로스로 도톰하게 보일 수 있어요."], procedureIds: ["lip-filler"], procedureWhen: "less" },
];

export const measureFeatures = (face: FrontalFace): Record<string, number> =>
  Object.fromEntries(FEATURES.map((feature) => [feature.id, feature.measure(face)]));

const round = (value: number) => Math.round(value * 10) / 10;

/** 작을수록 엄격하다. 1이면 half만큼 차이 날 때 50점, 0.6이면 그 60%만 차이 나도 50점이다. */
const STRICTNESS = 0.6;

const closeness = (feature: Feature, a: number, b: number) =>
  100 * Math.pow(0.5, Math.abs(a - b) / (feature.half * STRICTNESS));

/** ids에 있는 항목만 평균 낸다. */
export function averageSimilarity(face: FrontalFace, target: FrontalFace, ids: string[]) {
  const used = FEATURES.filter((f) => ids.includes(f.id));
  return used.reduce((sum, f) => sum + closeness(f, f.measure(face), f.measure(target)), 0) / Math.max(1, used.length);
}

export const reliableIds = ({ features }: Pick<FaceComparison, "features">) =>
  features.filter((feature) => feature.reliable).map((feature) => feature.id);

export function compareFaces(
  mineLandmarks: Point3[],
  targetLandmarks: Point3[],
  /** 내 사진의 크기. 있으면 가까이서 찍은 왜곡을 편다 */
  size?: { width: number; height: number },
): FaceComparison {
  const straight = size
    ? straightenSelfie(mineLandmarks, size.width, size.height)
    : { landmarks: mineLandmarks, measuredWidthMm: 0, corrected: false };
  const asTaken = frontalize(mineLandmarks);
  const mine = frontalize(straight.landmarks);
  const targetYawDeg = measureFace(targetLandmarks).yawDeg;
  const targetMirrored = Math.abs(targetYawDeg) > MAX_YAW_DEG;
  const rawTarget = (targetMirrored ? mirrorVisibleSide : frontalize)(targetLandmarks);
  const ratio = gap(mine, 234, 454) / gap(rawTarget, 234, 454);
  const target = rawTarget.map((p) => ({ x: p.x * ratio, y: p.y * ratio, z: p.z * ratio }));

  const features = FEATURES.map((feature): FaceFeatureComparison => {
    const a = feature.measure(mine);
    const b = feature.measure(target);
    const similarity = Math.round(closeness(feature, a, b));
    return {
      id: feature.id,
      group: feature.group,
      label: feature.label,
      unit: feature.unit,
      mine: round(a),
      target: round(b),
      similarity,
      reliable: Math.abs(feature.measure(asTaken) - a) <= feature.half,
      difference: similarity >= 85 ? "거의 같아요" : feature.words[a > b ? 0 : 1],
      massage: feature.massage,
      makeup: typeof feature.makeup === "string" ? feature.makeup : feature.makeup[a > b ? 0 : 1],
      procedureIds:
        feature.procedureWhen && feature.procedureWhen !== (a > b ? "more" : "less") ? [] : feature.procedureIds,
    };
  });
  return {
    similarity: Math.round(averageSimilarity(mine, target, reliableIds({ features }))),
    features,
    mine,
    target,
    targetYawDeg,
    targetMirrored,
    selfieWidthMm: straight.corrected ? straight.measuredWidthMm : null,
  };
}
