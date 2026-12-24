import { MESH_CONTOURS } from "@/lib/face-mesh";
import type { FaceFrame, MakeupStyle, Point3 } from "@/types/beauty";
import { drawSurface, project, type View } from "../scanner/draw-face";

type Ctx = CanvasRenderingContext2D;

export const LIP_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
export const LIP_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
/** 눈머리 → 눈꼬리 */
export const EYES = [
  { lid: [133, 173, 157, 158, 159, 160, 161, 246, 33], crease: [190, 56, 28, 27, 29, 30, 247] },
  { lid: [362, 398, 384, 385, 386, 387, 388, 466, 263], crease: [414, 286, 258, 257, 259, 260, 467] },
];
export const BROWS = [
  [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
];
const BLUSH = {
  apple: { points: [[205], [425]], rx: 0.15, ry: 0.11 },
  high: { points: [[50, 117], [280, 346]], rx: 0.17, ry: 0.09 },
  undereye: { points: [[50, 101], [280, 330]], rx: 0.23, ry: 0.15 },
  sunkissed: { points: [[101, 36], [330, 266], [5, 195]], rx: 0.17, ry: 0.08 },
} as const;

export const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
};

export function trace(ctx: Ctx, points: Point3[], indices: number[], dx = 0) {
  indices.forEach((index, i) => {
    const p = points[index];
    if (i) ctx.lineTo(p.x + dx, p.y);
    else ctx.moveTo(p.x + dx, p.y);
  });
}

/** ctx.filter를 지원하지 않는 Safari에서도 가장자리가 부드럽도록 그림자만 화면에 남긴다. */
export function softFill(ctx: Ctx, color: string, blur: number, path: (offset: number) => void, rule?: CanvasFillRule) {
  const away = ctx.canvas.width * 3;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = away;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  path(-away);
  ctx.fill(rule);
  ctx.restore();
}

