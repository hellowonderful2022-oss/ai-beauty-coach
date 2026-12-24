import type { FaceEffort, FaceEffortId, Point3 } from "@/types/beauty";
import { BROWS, EYES, LIP_INNER, LIP_OUTER, rgba, softFill, trace, type MakeupBase } from "./draw-makeup";

const BROWN = "#5A3D31";
const SHADE = "#9A6B52";

/** 고른 노력을 내 사진 위에 화장으로 그린다. 얼굴 모양은 바꾸지 않는다. */
export function drawEfforts(target: HTMLCanvasElement, { canvas, points }: MakeupBase, efforts: FaceEffort[], faceWidthMm: number) {
  target.width = canvas.width;
  target.height = canvas.height;
  const ctx = target.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0);
  const width = Math.hypot(points[454].x - points[234].x, points[454].y - points[234].y);
  const mm = width / faceWidthMm;
  const roll = Math.atan2(points[454].y - points[234].y, points[454].x - points[234].x);
  /** 얼굴 기울기에 맞춰 옮긴다. up은 위쪽이 양수 */
  const shift = (p: Point3, right: number, up: number): Point3 => ({
    x: p.x + (right * Math.cos(roll) + up * Math.sin(roll)) * mm,
    y: p.y + (right * Math.sin(roll) - up * Math.cos(roll)) * mm,
    z: p.z,
  });
  const outward = (i: number) => (points[i].x < points[168].x ? -1 : 1);

  const shade = (p: Point3, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(roll);
    ctx.scale(rx * mm, ry * mm);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, rgba(SHADE, alpha));
    gradient.addColorStop(1, rgba(SHADE, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };

  const paint: Record<FaceEffortId, (values: number[]) => void> = {
    shading: ([nose, forehead, chin]) => {
      if (nose) for (const i of [129, 358]) shade(points[i], 6, 9, 0.13 * nose);
      // 얼굴 메쉬는 이마 중간에서 끝나므로 머리선이 있을 만한 위쪽으로 올려 넓게 번지게 한다.
      if (forehead) {
        for (const [i, right] of [[109, -14], [338, 14]] as const) shade(shift(points[i], right, 24), 48, 24, 0.07 * forehead);
      }
      if (chin) shade(points[152], 24, 8, 0.1 * chin);
    },
    brow: ([tail, arch]) => {
      for (const brow of BROWS) {
        // 배열 순서: 위쪽 꼬리 → 눈썹머리, 아래쪽 눈썹머리 → 꼬리
        const lift = [tail, (tail + arch) / 2, arch, arch / 2, 0, 0, 0, arch / 2, (tail + arch) / 2, tail];
        const moved = points.slice();
        brow.forEach((i, k) => (moved[i] = shift(points[i], 0, lift[k])));
        // 눈썹머리는 옅게, 산에서 꼬리까지는 진하게
        for (const [part, alpha] of [[brow, 0.14], [[0, 1, 2, 3, 6, 7, 8, 9].map((k) => brow[k]), 0.2], [[0, 1, 2, 7, 8, 9].map((k) => brow[k]), 0.16]] as const) {
          softFill(ctx, rgba(BROWN, alpha), mm * 4, (offset) => {
            trace(ctx, moved, [...part], offset);
            ctx.closePath();
          });
        }
      }
    },
    liner: ([length, lift]) => {
      for (const { lid } of EYES) {
        const corner = lid[lid.length - 1];
        const side = outward(corner);
        const end = shift(points[corner], side * length, lift);
        ctx.save();
        ctx.fillStyle = rgba("#2A1B17", 0.82);
        ctx.strokeStyle = rgba("#2A1B17", 0.75);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = mm * 0.8;
        ctx.beginPath();
        trace(ctx, points, lid.slice(2));
        ctx.stroke();
        if (length) {
          // 끝으로 갈수록 가늘어지는 꼬리
          ctx.beginPath();
          const top = shift(points[corner], 0, 0.6);
          const bottom = shift(points[corner], 0, -0.4);
          ctx.moveTo(top.x, top.y);
          ctx.lineTo(end.x, end.y);
          ctx.lineTo(bottom.x, bottom.y);
          ctx.fill();
        }
        ctx.restore();
      }
    },
    lip: ([full, corner]) => {
      const cx = (points[61].x + points[291].x) / 2;
      const half = Math.abs(points[291].x - points[61].x) / 2;
      const moved = points.slice();
      LIP_OUTER.forEach((i, k) => {
        const toCorner = Math.min(1, Math.abs(points[i].x - cx) / half);
        const direction = k <= 10 ? 1 : -1;
        moved[i] = shift(points[i], 0, direction * full * (1 - toCorner) + corner * toCorner ** 4);
      });
      softFill(
        ctx,
        rgba("#F08A7E", 0.5),
        mm * 2.2,
        (offset) => {
          trace(ctx, moved, LIP_OUTER, offset);
          ctx.closePath();
          trace(ctx, points, LIP_INNER, offset);
          ctx.closePath();
        },
        "evenodd",
      );
    },
    massage: () => {},
  };

  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (const id of ["shading", "brow", "liner", "lip"] as const) {
    const effort = efforts.find((item) => item.id === id);
    if (effort) paint[id](effort.values);
  }
  ctx.restore();
}
