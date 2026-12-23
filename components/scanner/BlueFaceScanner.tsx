"use client";

import { useRef } from "react";
import { SCAN_STAGES, type FaceScan, type ScanNotice } from "@/lib/use-face-scan";
import type { ScanMode, SkinMetric } from "@/types/beauty";
import { ScannerCanvas } from "./ScannerCanvas";

interface Props {
  scan: FaceScan;
  covered: number;
  /** 얼굴 위에 하나만 표시할 피부 항목 */
  focus: SkinMetric | null;
}

const NOTICES: Record<ScanNotice, string> = {
  "camera-denied": "카메라 권한이 꺼져 있어 샘플로 보여드려요. 브라우저 주소창에서 카메라를 허용해 주세요.",
  "camera-unavailable": "사용할 수 있는 카메라를 찾지 못했어요. 사진이나 샘플로 스캔해 보세요.",
  "camera-insecure": "카메라는 HTTPS 주소에서만 켜져요. 사진이나 샘플로 스캔해 보세요.",
  "model-failed": "얼굴 인식 모델을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
  "photo-unreadable": "이 사진은 열 수 없어요. JPG나 PNG 사진을 골라 주세요.",
  "photo-no-face": "사진에서 얼굴을 찾지 못했어요. 정면이 잘 보이는 사진을 골라 주세요.",
  "analysis-failed": "분석을 마치지 못했어요. 다시 스캔해 주세요.",
};

const MODES: { id: ScanMode; label: string }[] = [
  { id: "camera", label: "카메라" },
  { id: "photo", label: "사진 업로드" },
  { id: "sample", label: "샘플 3D 스캔 모드" },
];

function guideText({ mode, preparing, faceFound, measurements }: FaceScan) {
  if (preparing) return mode === "camera" ? "카메라와 인식 모델을 준비하고 있어요" : "얼굴을 찾고 있어요";
  if (!faceFound) return mode === "camera" ? "얼굴을 화면 가운데에 맞춰 주세요" : "다른 사진을 골라 주세요";
  if (mode === "camera" && measurements) {
    if (Math.abs(measurements.yawDeg) > 10) return "정면을 바라봐 주세요";
    if (Math.abs(measurements.rollDeg) > 8) return "고개를 똑바로 세워 주세요";
  }
  if (mode === "sample") return "샘플 얼굴로 스캔 과정을 미리 볼 수 있어요";
  return "준비됐어요. 스캔을 시작해 주세요";
}

export function BlueFaceScanner({ scan, covered, focus }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const { mode, phase, preparing, faceFound, measurements, stage, notice } = scan;

  const select = (next: ScanMode) => {
    if (next === "camera") void scan.openCamera();
    else if (next === "sample") scan.openSample();
    else fileInput.current?.click();
  };

  return (
    <section className="absolute inset-0 overflow-hidden bg-ink" aria-label="3D 블루 페이스 스캐너">
      <ScannerCanvas scan={scan} covered={covered} focus={focus} />

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="얼굴 사진 선택"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void scan.openPhoto(file);
        }}
      />

      {phase === "ready" && <Reticle />}

      <header className="absolute inset-x-0 top-0 flex h-16 items-center justify-between px-5">
        <h1 className="text-[17px] font-bold">AI 윤곽 비서</h1>
        {phase === "done" ? (
          <button type="button" onClick={scan.reset} className="btn-quiet h-11 px-4 text-sm">
            다시 스캔
          </button>
        ) : (
          measurements && (
            <p className="text-right text-xs leading-snug text-mute tabular-nums">
              좌우 회전 {Math.abs(measurements.yawDeg)}°
              <br />
              기울기 {Math.abs(measurements.rollDeg)}°
            </p>
          )
        )}
      </header>

      {phase === "ready" && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-4 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <p role="status" className="max-w-md text-center text-[15px] leading-relaxed text-balance">
            {notice ? NOTICES[notice] : guideText(scan)}
          </p>
          <button
            type="button"
            onClick={() => void scan.start()}
            disabled={preparing || !faceFound}
            className="btn-primary h-14 w-full max-w-md text-[17px]"
          >
            3D 정밀 스캔 시작
          </button>
          <div role="group" aria-label="스캔 방식" className="flex w-full max-w-md rounded-lg border border-line bg-panel/80 p-1">
            {MODES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => select(id)}
                className="h-11 flex-auto rounded-md px-2 text-[13px] font-medium whitespace-nowrap text-mute transition-colors aria-pressed:bg-cobalt/25 aria-pressed:text-frost"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === "scanning" && (
        <div className="absolute inset-x-0 bottom-0 px-5 pb-14 text-center">
          <p role="status" className="text-lg font-semibold">
            {SCAN_STAGES[stage]}
          </p>
          <div className="mx-auto mt-4 flex max-w-56 gap-1.5" aria-hidden>
            {SCAN_STAGES.map((label, i) => (
              <span key={label} className={`h-1 flex-1 rounded-full ${i <= stage ? "bg-cyan" : "bg-line"}`} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** 얼굴을 맞추는 틀 */
function Reticle() {
  const corner = "absolute size-7 border-cyan/70";
  return (
    <div className="pointer-events-none absolute inset-x-[7%] top-[76px] bottom-[212px]" aria-hidden>
      <span className={`${corner} top-0 left-0 border-t-2 border-l-2`} />
      <span className={`${corner} top-0 right-0 border-t-2 border-r-2`} />
      <span className={`${corner} bottom-0 left-0 border-b-2 border-l-2`} />
      <span className={`${corner} right-0 bottom-0 border-r-2 border-b-2`} />
    </div>
  );
}
