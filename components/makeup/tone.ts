import type { Point3 } from "@/types/beauty";
import { EYES, LIP_OUTER, rgba, softFill, trace, type MakeupBase } from "./draw-makeup";

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
/** 파운데이션으로 가릴 수 있는 정도. 1이면 색 차이가 완전히 사라진다 */
const COVERAGE = 0.65;
/** 파운데이션을 바르면 칙칙해지지 않고 조금 화사해진다 */
const BRIGHTEN = 1.05;
const SHRINK = 24;

/** 붉은 기처럼 넓은 색 얼룩만 내 피부색 쪽으로 고르게 한다. 밝기와 피부결은 그대로 둔다. */
export function evenTone({ canvas, points }: MakeupBase): MakeupBase {
  const { width, height } = canvas;
  const make = (w: number, h: number) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const faceWidth = Math.abs(points[454].x - points[234].x);

  const mask = make(width, height);
  const maskContext = mask.getContext("2d")!;
  softFill(maskContext, "#fff", faceWidth * 0.06, (offset) => {
    trace(maskContext, points, OVAL, offset);
    maskContext.closePath();
  });
  maskContext.globalCompositeOperation = "destination-out";
  const holes = [LIP_OUTER, ...EYES.map(({ lid, crease }) => [...lid, ...[...crease].reverse()])];
  for (const hole of holes) {
    softFill(maskContext, "#fff", faceWidth * 0.03, (offset) => {
      trace(maskContext, points, hole, offset);
      maskContext.closePath();
    });
  }

  const small = make(Math.ceil(width / SHRINK), Math.ceil(height / SHRINK));
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  const blurred = make(width, height);
  const blurredContext = blurred.getContext("2d")!;
  blurredContext.imageSmoothingQuality = "high";
  blurredContext.drawImage(small, 0, 0, width, height);

  const out = make(width, height);
  const outContext = out.getContext("2d")!;
  outContext.drawImage(canvas, 0, 0);
  const image = outContext.getImageData(0, 0, width, height);
  const low = blurredContext.getImageData(0, 0, width, height).data;
  const cover = maskContext.getImageData(0, 0, width, height).data;
  const { data } = image;

  // 기준색: 붉어지기 쉬운 볼과 코를 뺀 이마·턱·턱선
  const base = [0, 0, 0];
  const anchors: Point3[] = [151, 9, 199, 172, 397, 58, 288].map((i) => points[i]);
  for (const p of anchors) {
    const i = (Math.round(p.y) * width + Math.round(p.x)) * 4;
    for (let c = 0; c < 3; c++) base[c] += low[i + c] / anchors.length;
  }
  const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
  const baseLuma = luma(base[0], base[1], base[2]);
  for (let i = 0; i < data.length; i += 4) {
    const amount = (cover[i + 3] / 255) * COVERAGE;
    if (!amount) continue;
    const ratio = luma(low[i], low[i + 1], low[i + 2]) / baseLuma;
    for (let c = 0; c < 3; c++) data[i + c] += (base[c] * ratio * BRIGHTEN - low[i + c]) * amount;
  }
  outContext.putImageData(image, 0, 0);
  return { canvas: out, points };
}

/** 관자놀이는 밝히고 광대 아래와 턱선 바깥은 어둡게 해 옆선이 매끈해 보이게 한다. */
export function drawLineMakeup(target: HTMLCanvasElement, points: Point3[]) {
  const ctx = target.getContext("2d")!;
  const faceWidth = Math.abs(points[454].x - points[234].x);
  const glow = (i: number, toward: number, amount: number, color: string, rx: number, ry: number, alpha: number) => {
    const x = points[i].x + (points[toward].x - points[i].x) * amount;
    const y = points[i].y + (points[toward].y - points[i].y) * amount;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx * faceWidth, ry * faceWidth);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, rgba(color, alpha));
    gradient.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  for (const [i, toward] of [[162, 70], [389, 300]]) glow(i, toward, 0.45, "#FFF1E2", 0.09, 0.15, 0.6);
  ctx.globalCompositeOperation = "multiply";
  for (const [i, toward] of [[93, 50], [323, 280]]) glow(i, toward, 0.1, "#A87860", 0.08, 0.13, 0.2);
  for (const [i, toward] of [[136, 57], [365, 287]]) glow(i, toward, 0, "#A87860", 0.12, 0.09, 0.2);
  ctx.restore();
}
