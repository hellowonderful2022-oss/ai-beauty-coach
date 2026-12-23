/** 진단 장비처럼 보이도록 대비를 높인 블루 톤 이미지를 만든다. */
const STOPS: [number, number, number][] = [
  [3, 8, 22],
  [12, 44, 104],
  [52, 128, 214],
  [214, 243, 255],
];
const KEEP_ORIGINAL = 0.14;

const RAMP = Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  // S 커브로 대비 강조
  const contrast = v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v);
  const position = (v * 0.35 + contrast * 0.65) * (STOPS.length - 1);
  const index = Math.min(STOPS.length - 2, Math.floor(position));
  const t = position - index;
  return STOPS[index].map((c, k) => c + (STOPS[index + 1][k] - c) * t);
});

export function toBlueTone(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const luma = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    for (let k = 0; k < 3; k++) {
      data[i + k] = RAMP[luma][k] * (1 - KEEP_ORIGINAL) + data[i + k] * KEEP_ORIGINAL;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
