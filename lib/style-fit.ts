import { MAKEUP_STYLES } from "./makeup-styles";
import type { FaceComparison, StyleFit, StyleFitGrade } from "@/types/beauty";

/**
 * 무드마다 잘 어울리는 이목구비의 중심값. 연구로 정해진 값이 아니라 앱이 정한 스타일 기준이다.
 * [중심값, 이만큼 벗어나면 50점]
 */
type Trait = "eye-tilt" | "eye-open" | "eye-gap" | "lip-fullness" | "brow-angle";
interface Mood {
  id: string;
  name: string;
  why: string;
  makeupId: string;
  traits: Record<Trait, [number, number]>;
}

const MOODS: Mood[] = [
  { id: "lovely", name: "러블리 로맨틱", why: "가까이 모인 동그란 눈과 작은 입술에 볼 화장이 살아나요", makeupId: "stage-glow",
    traits: { "eye-tilt": [4, 4], "eye-open": [41, 5], "eye-gap": [106, 14], "lip-fullness": [33, 7], "brow-angle": [-13, 6] } },
  { id: "natural", name: "내추럴 우아", why: "여유 있는 눈 사이와 도톰한 입술이 힘을 뺀 화장에서 돋보여요", makeupId: "clean-girl",
    traits: { "eye-tilt": [5, 4], "eye-open": [37, 5], "eye-gap": [130, 14], "lip-fullness": [43, 7], "brow-angle": [-11, 6] } },
  { id: "chic", name: "시크 모던", why: "길고 올라간 눈매가 음영 화장과 잘 맞아요", makeupId: "city-smoky",
    traits: { "eye-tilt": [9, 4], "eye-open": [31, 5], "eye-gap": [118, 14], "lip-fullness": [36, 7], "brow-angle": [-7, 6] } },
  { id: "glam", name: "클래식 글램", why: "도톰한 입술과 올라간 눈꼬리가 진한 립을 받쳐 줘요", makeupId: "red-carpet",
    traits: { "eye-tilt": [8, 4], "eye-open": [39, 5], "eye-gap": [116, 14], "lip-fullness": [47, 7], "brow-angle": [-15, 6] } },
  { id: "fresh", name: "맑은 동안", why: "넓은 눈 사이와 내려간 눈꼬리가 어려 보이는 볼 화장과 어울려요", makeupId: "sunset-trip",
    traits: { "eye-tilt": [0, 4], "eye-open": [42, 5], "eye-gap": [142, 14], "lip-fullness": [38, 7], "brow-angle": [-9, 6] } },
];

const TRAIT_NAMES: Record<Trait, string> = {
  "eye-tilt": "눈꼬리 각도",
  "eye-open": "눈 모양",
  "eye-gap": "눈 사이",
  "lip-fullness": "입술 두께",
  "brow-angle": "눈썹 각도",
};
const TRAITS = Object.keys(TRAIT_NAMES) as Trait[];

/** 엄격한 기준: 80점이 넘어야 "잘 어울림"이다. */
export const gradeFit = (score: number): StyleFitGrade => (score >= 80 ? "A" : score >= 65 ? "B" : score >= 50 ? "C" : "D");

export function diagnoseStyle({ features }: FaceComparison): StyleFit {
  const usable = TRAITS.filter((id) => features.find((f) => f.id === id)?.reliable);
  const value = (id: Trait, who: "mine" | "target") => features.find((f) => f.id === id)![who];
  const points = (mood: Mood, id: Trait, who: "mine" | "target") => {
    const [center, half] = mood.traits[id];
    return 100 * Math.pow(0.5, Math.abs(value(id, who) - center) / half);
  };
  const score = (mood: Mood, who: "mine" | "target") =>
    Math.round(usable.reduce((sum, id) => sum + points(mood, id, who), 0) / Math.max(1, usable.length));

  const moods = MOODS.map((mood) => {
    const mine = score(mood, "mine");
    const sorted = [...usable].sort((a, b) => points(mood, b, "mine") - points(mood, a, "mine"));
    return {
      id: mood.id,
      name: mood.name,
      why: mood.why,
      score: mine,
      grade: gradeFit(mine),
      strengths: sorted.filter((id) => points(mood, id, "mine") >= 75).map((id) => TRAIT_NAMES[id]),
      gaps: sorted.filter((id) => points(mood, id, "mine") < 50).map((id) => TRAIT_NAMES[id]),
      makeup: MAKEUP_STYLES.find((style) => style.id === mood.makeupId)!,
    };
  }).sort((a, b) => b.score - a.score);
  const targetMood = [...MOODS].sort((a, b) => score(b, "target") - score(a, "target"))[0];
  return { moods, targetMoodId: targetMood.id };
}
