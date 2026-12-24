"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { lookFromColors } from "@/lib/look-colors";
import { diagnoseStyle } from "@/lib/style-fit";
import type { FaceComparison, FaceFrame, LookColors, MakeupStyle } from "@/types/beauty";
import { createMakeupBase, drawMakeup, type MakeupBase } from "../makeup/draw-makeup";
import { drawLineMakeup, evenTone } from "../makeup/tone";

const VERDICT = { A: "잘 어울려요", B: "어울리는 편이에요", C: "조금 아쉬워요", D: "잘 맞지 않아요" };

interface Props {
  comparison: FaceComparison;
  colors: LookColors | null;
  frame: FaceFrame;
}

/** 추구미 화장이 내 얼굴에 맞는지, 더 맞는 무드가 있는지 엄격하게 본다. */
export function StyleFitCard({ comparison, colors, frame }: Props) {
  const { moods, targetMoodId } = useMemo(() => diagnoseStyle(comparison), [comparison]);
  const target = moods.find((mood) => mood.id === targetMoodId)!;
  const best = moods[0];
  const other = best.id === target.id ? moods[1] : best;
  const [otherId, setOtherId] = useState(other.id);
  const [line, setLine] = useState(true);
  const picked = moods.find((mood) => mood.id === otherId)!;
  const base = useMemo(() => {
    const plain = createMakeupBase(frame, 720, 900, true);
    return plain && frame.image ? evenTone(plain) : plain;
  }, [frame]);
  const reference = useMemo(() => (colors ? lookFromColors(colors) : target.makeup), [colors, target]);

  return (
    <section className="mt-9">
      <h3 className="text-lg font-bold">
        {best.id === target.id
          ? `추구미 무드가 나와 가장 잘 맞아요(${target.grade})`
          : `추구미보다 ${best.name} 무드가 더 맞아요`}
      </h3>
      <p className="mt-1 leading-relaxed text-mute">
        추구미는 {target.name} 무드예요. 내 이목구비로는 {target.score}점, {VERDICT[target.grade]}.
        {best.id !== target.id && ` ${best.name} 무드는 ${best.score}점이에요. ${best.why}.`}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Look base={base} style={reference} line={line} label="추구미 화장" />
        <Look base={base} style={picked.makeup} line={line} label={picked.name} />
      </div>
      <button type="button" aria-pressed={line} onClick={() => setLine(!line)} className="btn-quiet mt-2 h-11 w-full text-sm">
        {line ? "옆선 정리 화장 빼기" : "옆선 정리 화장 넣기"}
      </button>
      <p className="mt-2 text-xs leading-relaxed text-mute">
        둘 다 붉은 기를 가린 피부 위에 얹었어요. 얼굴 모양은 그대로예요. 추구미 색은 사진의 조명과 보정이 섞여 있어요.
      </p>

      <p className="mt-5 mb-1 font-semibold">무드별 점수</p>
      <ul className="divide-y divide-line border-y border-line">
        {moods.map((mood) => (
          <li key={mood.id}>
            <button
              type="button"
              aria-pressed={mood.id === otherId}
              onClick={() => setOtherId(mood.id)}
              className="w-full py-3 text-left"
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className={`font-semibold ${mood.id === otherId ? "text-cyan" : ""}`}>
                  {mood.name}
                  {mood.id === target.id && <span className="ml-2 text-sm font-normal text-mute">추구미</span>}
                </span>
                <span className="shrink-0 font-bold tabular-nums">
                  {mood.grade} {mood.score}점
                </span>
              </span>
              <span className="mt-0.5 block text-sm leading-relaxed text-mute">
                {mood.strengths.length > 0 && `맞는 점: ${mood.strengths.join(", ")}. `}
                {mood.gaps.length > 0 && `안 맞는 점: ${mood.gaps.join(", ")}.`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-mute">
        80점 이상만 A예요. 무드 기준은 앱이 정한 것이라 정답은 아니에요. 끌리는 화장이 점수보다 먼저예요.
      </p>
    </section>
  );
}

function Look({ base, style, line, label }: { base: MakeupBase | null; style: MakeupStyle; line: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current || !base) return;
    drawMakeup(canvas.current, base, style, 0.8);
    if (line) drawLineMakeup(canvas.current, base.points);
  }, [base, style, line]);
  return (
    <figure>
      <canvas ref={canvas} role="img" aria-label={`${label}을 얹은 내 얼굴`} className="aspect-[4/5] w-full rounded-xl border border-line" />
      <figcaption className="mt-1 text-center text-sm">{label}</figcaption>
    </figure>
  );
}
