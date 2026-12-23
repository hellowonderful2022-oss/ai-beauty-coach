"use client";

import { useEffect, useMemo, useRef } from "react";
import { scalpLine } from "@/lib/face-regions";
import { SCAN_DURATION_MS, type FaceScan } from "@/lib/use-face-scan";
import type { FaceFrame, ScanMode, SkinMetric } from "@/types/beauty";
import { toBlueTone } from "./blue-tone";
import { drawMesh, drawSurface, project, type View } from "./draw-face";
import { drawMarkers } from "./draw-markers";
import { CANVAS } from "./theme";

interface Props {
  scan: FaceScan;
  /** 아래쪽에서 다른 UI가 가리는 비율(0~1). 얼굴을 남은 공간 가운데로 옮긴다. */
  covered: number;
  focus: SkinMetric | null;
}

const TOP_RESERVED = 68;
const BOTTOM_RESERVED = 212;

function fitFace(frame: FaceFrame, width: number, height: number, covered: number, mode: ScanMode): View {
  const done = covered > 0;
  const top = TOP_RESERVED;
  const bottom = done ? height * (1 - covered) - 8 : height - BOTTOM_RESERVED;
  const area = Math.max(120, bottom - top);
  const cover = Math.max(width / frame.width, height / frame.height);

  // 가까이 찍은 사진은 화면을 채우면 얼굴이 잘리므로 얼굴에 맞춰 줄인다.
  const closeUp =
    mode === "photo" &&
    frame.landmarks !== null &&
    Math.abs(frame.landmarks[454].x - frame.landmarks[234].x) * cover > width * 0.8;

  if (!frame.landmarks || (frame.image && !done && !closeUp)) {
    // 카메라와 사진은 화면을 가득 채운다.
    return {
      scale: cover,
      x: (width - frame.width * cover) / 2,
      y: (height - frame.height * cover) / 2,
    };
  }
  let faceW: number, faceH: number, cx: number, cy: number;
  if (frame.image) {
    const xs = frame.landmarks.map((p) => p.x);
    const ys = frame.landmarks.map((p) => p.y);
    faceW = Math.max(...xs) - Math.min(...xs);
    faceH = Math.max(...ys) - Math.min(...ys);
    cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  } else {
    // 샘플은 계속 움직이므로 흔들리지 않게 고정 크기를 쓴다.
    [faceW, faceH, cx, cy] = [720, 830, frame.width / 2, frame.height / 2];
  }
  // 두피 표시가 들어갈 자리를 위로 조금 남긴다.
  const scale = Math.min((width * (done ? 0.6 : 0.78)) / faceW, (area * 0.86) / (faceH * 1.08));
  return { scale, x: width / 2 - cx * scale, y: top + area / 2 - (cy - faceH * 0.04) * scale };
}

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export function ScannerCanvas({ scan, covered, focus }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View | null>(null);
  const { readFrame, phase, mode, capture, result, startedAt } = scan;
  /** 결과가 처음 나온 시각. 항목을 눌러 다시 그려도 등장 효과가 반복되지 않게 한다. */
  const shownRef = useRef<{ result: unknown; at: number }>({ result: null, at: 0 });
  const toned = useMemo(() => (capture?.image ? toBlueTone(capture.image) : null), [capture]);

  // 입력이 바뀌면 이전 확대 상태에서 이어지지 않고 바로 맞춘다.
  useEffect(() => {
    viewRef.current = null;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    let handle = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      viewRef.current = null;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const render = (now: number) => {
      handle = requestAnimationFrame(render);
      ctx.fillStyle = CANVAS.background;
      ctx.fillRect(0, 0, width, height);
      const frame = readFrame(now);
      if (!frame) return;

      const target = fitFace(frame, width, height, covered, mode);
      const from = viewRef.current ?? target;
      const k = 0.12;
      const view: View = {
        scale: from.scale + (target.scale - from.scale) * k,
        x: from.x + (target.x - from.x) * k,
        y: from.y + (target.y - from.y) * k,
      };
      viewRef.current = view;

      const scanning = phase === "scanning";
      const progress = scanning ? (now - startedAt) / SCAN_DURATION_MS : 0;
      const points = frame.landmarks && project(frame.landmarks, view);

      // 레이저는 얼굴 위아래로 조금 여유를 두고 지나간다.
      let laserY: number | undefined;
      if (scanning && points && progress <= 1) {
        const start = Math.max(0, points[10].y - height * 0.12);
        const end = Math.min(height, points[152].y + height * 0.08);
        laserY = start + (end - start) * Math.max(0, progress);
      }

      if (frame.image) {
        const w = frame.width * view.scale;
        const h = frame.height * view.scale;
        ctx.drawImage(frame.image, view.x, view.y, w, h);
        if (toned && phase !== "ready") {
          // 레이저가 지나간 곳까지만 블루 톤으로 바뀐다.
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, width, laserY ?? height);
          ctx.clip();
          ctx.drawImage(toned, view.x, view.y, w, h);
          ctx.restore();
        }
        drawVignette(ctx, width, height);
      } else {
        drawBackdrop(ctx, width, height, view, frame);
        if (points) {
          drawCranium(ctx, points);
          drawSurface(ctx, points, "scanner");
        }
      }
      if (!points) return;

      drawMesh(ctx, points, {
        opacity: phase === "done" ? 0.5 : 0.85,
        laserY,
        overPhoto: frame.image !== null,
      });
      if (laserY !== undefined) drawLaser(ctx, laserY, width);
      if (phase === "done" && result) {
        if (shownRef.current.result !== result) shownRef.current = { result, at: now };
        drawMarkers(ctx, points, result, focus, now, ease((now - shownRef.current.at - 250) / 700), width);
      }
    };
    handle = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(handle);
      observer.disconnect();
    };
  }, [readFrame, phase, result, startedAt, toned, covered, mode, focus]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label="3D 얼굴 메쉬 스캔 화면"
    />
  );
}

