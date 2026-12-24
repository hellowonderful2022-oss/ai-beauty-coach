"use client";

import { useEffect, useRef } from "react";
import { MESH_CONTOURS } from "@/lib/face-mesh";
import type { FaceComparison, FrontalFace } from "@/types/beauty";
import { drawMesh, drawSurface, project } from "../scanner/draw-face";
import { CANVAS } from "../scanner/theme";

const WIDTH = 900;
const HEIGHT = 1000;
const OUTLINES = [MESH_CONTOURS.oval, MESH_CONTOURS.brows, MESH_CONTOURS.eyes, MESH_CONTOURS.lips];

interface Props {
  comparison: FaceComparison;
  /** 노력을 더한 내 얼굴 */
  face: FrontalFace;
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
export function ContourCanvas({ comparison, face, yawDeg }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d")!;
    const { mine, target } = comparison;
    const all = [...mine, ...target];
    const ys = all.map((p) => p.y);
    const xs = all.map((p) => Math.abs(p.x));
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const scale = Math.min((WIDTH * 0.44) / Math.max(...xs), (HEIGHT * 0.9) / (bottom - top));
    const view = { scale, x: WIDTH / 2, y: HEIGHT / 2 - ((top + bottom) / 2) * scale };

    ctx.fillStyle = CANVAS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const place = (points: FrontalFace) => project(turn(points, yawDeg), view);
    const before = place(mine);
    const current = place(face);
    drawSurface(ctx, current, "scanner", true);
    drawMesh(ctx, current, { opacity: 0.45 });

    // 달라진 만큼을 주황색 띠로 표시한다.
    ctx.fillStyle = "rgba(255,154,61,0.75)";
    ctx.beginPath();
    for (const edges of OUTLINES) {
      for (const [a, b] of edges) {
        ctx.moveTo(before[a].x, before[a].y);
        ctx.lineTo(before[b].x, before[b].y);
        ctx.lineTo(current[b].x, current[b].y);
        ctx.lineTo(current[a].x, current[a].y);
        ctx.closePath();
      }
    }
    ctx.fill();
    drawOutline(ctx, place(target));
  }, [comparison, face, yawDeg]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="노력을 더한 내 얼굴 윤곽과 추구미 윤곽 비교"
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
  for (const edges of OUTLINES) {
    for (const [a, b] of edges) {
      ctx.moveTo(points[a].x, points[a].y);
      ctx.lineTo(points[b].x, points[b].y);
    }
  }
  ctx.stroke();
  ctx.restore();
}
