"use client";

import { useEffect, useRef } from "react";
import { MESH_CONTOURS } from "@/lib/face-mesh";
import type { FaceComparison, FrontalFace } from "@/types/beauty";
import { drawMesh, drawSurface, project } from "../scanner/draw-face";
import { CANVAS } from "../scanner/theme";

const WIDTH = 900;
const HEIGHT = 1000;

interface Props {
  comparison: FaceComparison;
  /** 0이면 지금, 1이면 마사지 후 */
  progress: number;
  showTarget: boolean;
  /** 입체로 그릴 얼굴. 다른 쪽은 점선으로 겹친다 */
  solid: "mine" | "target";
  /** 얼굴을 돌려 보는 각도 */
  yawDeg: number;
}

const turn = (face: FrontalFace, yawDeg: number): FrontalFace => {
  const c = Math.cos((yawDeg * Math.PI) / 180);
  const s = Math.sin((yawDeg * Math.PI) / 180);
  const depth = face.reduce((sum, p) => sum + p.z, 0) / face.length;
  return face.map(({ x, y, z }) => ({ x: x * c - (z - depth) * s, y, z: x * s + (z - depth) * c }));
};

/** 사진을 변형하지 않고 3D 윤곽으로만 전후를 보여 준다. */
export function ContourCanvas({ comparison, progress, showTarget, solid, yawDeg }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d")!;
    const { mine, afterMassage, target } = comparison;
    const all = [...mine, ...target];
    const ys = all.map((p) => p.y);
    const xs = all.map((p) => Math.abs(p.x));
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const scale = Math.min((WIDTH * 0.44) / Math.max(...xs), (HEIGHT * 0.9) / (bottom - top));
    const view = { scale, x: WIDTH / 2, y: HEIGHT / 2 - ((top + bottom) / 2) * scale };

    const now = mine.map((p, i) => ({
      x: p.x + (afterMassage[i].x - p.x) * progress,
      y: p.y + (afterMassage[i].y - p.y) * progress,
      z: p.z,
    }));
    ctx.fillStyle = CANVAS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const place = (face: FrontalFace) => project(turn(face, yawDeg), view);
    const before = place(mine);
    const current = place(solid === "mine" ? now : target);
    drawSurface(ctx, current, "scanner", true);
    drawMesh(ctx, current, { opacity: 0.45 });

    // 줄어든 만큼을 주황색 띠로 표시한다.
    if (solid === "mine" && progress > 0) {
      ctx.fillStyle = "rgba(255,154,61,0.75)";
      ctx.beginPath();
      for (const [a, b] of MESH_CONTOURS.oval) {
        ctx.moveTo(before[a].x, before[a].y);
        ctx.lineTo(before[b].x, before[b].y);
        ctx.lineTo(current[b].x, current[b].y);
        ctx.lineTo(current[a].x, current[a].y);
        ctx.closePath();
      }
      ctx.fill();
    }
    if (showTarget) drawOutline(ctx, place(solid === "mine" ? target : now));
  }, [comparison, progress, showTarget, solid, yawDeg]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="내 얼굴 윤곽과 마사지 후 예상, 추구미 윤곽 비교"
      className="aspect-[9/10] w-full rounded-xl border border-line"
    />
  );
}

function drawOutline(ctx: CanvasRenderingContext2D, points: FrontalFace) {
  ctx.save();
  ctx.strokeStyle = "#FFE3F1";
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  for (const edges of [MESH_CONTOURS.oval, MESH_CONTOURS.brows, MESH_CONTOURS.eyes, MESH_CONTOURS.lips]) {
    for (const [a, b] of edges) {
      ctx.moveTo(points[a].x, points[a].y);
      ctx.lineTo(points[b].x, points[b].y);
    }
  }
  ctx.stroke();
  ctx.restore();
}
