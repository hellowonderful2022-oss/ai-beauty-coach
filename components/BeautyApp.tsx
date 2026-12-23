"use client";

import { useState } from "react";
import { useFaceScan } from "@/lib/use-face-scan";
import { useReferenceFace } from "@/lib/use-reference-face";
import type { FacialAnalysisResult, Point3, SkinMetric } from "@/types/beauty";
import { MakeupPreview } from "./makeup/MakeupPreview";
import { ConsultReport } from "./report/ConsultReport";
import { DiagnosisSheet, SHEET_HALF, type SheetProps } from "./report/DiagnosisSheet";
import { BlueFaceScanner } from "./scanner/BlueFaceScanner";

export function BeautyApp() {
  const scan = useFaceScan();
  const [consultOpen, setConsultOpen] = useState(false);
  const [makeupIndex, setMakeupIndex] = useState<number | null>(null);
  // 결과와 함께 저장해 두면 새로 스캔했을 때 선택이 저절로 풀린다.
  const [focused, setFocused] = useState<{ metric: SkinMetric; result: FacialAnalysisResult } | null>(null);
  const { result, capture } = scan;
  const focus = focused && focused.result === result ? focused.metric : null;

  return (
    <main className="relative mx-auto h-dvh max-w-[820px] overflow-hidden">
      <BlueFaceScanner scan={scan} covered={result ? SHEET_HALF : 0} focus={focus} />
      {result && (
        <Report
          mine={capture?.landmarks ?? null}
          result={result}
          focus={focus}
          onFocus={(metric) => setFocused(metric && { metric, result })}
          onOpenReport={() => setConsultOpen(true)}
          onPreviewMakeup={setMakeupIndex}
        />
      )}
      {result && consultOpen && <ConsultReport result={result} onClose={() => setConsultOpen(false)} />}
      {capture && makeupIndex !== null && (
        <MakeupPreview frame={capture} initialIndex={makeupIndex} onClose={() => setMakeupIndex(null)} />
      )}
    </main>
  );
}

/** 추구미 비교는 리포트와 함께 생겼다가 새로 스캔하면 사라진다. */
function Report({ mine, ...props }: Omit<SheetProps, "reference"> & { mine: Point3[] | null }) {
  const reference = useReferenceFace(mine);
  return <DiagnosisSheet {...props} reference={reference} />;
}
