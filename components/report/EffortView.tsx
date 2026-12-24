"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { applyEfforts, planEfforts } from "@/lib/face-efforts";
import type { FaceComparison, FaceEffortId, FaceFrame } from "@/types/beauty";
import { drawEfforts } from "../makeup/draw-efforts";
import { createMakeupBase } from "../makeup/draw-makeup";
import { ContourCanvas } from "./ContourCanvas";

interface Props {
  comparison: FaceComparison;
  frame: FaceFrame;
}

const toggleStyle = (on: boolean) => `btn-quiet h-12 flex-1 text-sm ${on ? "border-cyan text-cyan" : ""}`;

/** 노력을 하나씩 켜 보며 추구미에 얼마나 가까워지는지 보여 준다. */
export function EffortView({ comparison, frame }: Props) {
  const efforts = useMemo(() => planEfforts(comparison), [comparison]);
  const useful = useMemo(() => efforts.filter((item) => item.gain > 0), [efforts]);
  const useless = efforts.filter((item) => item.gain === 0);
  const [chosen, setChosen] = useState<FaceEffortId[]>(() => useful.map((item) => item.id));
  const [view, setView] = useState<"photo" | "contour">("photo");
  const [yawDeg, setYawDeg] = useState(0);

  const active = useMemo(() => useful.filter((item) => chosen.includes(item.id)), [useful, chosen]);
  const { face, similarity } = useMemo(() => applyEfforts(comparison, active), [comparison, active]);
  const base = useMemo(() => createMakeupBase(frame, 900, 1000, true), [frame]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { mine } = comparison;

  useEffect(() => {
    if (view === "photo" && canvas.current && base) {
      drawEfforts(canvas.current, base, active, mine[454].x - mine[234].x);
    }
  }, [view, base, active, mine]);

  const toggle = (id: FaceEffortId) =>
    setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);

  return (
    <section className="mt-6">
      <h4 className="text-lg font-bold tabular-nums" aria-live="polite">
        {active.length ? `노력하면 ${comparison.similarity}% → ${similarity}%` : `지금은 ${comparison.similarity}%`}
      </h4>
      <div className="mt-3 flex gap-2">
        <button type="button" aria-pressed={!active.length} onClick={() => setChosen([])} className={toggleStyle(!active.length)}>
          지금 내 얼굴
        </button>
        <button
          type="button"
          aria-pressed={active.length === useful.length}
          onClick={() => setChosen(useful.map((item) => item.id))}
          className={toggleStyle(active.length === useful.length)}
        >
          최대로 가까워진 얼굴
        </button>
      </div>

      <div className="mt-3">
        {view === "photo" ? (
          <canvas
            ref={canvas}
            role="img"
            aria-label="고른 화장을 얹은 내 얼굴"
            className="aspect-[9/10] w-full rounded-xl border border-line"
          />
        ) : (
          <ContourCanvas comparison={comparison} face={face} yawDeg={yawDeg} />
        )}
        <button
          type="button"
          onClick={() => setView(view === "photo" ? "contour" : "photo")}
          className="btn-quiet mt-2 h-11 w-full text-sm"
        >
          {view === "photo" ? "3D 윤곽으로 보기" : "내 사진으로 보기"}
        </button>
      </div>
      {view === "contour" && (
        <>
          <label className="mt-2 flex items-center gap-3 text-sm">
            <span className="shrink-0">돌려 보기</span>
            <input
              type="range"
              min={-40}
              max={40}
              value={yawDeg}
              onChange={(event) => setYawDeg(Number(event.target.value))}
              aria-label="얼굴 돌려 보기"
              className="h-8 w-full accent-cyan"
            />
            {comparison.targetMirrored && (
              <button
                type="button"
                onClick={() => setYawDeg(yawDeg === comparison.targetYawDeg ? 0 : comparison.targetYawDeg)}
                className="btn-quiet h-11 shrink-0 px-3"
              >
                {yawDeg === comparison.targetYawDeg ? "정면" : "추구미 각도"}
              </button>
            )}
          </label>
          <p className="text-sm text-mute">흰 점선이 추구미, 주황색이 노력으로 달라 보이는 곳이에요.</p>
        </>
      )}

      <p className="mt-5 mb-2 font-semibold">하나씩 눌러서 비교해 보세요</p>
      <ul className="space-y-2">
        {useful.map((item) => {
          const on = chosen.includes(item.id);
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(item.id)}
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left ${on ? "border-cyan" : "border-line"}`}
              >
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded border text-xs font-bold ${on ? "border-cyan bg-cyan text-ink" : "border-mute"}`}
                >
                  {on && "✓"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {item.label} <span className="text-sm font-normal text-mute">{item.minutes}</span>
                  </span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-mute">{item.how}.</span>
                  {!item.onPhoto && <span className="mt-0.5 block text-sm text-mute">3D 윤곽에서만 보여요.</span>}
                </span>
                <span className="shrink-0 font-bold text-cyan tabular-nums">+{item.gain}%</span>
              </button>
            </li>
          );
        })}
      </ul>
      {useless.length > 0 && (
        <p className="mt-3 text-sm leading-relaxed text-mute">
          {useless.map((item) => item.label).join(", ")}: 이미 비슷하거나, 반대 방향이거나, 이 사진으로는 판정할 수 없어 점수에 넣지 않았어요.
        </p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-mute">
        닮은 정도는 얼굴 비율로만 계산해요. 화장은 뼈를 바꾸는 게 아니라 달라 보이게 하는 거예요. 화장으로 조절할 수 있는 폭은 가정한 값이라 실제와 다를 수 있어요.
      </p>
    </section>
  );
}
