import type { LookColors, MakeupStyle, Point3 } from "@/types/beauty";

type Rgb = [number, number, number];
const hex = (rgb: number[]) =>
  `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
const luma = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;

function sample(image: HTMLCanvasElement, landmarks: Point3[], indices: number[]): Rgb {
  const context = image.getContext("2d")!;
  const radius = Math.max(1, Math.round(Math.abs(landmarks[454].x - landmarks[234].x) * 0.02));
  const pixels: Rgb[] = [];
  for (const i of indices) {
    const x = Math.max(0, Math.round(landmarks[i].x) - radius);
    const y = Math.max(0, Math.round(landmarks[i].y) - radius);
    const { data } = context.getImageData(x, y, radius * 2 + 1, radius * 2 + 1);
    for (let k = 0; k < data.length; k += 4) pixels.push([data[k], data[k + 1], data[k + 2]]);
  }
  const median = (c: number) => pixels.map((p) => p[c]).sort((a, b) => a - b)[pixels.length >> 1];
  return [median(0), median(1), median(2)];
}

/** 사진에서 립·볼·피부색을 뽑는다. 조명이 섞인 색이라 피부색과의 차이로만 쓴다. */
export function readLookColors(image: HTMLCanvasElement, landmarks: Point3[]): LookColors {
  const skin = sample(image, landmarks, [151, 9, 199]);
  const brow = sample(image, landmarks, [105, 334, 52, 282]);
  return {
    skin: hex(skin),
    lip: hex(sample(image, landmarks, [17, 14, 0])),
    cheek: hex(sample(image, landmarks, [50, 280, 205, 425])),
    contrast: Math.round(luma(skin) - luma(brow)),
  };
}

const parse = (color: string): Rgb => {
  const n = parseInt(color.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** 추구미 사진의 색을 내 얼굴에 얹을 화장으로 바꾼다. */
export function lookFromColors(colors: LookColors): MakeupStyle {
  const skin = parse(colors.skin);
  const cheek = parse(colors.cheek);
  // 볼이 피부보다 얼마나 붉은지만 남기고 밝기 차이는 뺀다.
  const tint = cheek.map((v, i) => v / Math.max(1, skin[i]));
  const strongest = Math.max(...tint);
  return {
    id: "reference",
    name: "추구미 화장",
    mood: "추구미 사진에서 뽑은 색",
    description: "추구미의 립과 볼 색을 그대로 얹었어요.",
    tags: [],
    lip: { color: colors.lip, opacity: 0.85, blend: "color" },
    blush: { color: hex(tint.map((v) => 255 * Math.pow(v / strongest, 2))), opacity: 0.6, placement: "undereye" },
    shadow: { color: "#C08A72", opacity: 0.22 },
    liner: { color: "#33211B", opacity: 0.6, wing: 0.07 },
  };
}
