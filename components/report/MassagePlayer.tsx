"use client";

import { useEffect, useRef, useState } from "react";
import { strokePaths, type MassageRoutine } from "@/lib/massage-routines";
import { sampleFrame } from "@/lib/sample-face";
import type { Point3 } from "@/types/beauty";
import { drawMesh, drawSurface, project } from "../scanner/draw-face";
import { CANVAS } from "../scanner/theme";

/** 내장 동작 가이드와 유튜브 영상을 함께 보여 준다. */
export function MassagePlayer({ routine }: { routine: MassageRoutine }) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <>
      <GuidePlayer routine={routine} />
      {routine.videos.length > 0 && <h4 className="mt-6 mb-2 font-bold">영상으로 따라 하기</h4>}
      <ul className="space-y-2">
        {routine.videos.map(({ youtubeId, title }) => (
          <li key={youtubeId}>
            {playing === youtubeId ? (
              <iframe
                className="aspect-video w-full rounded-xl border border-line"
                src={`https://www.youtube-nocookie.com/embed/${youtubeId}?playsinline=1&autoplay=1`}
                title={title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(youtubeId)}
                className="btn-quiet flex min-h-13 w-full items-center gap-3 px-4 py-3 text-left text-sm"
              >
                <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-cyan" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                {title}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

const WIDTH = 800;
const HEIGHT = 640;
const STROKE_MS = 2200;

function GuidePlayer({ routine }: { routine: MassageRoutine }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = routine.steps[step];
  const finished = step === routine.steps.length - 1 && elapsed >= current.seconds;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (elapsed + 1 < current.seconds) setElapsed(elapsed + 1);
      else if (step < routine.steps.length - 1) {
        setStep(step + 1);
        setElapsed(0);
      } else {
        setElapsed(current.seconds);
        setPlaying(false);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, elapsed, step, current, routine]);

  useEffect(() => {
    const target = canvas.current!;
    target.width = WIDTH;
    target.height = HEIGHT;
    const ctx = target.getContext("2d")!;
    const frame = sampleFrame(0, 0);
    const scale = 0.58;
    const points = project(frame.landmarks!, {
      scale,
      x: WIDTH / 2 - (frame.width / 2) * scale,
      y: HEIGHT * 0.58 - (frame.height / 2) * scale,
    });
    const face = document.createElement("canvas");
    face.width = WIDTH;
    face.height = HEIGHT;
    const faceCtx = face.getContext("2d")!;
    drawSurface(faceCtx, points, "scanner", true);
    drawMesh(faceCtx, points, { opacity: 0.3 });
    const paths = strokePaths(points, routine.steps[step]);

    let handle = 0;
    const render = (now: number) => {
      ctx.fillStyle = CANVAS.background;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.drawImage(face, 0, 0);
      const t = playing ? Math.min(1, ((now % STROKE_MS) / STROKE_MS) * 1.25) : 1;
      paths.forEach((path) => drawStroke(ctx, path, t));
      if (playing) handle = requestAnimationFrame(render);
    };
    handle = requestAnimationFrame(render);
    return () => cancelAnimationFrame(handle);
  }, [routine, step, playing]);

  const toggle = () => {
    if (finished) {
      setStep(0);
      setElapsed(0);
    }
    setPlaying(!playing);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="relative">
        <canvas ref={canvas} className="aspect-[5/4] w-full" role="img" aria-label={`${current.title} 동작 가이드`} />
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "일시정지" : "재생"}
          className="absolute right-4 bottom-4 grid size-14 place-items-center rounded-full bg-cyan text-ink transition-transform active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-7" fill="currentColor" aria-hidden>
            {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5v14l11-7z" />}
          </svg>
        </button>
      </div>
      <div className="flex gap-1 bg-ink" aria-hidden>
        {routine.steps.map((item, i) => (
          <span key={item.title} className="h-1 flex-1 bg-line">
            <span
              className="block h-full bg-cyan"
              style={{ width: `${i < step ? 100 : i === step ? (elapsed / item.seconds) * 100 : 0}%` }}
            />
          </span>
        ))}
      </div>
      <ol className="divide-y divide-line bg-raised">
        {routine.steps.map((item, i) => (
          <li key={item.title}>
            <button
              type="button"
              aria-current={i === step ? "step" : undefined}
              onClick={() => {
                setStep(i);
                setElapsed(0);
              }}
              className="flex w-full gap-3 px-4 py-3 text-left text-mute transition-colors aria-[current=step]:text-frost"
            >
              <span className={`w-4 shrink-0 font-bold tabular-nums ${i === step ? "text-cyan" : ""}`}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{item.title}</span>
                {i === step && <span className="mt-0.5 block text-sm text-mute">{item.guide}</span>}
              </span>
              <span className="shrink-0 text-sm tabular-nums">
                {i === step ? item.seconds - elapsed : item.seconds}초
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** 경로를 t까지 그리고 끝에 화살촉을 단다. */
function drawStroke(ctx: CanvasRenderingContext2D, path: Point3[], t: number) {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  let remaining = lengths.reduce((a, b) => a + b, 0) * t;
  let tip = path[0];
  let angle = 0;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for (let i = 0; i < lengths.length && remaining > 0; i++) {
    const k = Math.min(1, remaining / lengths[i]);
    const [a, b] = [path[i], path[i + 1]];
    tip = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: 0 };
    angle = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.lineTo(tip.x, tip.y);
    remaining -= lengths[i];
  }
  ctx.strokeStyle = "rgba(255,154,61,0.28)";
  ctx.lineWidth = 22;
  ctx.stroke();
  ctx.strokeStyle = CANVAS.orange;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-14, -13);
  ctx.lineTo(3, 0);
  ctx.lineTo(-14, 13);
  ctx.stroke();
  ctx.restore();
}
