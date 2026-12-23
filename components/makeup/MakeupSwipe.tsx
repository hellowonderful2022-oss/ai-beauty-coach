"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MAKEUP_STYLES } from "@/lib/makeup-styles";
import { sampleFrame } from "@/lib/sample-face";
import type { MakeupStyle } from "@/types/beauty";
import { createMakeupBase, drawMakeup, type MakeupBase } from "./draw-makeup";

export function MakeupSwipe({ onPreview }: { onPreview: (index: number) => void }) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const base = useMemo(
    () => (typeof document === "undefined" ? null : createMakeupBase(sampleFrame(0, 0), 480, 480)),
    [],
  );

  const goTo = (index: number) => {
    const card = track.current?.children[index] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  const style = MAKEUP_STYLES[current];

  return (
    <div>
      <h3 className="text-lg font-bold">오늘은 어떤 얼굴로 나갈까요?</h3>
      <p className="mt-1 text-sm text-mute">좌우로 넘겨 고른 뒤 내 얼굴에 입혀 보세요.</p>

      <ul
        ref={track}
        className="-mx-5 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[14%] pb-2 [scrollbar-width:none] sm:px-[26%]"
        onScroll={(event) => {
          const el = event.currentTarget;
          const middle = el.scrollLeft + el.clientWidth / 2;
          const distances = [...el.children].map((child) => {
            const card = child as HTMLElement;
            return Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
          });
          setCurrent(distances.indexOf(Math.min(...distances)));
        }}
      >
        {MAKEUP_STYLES.map((item, i) => (
          <li key={item.id} className="w-full shrink-0 snap-center">
            <button
              type="button"
              onClick={() => (i === current ? onPreview(i) : goTo(i))}
              aria-label={i === current ? `${item.name} 내 얼굴에 적용` : `${item.name} 보기`}
              className={`block w-full overflow-hidden rounded-xl border text-left transition ${
                i === current ? "border-cyan" : "border-line opacity-50"
              }`}
            >
              <StyleThumbnail base={base} style={item} />
              <span className="block bg-raised p-4">
                <span className="block text-xs text-mute">{item.mood}</span>
                <span className="mt-0.5 block text-lg font-bold">{item.name}</span>
                <span className="mt-1 block text-sm leading-relaxed text-mute">{item.description}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-2 flex justify-center">
        {MAKEUP_STYLES.map((item, i) => (
          <button
            key={item.id}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`${i + 1}번째 스타일: ${item.name}`}
            aria-current={i === current}
            className="group grid size-8 place-items-center"
          >
            <span className="size-2 rounded-full bg-line transition-all group-aria-[current=true]:w-5 group-aria-[current=true]:bg-cyan" />
          </button>
        ))}
      </div>

      <button type="button" onClick={() => onPreview(current)} className="btn-primary mt-3 h-13 w-full">
        &lsquo;{style.name}&rsquo; 내 얼굴에 적용하기
      </button>
    </div>
  );
}

function StyleThumbnail({ base, style }: { base: MakeupBase | null; style: MakeupStyle }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current && base) drawMakeup(canvas.current, base, style, 1);
  }, [base, style]);
  return <canvas ref={canvas} className="aspect-[5/4] w-full object-cover" aria-hidden />;
}
