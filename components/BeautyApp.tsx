"use client";

import { useState } from "react";
import { useFaceScan } from "@/lib/use-face-scan";
import { MakeupPreview } from "./makeup/MakeupPreview";
import { ConsultReport } from "./report/ConsultReport";
import { DiagnosisSheet, SHEET_HALF } from "./report/DiagnosisSheet";
import { BlueFaceScanner } from "./scanner/BlueFaceScanner";

export function BeautyApp() {
  const scan = useFaceScan();
  const [consultOpen, setConsultOpen] = useState(false);
  const [makeupIndex, setMakeupIndex] = useState<number | null>(null);
  const { result, capture } = scan;

  return (
    <main className="relative mx-auto h-dvh max-w-[820px] overflow-hidden">
      <BlueFaceScanner scan={scan} covered={result ? SHEET_HALF : 0} />
      {result && (
        <DiagnosisSheet
          result={result}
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