function applyStyle(ctx: Ctx, points: Point3[], style: MakeupStyle, intensity: number) {
  const faceWidth = Math.hypot(points[454].x - points[234].x, points[454].y - points[234].y);
  const roll = Math.atan2(points[454].y - points[234].y, points[454].x - points[234].x);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";

  const blush = BLUSH[style.blush.placement];
  for (const indices of blush.points) {
    const x = indices.reduce((sum, i) => sum + points[i].x, 0) / indices.length;
    const y = indices.reduce((sum, i) => sum + points[i].y, 0) / indices.length;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(roll);
    ctx.scale(1, blush.ry / blush.rx);
    const r = faceWidth * blush.rx;
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    const alpha = style.blush.opacity * intensity;
    gradient.addColorStop(0, rgba(style.blush.color, alpha));
    gradient.addColorStop(0.5, rgba(style.blush.color, alpha * 0.55));
    gradient.addColorStop(1, rgba(style.blush.color, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }

  for (const { lid, crease } of EYES) {
    softFill(ctx, rgba(style.shadow.color, style.shadow.opacity * intensity), faceWidth * 0.035, (offset) => {
      trace(ctx, points, [...lid, ...[...crease].reverse()], offset);
      ctx.closePath();
    });

    // 아이라인: 눈꼬리에서 바깥 위로 날개를 뺀다.
    const inner = points[lid[0]];
    const outer = points[lid[lid.length - 1]];
    const eye = Math.hypot(outer.x - inner.x, outer.y - inner.y);
    const direction = Math.atan2(outer.y - inner.y, outer.x - inner.x);
    const lift = Math.cos(direction) >= 0 ? -0.5 : 0.5;
    ctx.save();
    ctx.strokeStyle = rgba(style.liner.color, style.liner.opacity * intensity);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1, faceWidth * 0.009);
    ctx.beginPath();
    trace(ctx, points, lid.slice(1));
    ctx.lineTo(
      outer.x + Math.cos(direction + lift) * eye * style.liner.wing,
      outer.y + Math.sin(direction + lift) * eye * style.liner.wing,
    );
    ctx.stroke();
    ctx.restore();
  }

  if (style.lip.blend) ctx.globalCompositeOperation = style.lip.blend;
  softFill(
    ctx,
    rgba(style.lip.color, style.lip.opacity * intensity),
    faceWidth * 0.012,
    (offset) => {
      trace(ctx, points, LIP_OUTER, offset);
      ctx.closePath();
      trace(ctx, points, LIP_INNER, offset);
      ctx.closePath();
    },
    "evenodd",
  );
  ctx.restore();
}

/** 샘플 얼굴은 표면만 있어서 눈썹·눈·입 선을 그려 준다. */
function drawSampleFeatures(ctx: Ctx, points: Point3[]) {
  const faceWidth = points[454].x - points[234].x;
  ctx.save();
  for (const brow of BROWS) {
    softFill(ctx, "rgba(74,48,40,0.8)", faceWidth * 0.018, (offset) => {
      trace(ctx, points, brow, offset);
      ctx.closePath();
    });
  }
  ctx.strokeStyle = "rgba(70,40,34,0.55)";
  ctx.lineWidth = Math.max(1, faceWidth * 0.005);
  ctx.beginPath();
  for (const [a, b] of MESH_CONTOURS.eyes) {
    ctx.moveTo(points[a].x, points[a].y);
    ctx.lineTo(points[b].x, points[b].y);
  }
  ctx.stroke();
  softFill(ctx, "rgba(176,92,88,0.4)", faceWidth * 0.012, (offset) => {
    trace(ctx, points, LIP_OUTER, offset);
    ctx.closePath();
  });
  ctx.strokeStyle = "rgba(96,42,42,0.6)";
  ctx.beginPath();
  trace(ctx, points, LIP_INNER.slice(0, 11));
  ctx.stroke();
  ctx.restore();
}

export interface MakeupBase {
  canvas: HTMLCanvasElement;
  points: Point3[];
}

/** 얼굴 주변을 잘라 화장 전 바탕을 만든다. closeUp이면 얼굴을 화면에 꽉 채운다. 스타일을 바꿀 때마다 재사용한다. */
export function createMakeupBase(frame: FaceFrame, width: number, height: number, closeUp = false): MakeupBase | null {
  if (!frame.landmarks) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  const xs = frame.landmarks.map((p) => p.x);
  const ys = frame.landmarks.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let scale = Math.min((width * (closeUp ? 0.76 : 0.56)) / (maxX - minX), (height * (closeUp ? 0.8 : 0.66)) / (maxY - minY));
  let x = width / 2 - cx * scale;
  let y = height * 0.53 - cy * scale;

  if (frame.image) {
    // 사진 바깥의 빈 공간이 보이지 않게 하되, 가까이 찍은 얼굴은 잘리지 않는 쪽을 택한다.
    const cover = Math.max(width / frame.width, height / frame.height);
    if ((maxX - minX) * cover <= width * 0.62) {
      scale = Math.max(scale, cover);
      x = Math.min(0, Math.max(width - frame.width * scale, width / 2 - cx * scale));
      y = Math.min(0, Math.max(height - frame.height * scale, height * 0.53 - cy * scale));
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(frame.image, x, y, frame.width * scale, frame.height * scale);
  }
  const view: View = { scale, x, y };
  const points = project(frame.landmarks, view);
  if (!frame.image) {
    const backdrop = ctx.createLinearGradient(0, 0, 0, height);
    backdrop.addColorStop(0, "#2A2229");
    backdrop.addColorStop(1, "#15131C");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);
    drawSurface(ctx, points, "skin", true);
    drawSampleFeatures(ctx, points);
  }
  return { canvas, points };
}

export function drawMakeup(target: HTMLCanvasElement, base: MakeupBase, style: MakeupStyle | null, intensity: number) {
  target.width = base.canvas.width;
  target.height = base.canvas.height;
  const ctx = target.getContext("2d")!;
  ctx.drawImage(base.canvas, 0, 0);
  if (style) applyStyle(ctx, base.points, style, intensity);
}