function drawVignette(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(5,10,21,0.8)");
  shade.addColorStop(0.16, "rgba(5,10,21,0.28)");
  shade.addColorStop(0.66, "rgba(5,10,21,0.28)");
  shade.addColorStop(1, "rgba(5,10,21,0.94)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number, view: View, frame: FaceFrame) {
  const x = view.x + (frame.width / 2) * view.scale;
  const y = view.y + (frame.height / 2) * view.scale;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 720 * view.scale);
  glow.addColorStop(0, "rgba(41,121,255,0.2)");
  glow.addColorStop(1, "rgba(41,121,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

/** 메쉬가 끝나는 이마 위로 두상을 옅은 등고선으로 이어 그린다. */
function drawCranium(ctx: CanvasRenderingContext2D, points: Parameters<typeof scalpLine>[0]) {
  ctx.save();
  ctx.strokeStyle = CANVAS.cobalt;
  ctx.lineWidth = 1;
  const levels = [0.25, 0.5, 0.75, 1].map((height) => scalpLine(points, height));
  const hairline = scalpLine(points, 0);
  levels.forEach((line, i) => {
    ctx.globalAlpha = 0.42 - i * 0.08;
    ctx.beginPath();
    line.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  });
  ctx.globalAlpha = 0.24;
  hairline.forEach((p, j) => {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    levels.forEach((line) => ctx.lineTo(line[j].x, line[j].y));
    ctx.stroke();
  });
  ctx.restore();
}

function drawLaser(ctx: CanvasRenderingContext2D, y: number, width: number) {
  const trail = ctx.createLinearGradient(0, y - 110, 0, y);
  trail.addColorStop(0, "rgba(0,229,255,0)");
  trail.addColorStop(1, "rgba(0,229,255,0.32)");
  ctx.fillStyle = trail;
  ctx.fillRect(0, y - 110, width, 110);

  const halo = ctx.createLinearGradient(0, y - 16, 0, y + 16);
  halo.addColorStop(0, "rgba(41,121,255,0)");
  halo.addColorStop(0.5, "rgba(0,229,255,0.75)");
  halo.addColorStop(1, "rgba(41,121,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, y - 16, width, 32);
  ctx.fillStyle = "#E8FDFF";
  ctx.fillRect(0, y - 1.25, width, 2.5);
}
