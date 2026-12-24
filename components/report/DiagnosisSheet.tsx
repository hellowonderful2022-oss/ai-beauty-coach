"use client";

import { useRef, useState } from "react";
import type { useReferenceFace } from "@/lib/use-reference-face";
import type { FaceFrame, FacialAnalysisResult, SkinMetric } from "@/types/beauty";
import { MakeupSwipe } from "../makeup/MakeupSwipe";
import { HomecareCard, MassageCard, ProcedureCard } from "./cards";
import { averageScore, SkinScores } from "./SkinScores";
import { StyleCompare } from "./StyleCompare";

const TABS = [
  { id: "skin", label: "피부" },
  { id: "style", label: "추구미" },
  { id: "massage", label: "마사지" },
  { id: "procedure", label: "시술" },
  { id: "makeup", label: "메이크업" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** 화면 높이 대비 시트가 차지하는 비율 */
export const SHEET_HALF = 0.52;
const SHEET_FULL = 0.92;
const DRAG_THRESHOLD = 50;

export interface SheetProps {
  result: FacialAnalysisResult;
  reference: ReturnType<typeof useReferenceFace>;
  frame: FaceFrame;
  focus: SkinMetric | null;
  onFocus: (metric: SkinMetric | null) => void;
  onOpenReport: () => void;
  onPreviewMakeup: (index: number) => void;
}

/** 가장 먼저 챙길 것: 볼륨 꺼짐과 점수가 낮은 피부 항목 */
function headline({ contourDiagnosis, skinScores }: FacialAnalysisResult) {
  const lowest = [...skinScores].sort((a, b) => a.score - b.score).slice(0, 2);
  const skin = `${lowest.map(({ metric }) => metric).join("·")}부터 챙겨요`;
  const { volumeLossAreas } = contourDiagnosis;
  return volumeLossAreas.length ? `${volumeLossAreas.join("·")} 볼륨 꺼짐, ${skin}` : skin;
}

export function DiagnosisSheet({ result, reference, frame, focus, onFocus, onOpenReport, onPreviewMakeup }: SheetProps) {
  const [tab, setTab] = useState<Tab>("skin");
  const [full, setFull] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const dragStart = useRef(0);
  const dragged = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const score = result.contourDiagnosis.asymmetryScore;

  const height = `calc(${(full ? SHEET_FULL : SHEET_HALF) * 100}dvh - ${drag ?? 0}px)`;

  const choose = (next: Tab) => {
    setTab(next);
    body.current?.scrollTo({ top: 0 });
  };

  return (
    <section
      aria-label="정밀 진단 리포트"
      className={`sheet-enter absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] max-w-[720px] flex-col rounded-t-2xl border border-b-0 border-line bg-panel ${
        drag === null ? "transition-[height] duration-300 ease-out" : ""
      }`}
      style={{ height }}
    >
      <button
        type="button"
        aria-expanded={full}
        aria-label={full ? "리포트 줄이기" : "리포트 크게 보기"}
        className="grid h-8 w-full shrink-0 touch-none place-items-center"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragStart.current = event.clientY;
          dragged.current = false;
          setDrag(0);
        }}
        onPointerMove={(event) => {
          if (drag === null) return;
          const dy = event.clientY - dragStart.current;
          if (Math.abs(dy) > 5) dragged.current = true;
          setDrag(dy);
        }}
        onPointerUp={(event) => {
          const dy = event.clientY - dragStart.current;
          if (Math.abs(dy) > DRAG_THRESHOLD) setFull(dy < 0);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        onClick={() => {
          if (!dragged.current) setFull(!full);
          dragged.current = false;
        }}
      >
        <span className="h-1 w-10 rounded-full bg-mute/60" />
      </button>

      <div className="shrink-0 px-5 pb-3">
        <h2 className="text-xl leading-snug font-bold text-balance">{headline(result)}</h2>
        <div className="mt-2 flex items-center gap-3 text-sm">
          <span className="shrink-0 text-mute">피부 점수</span>
          <span className="shrink-0 font-bold tabular-nums">{averageScore(result)}점</span>
          <span className="ml-3 shrink-0 text-mute">비대칭 지수</span>
          <span className="h-1.5 flex-1 rounded-full bg-line" aria-hidden>
            <span className="block h-full rounded-full bg-cyan" style={{ width: `${Math.max(2, score)}%` }} />
          </span>
          <span className="shrink-0 font-bold tabular-nums">{score} / 100</span>
        </div>
        <p className={`mt-2 text-xs ${result.meta.engine === "mock" ? "text-heat" : "text-mute"}`}>
          {result.meta.engine === "mock"
            ? "데모 데이터예요. 비대칭 지수와 모공 크기, 추구미 비교만 실제로 측정해요."
            : "사진을 보고 AI가 추정한 결과예요. 의학적 진단이 아니에요."}
        </p>
      </div>

      <div role="tablist" aria-label="진단 항목" className="flex shrink-0 border-b border-line px-2">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="report-panel"
            onClick={() => choose(id)}
            className="h-12 flex-1 border-b-2 border-transparent text-[15px] font-semibold text-mute transition-colors aria-selected:border-cyan aria-selected:text-frost"
          >
            {label}
          </button>
        ))}
      </div>

      <div
        ref={body}
        id="report-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        {tab === "skin" && (
          <div className="space-y-9">
            <SkinScores result={result} focus={focus} onFocus={onFocus} onOpenMassage={() => choose("massage")} />
            <HomecareCard result={result} />
          </div>
        )}
        {tab === "style" && <StyleCompare reference={reference} frame={frame} />}
        {tab === "massage" && <MassageCard result={result} />}
        {tab === "procedure" && <ProcedureCard result={result} onOpenReport={onOpenReport} />}
        {tab === "makeup" && <MakeupSwipe onPreview={onPreviewMakeup} />}
      </div>
    </section>
  );
}
