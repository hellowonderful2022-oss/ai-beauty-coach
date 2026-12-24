import { applyMassage, averageSimilarity, reliableIds, MASSAGE_MAX_WIDTH_MM } from "./face-comparison";
import type { FaceComparison, FaceEffort, FaceEffortId, FrontalFace } from "@/types/beauty";

/** 이보다 적게 가까워지면 효과가 없는 것으로 본다(%p). */
const MIN_GAIN = 0.5;
const STEPS = 8;

interface Rule {
  id: FaceEffortId;
  label: string;
  /** 값마다 [최소, 최대] mm. 화장으로 흔히 조절하는 정도로 잡은 가정이다. */
  ranges: [number, number][];
  /** 값마다 근거가 되는 비교 항목. 판정 보류된 항목이면 그 값은 조절하지 않는다 */
  basis: string[];
  apply: (face: FrontalFace, values: number[]) => FrontalFace;
  describe: (values: number[]) => string;
  minutes: string;
  onPhoto: boolean;
}

/** 한 점과 주변을 부드럽게 옮긴다. dx는 얼굴 바깥쪽이 양수, dy는 위쪽이 양수. */
function nudge(face: FrontalFace, indices: number[], radius: number, dx: number, dy: number): FrontalFace {
  if (!dx && !dy) return face;
  const anchors = indices.map((i) => face[i]);
  return face.map((p) => {
    const near = Math.min(...anchors.map((a) => Math.hypot(a.x - p.x, a.y - p.y)));
    const weight = Math.exp(-((near / radius) ** 2));
    return { ...p, x: p.x + Math.sign(p.x) * dx * weight, y: p.y - dy * weight };
  });
}

const RULES: Rule[] = [
  {
    id: "brow",
    label: "눈썹 정리",
    ranges: [[-3, 3], [-2, 2]],
    basis: ["brow-angle", "brow-arch"],
    apply: (face, [tail, arch]) => nudge(nudge(face, [70, 300], 9, 0, tail), [105, 334], 8, 0, arch),
    describe: ([tail, arch]) =>
      [
        tail > 0 && "꼬리 아래쪽 털을 정리하고 끝을 조금 위로 그려요",
        tail < 0 && "꼬리 위쪽을 정리하고 끝을 조금 아래로 그려요",
        arch > 0 && "산 위쪽을 살짝 채워 높여요",
        arch < 0 && "산 위쪽을 다듬어 완만하게 만들어요",
      ].filter(Boolean).join(". "),
    minutes: "5분",
    onPhoto: true,
  },
  {
    id: "liner",
    label: "눈꼬리 라인",
    ranges: [[0, 4], [-2, 2]],
    basis: ["eye-gap", "eye-tilt"],
    apply: (face, [length, lift]) => nudge(face, [33, 263], 5, length, lift),
    describe: ([length, lift]) =>
      [
        length > 0 && `눈꼬리 라인을 ${length}mm쯤 길게 빼요`,
        lift > 0 && "끝은 살짝 위로 올려요",
        lift < 0 && "끝은 올리지 말고 아래로 자연스럽게 떨어뜨려요",
      ].filter(Boolean).join(". "),
    minutes: "5분",
    onPhoto: true,
  },
  {
    id: "lip",
    label: "립 라인",
    ranges: [[-1.2, 1.2], [0, 1.5]],
    basis: ["lip-fullness", "mouth-corner"],
    apply: (face, [full, corner]) =>
      nudge(nudge(nudge(face, [0], 7, 0, full), [17], 7, 0, -full), [61, 291], 5, 0, corner),
    describe: ([full, corner]) =>
      [
        full > 0 && "입술선보다 살짝 바깥까지 발라 도톰하게 보이게 해요",
        full < 0 && "가장자리를 컨실러로 눌러 안쪽 위주로 발라요",
        corner > 0 && "입꼬리를 살짝 올려 그려요",
      ].filter(Boolean).join(". "),
    minutes: "2분",
    onPhoto: true,
  },
  {
    id: "shading",
    label: "음영(셰이딩)",
    ranges: [[0, 2], [0, 5], [0, 3]],
    basis: ["nose-width", "face-length", "face-length"],
    apply: (face, [nose, forehead, chin]) =>
      nudge(nudge(nudge(face, [129, 358], 6, -nose, 0), [10], 26, 0, -forehead), [152], 25, 0, chin),
    describe: ([nose, forehead, chin]) =>
      [
        nose > 0 && "콧볼 옆에 옅게 넣어요",
        forehead > 0 && "이마 위 머리선에 넣어 얼굴이 짧아 보이게 해요",
        chin > 0 && "턱끝 아래에 살짝 넣어요",
      ].filter(Boolean).join(". "),
    minutes: "3분",
    onPhoto: true,
  },
  {
    id: "massage",
    label: "마사지 8주",
    ranges: [[0, 1]],
    basis: ["jaw-width"],
    apply: (face, [amount]) => {
      const after = applyMassage(face);
      return face.map((p, i) => ({ ...p, x: p.x + (after[i].x - p.x) * amount }));
    },
    describe: () => `부기가 빠지면 폭이 최대 ${MASSAGE_MAX_WIDTH_MM}mm 줄 수 있어요`,
    minutes: "매일 10분",
    onPhoto: false,
  },
];

const RULE = Object.fromEntries(RULES.map((rule) => [rule.id, rule])) as Record<FaceEffortId, Rule>;

/** 화장과 마사지로 할 수 있는 범위 안에서 추구미에 가장 가까워지는 정도를 찾는다. */
export function planEfforts(comparison: FaceComparison): FaceEffort[] {
  const { mine, target } = comparison;
  const ids = reliableIds(comparison);
  const start = averageSimilarity(mine, target, ids);
  return RULES.map((rule) => {
    const values = rule.ranges.map(() => 0);
    let best = start;
    rule.ranges.forEach(([min, max], k) => {
      if (!ids.includes(rule.basis[k])) return;
      for (let step = 0; step <= STEPS; step++) {
        const trial = [...values];
        trial[k] = Math.round((min + ((max - min) * step) / STEPS) * 10) / 10;
        const score = averageSimilarity(rule.apply(mine, trial), target, ids);
        if (score > best + 0.05) {
          best = score;
          values[k] = trial[k];
        }
      }
    });
    const useful = best - start >= MIN_GAIN;
    return {
      id: rule.id,
      label: rule.label,
      how: useful ? rule.describe(values) : "",
      minutes: rule.minutes,
      values: useful ? values : values.map(() => 0),
      gain: useful ? Math.round((best - start) * 10) / 10 : 0,
      onPhoto: rule.onPhoto,
    };
  }).sort((a, b) => b.gain - a.gain);
}

/** 고른 노력을 모두 더한 얼굴과 닮은 정도 */
export function applyEfforts(comparison: FaceComparison, efforts: FaceEffort[]) {
  const { mine, target } = comparison;
  const face = efforts.reduce((current, { id, values }) => RULE[id].apply(current, values), mine);
  return { face, similarity: Math.round(averageSimilarity(face, target, reliableIds(comparison))) };
}
