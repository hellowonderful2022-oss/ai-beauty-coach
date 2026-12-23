"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MAKEUP_STYLES } from "@/lib/makeup-styles";
import type { FaceFrame } from "@/types/beauty";
import { createMakeupBase, drawMakeup } from "./draw-makeup";

interface Props {
  frame: FaceFrame;
  initialIndex: number;
  onClose: () => void;
}

const SWIPE_DISTANCE = 48;

export function MakeupPreview({ frame, initialIndex, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const swipeStart = useRef<number | null>(null);
  const [index, setIndex] = useState(initialIndex);
  const [intensity, setIntensity] = useState(80);
  const [bare, setBare] = useState(false);
  const style = MAKEUP_STYLES[index];
  const base = useMemo(() => createMakeupBase(frame, 960, 1200), [frame]);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (canvas.current && base) drawMakeup(canvas.current, base, bare ? null : style, intensity / 100);
  }, [base, style, intensity, bare]);

  const move = (step: number) =>
    setIndex((i) => (i + step + MAKEUP_STYLES.length) % MAKEUP_STYLES.length);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label="메이크업 미리보기"
      className="m-auto h-dvh max-h-none w-full max-w-[820px] bg-ink text-frost"
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        if (event.key === "ArrowLeft") move(-1);
        if (event.key === "ArrowRight") move(1);
      }}
    >
      <div className="flex h-full flex-col">
        <div
          className="relative min-h-0 flex-1 touch-pan-y overflow-hidden select-none"
          onPointerDown={(event) => (swipeStart.current = event.clientX)}
          onPointerUp={(event) => {
            if (swipeStart.current === null) return;
            const dx = event.clientX - swipeStart.current;
            swipeStart.current = null;
            if (Math.abs(dx) > SWIPE_DISTANCE) move(dx < 0 ? 1 : -1);
          }}
          onPointerCancel={() => (swipeStart.current = null)}
        >
          <canvas
            ref={canvas}
            role="img"
            aria-label={bare ? "화장 전 내 얼굴" : `${style.name} 메이크업을 적용한 내 얼굴`}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-4 top-4 flex justify-between">
            <button
              type="button"
              aria-pressed={bare}
              onClick={() => setBare((value) => !value)}
              className="btn-quiet h-11 px-4 text-sm"
            >
              {bare ? "화장 보기" : "화장 전 보기"}
            </button>
            <button type="button" onClick={() => dialog.current?.close()} className="btn-quiet h-11 px-4 text-sm">
              닫기
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => move(-1)} aria-label="이전 스타일" className="btn-quiet size-12 shrink-0">
              <Chevron flip />
            </button>
            <div className="min-w-0 flex-1 text-center" aria-live="polite">
              <p className="text-xs text-mute">{style.mood}</p>
              <p className="text-xl font-bold">{style.name}</p>
            </div>
            <button type="button" onClick={() => move(1)} aria-label="다음 스타일" className="btn-quiet size-12 shrink-0">
              <Chevron />
            </button>
          </div>
          <label className="mt-4 flex items-center gap-4 text-sm">
            <span className="shrink-0 text-mute">진하기</span>
            <input
              type="range"
              min={20}
              max={100}
              value={intensity}
              disabled={bare}
              onChange={(event) => setIntensity(Number(event.target.value))}
              className="h-8 w-full accent-cyan"
            />
            <span className="w-10 shrink-0 text-right tabular-nums">{intensity}%</span>
          </label>
        </div>
      </div>
    </dialog>
  );
}

function Chevron({ flip = false }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`mx-auto size-5 ${flip ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m9 5 7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
