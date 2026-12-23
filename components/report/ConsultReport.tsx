"use client";

import { useEffect, useRef } from "react";
import type { FacialAnalysisResult } from "@/types/beauty";

const QUESTIONS = [
  "제 얼굴에 이 시술이 꼭 필요한가요? 하지 않으면 어떻게 되나요?",
  "어떤 제품과 장비를 얼마나 쓰나요?",
  "생길 수 있는 부작용과 그때의 대처 방법은 무엇인가요?",
  "유지 기간과 총비용은 어느 정도인가요?",
];

export function ConsultReport({ result, onClose }: { result: FacialAnalysisResult; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { contourDiagnosis, clinicalRecommendation, meta } = result;

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="consult-title"
      className="m-auto h-dvh max-h-none w-full max-w-[720px] bg-ink text-frost"
    >
      <div className="flex h-full flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
          <h2 id="consult-title" className="text-lg font-bold">시술 상담 리포트</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="btn-quiet h-11 px-4 text-sm">
            닫기
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-5 py-6">
          {meta.engine === "mock" && (
            <p className="rounded-lg border border-heat/50 bg-heat/10 px-4 py-3 text-sm leading-relaxed">
              아래 내용은 화면 확인용 데모 데이터예요. 내 얼굴을 분석한 결과가 아니니 상담 자료로 쓰지 마세요.
            </p>
          )}
          <section>
            <h3 className="text-lg font-bold">얼굴 상태</h3>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
              <dt className="text-mute">스캔 날짜</dt>
              <dd>{new Date(meta.analyzedAt).toLocaleDateString("ko-KR", { dateStyle: "long" })}</dd>
              <dt className="text-mute">볼륨 꺼짐</dt>
              <dd>{contourDiagnosis.volumeLossAreas.join(", ") || "없음"}</dd>
              <dt className="text-mute">비대칭 지수</dt>
              <dd>{contourDiagnosis.asymmetryScore} / 100</dd>
            </dl>
          </section>

          {clinicalRecommendation.suggestedProcedures.map((procedure) => (
            <section key={procedure.name}>
              <h3 className="text-lg font-bold">{procedure.name}</h3>
              <dl className="mt-3 grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-2 leading-relaxed">
                <dt className="text-mute">부위</dt>
                <dd>{procedure.targetAreas.join(", ")}</dd>
                <dt className="text-mute">이유</dt>
                <dd>{procedure.reason}</dd>
                <dt className="text-mute">회복</dt>
                <dd>{procedure.downtime}</dd>
                <dt className="text-heat">주의</dt>
                <dd>{procedure.caution}</dd>
              </dl>
            </section>
          ))}

          <section>
            <h3 className="text-lg font-bold">상담 때 꼭 물어보세요</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed marker:text-cyan">
              {QUESTIONS.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          </section>

          <p className="border-t border-line pt-4 text-sm leading-relaxed text-mute">
            이 리포트는 참고용이며 의학적 진단이 아니에요. 시술 여부는 전문의의 진찰을 받고 결정하세요.
          </p>
        </div>
      </div>
    </dialog>
  );
}
