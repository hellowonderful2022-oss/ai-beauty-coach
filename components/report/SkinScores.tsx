"use client";

import { METRIC_CARE } from "@/lib/care-catalog";
import type { FacialAnalysisResult, PoreMeasurement, SkinMetric } from "@/types/beauty";
import { PriceNote, ProcedureList, ProductList } from "./Offers";

const RED_LIMIT = 70;

interface Props {
  result: FacialAnalysisResult;
  focus: SkinMetric | null;
  onFocus: (metric: SkinMetric | null) => void;
  onOpenMassage: () => void;
}

export function averageScore({ skinScores }: FacialAnalysisResult) {
  // 좋은 항목이 나쁜 항목을 가리지 않도록 가장 낮은 세 항목을 절반 비중으로 더 본다.
  const scores = skinScores.map((item) => item.score).sort((a, b) => a - b);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round((mean(scores) + mean(scores.slice(0, 3))) / 2);
}

const barColor = (score: number) => (score >= 80 ? "bg-cyan" : score >= 60 ? "bg-cobalt" : "bg-heat");

export function SkinScores({ result, focus, onFocus, onOpenMassage }: Props) {
  const scores = [...result.skinScores].sort((a, b) => a.score - b.score);
  const hold = result.skinScores.some((item) => item.metric === "붉은 기" && item.score < RED_LIMIT);

  return (
    <div>
      <h3 className="text-lg font-bold">깐달걀 피부까지 {100 - averageScore(result)}점 남았어요</h3>
      <p className="mt-1 text-sm text-mute">낮은 점수부터 보여드려요. 누르면 얼굴 위 위치와 관리법이 나와요.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {scores.map(({ metric, score, areas, finding }) => {
          const open = focus === metric;
          const care = METRIC_CARE[metric];
          return (
            <li key={metric}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => onFocus(open ? null : metric)}
                className="flex min-h-13 w-full items-center gap-3 py-3 text-left"
              >
                <span className="w-14 shrink-0 font-semibold">{metric}</span>
                <span className="h-1.5 flex-1 rounded-full bg-line" aria-hidden>
                  <span className={`block h-full rounded-full ${barColor(score)}`} style={{ width: `${score}%` }} />
                </span>
                <span className="w-11 shrink-0 text-right font-bold tabular-nums">{score}점</span>
                <svg viewBox="0 0 24 24" className={`size-4 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="m5 9 7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {open && (
                <div className="space-y-5 pb-6">
                  <div>
                    <p className="leading-relaxed">{finding}</p>
                    {areas.length > 0 && <p className="mt-1 text-sm text-mute">부위: {areas.join(", ")}</p>}
                  </div>
                  {metric === "모공" && <PoreDetail pores={result.poreMeasurement} />}
                  <Part title="집에서">
                    <p className="leading-relaxed text-mute">{care.daily}</p>
                    <p className="mt-1 leading-relaxed text-mute">{care.massage.note}</p>
                    {care.massage.routineId && (
                      <button type="button" onClick={onOpenMassage} className="btn-quiet mt-3 h-11 px-4 text-sm">
                        마사지 보기
                      </button>
                    )}
                  </Part>
                  <Part title="제품">
                    <ProductList metric={metric} hold={hold} />
                  </Part>
                  <Part title="더 빠른 변화를 원하면">
                    <ProcedureList ids={care.procedureIds} />
                  </Part>
                  <PriceNote />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 text-sm font-bold text-cyan">{title}</h4>
      {children}
    </section>
  );
}

const ORIENTATION_NOTE: Record<NonNullable<PoreMeasurement["orientation"]>, string> = {
  세로형: "위아래로 늘어난 모양이에요. 탄력이 줄거나 피부가 아래로 당겨질 때 많이 보여요.",
  가로형: "옆으로 늘어난 모양이에요. 표정이나 건조로 결이 가로로 당겨질 때 보일 수 있어요.",
  원형: "뚜렷한 방향 없이 둥근 모양이에요. 피지가 많을 때 흔히 보여요.",
};

function PoreDetail({ pores }: { pores: PoreMeasurement | null }) {
  if (!pores) {
    return (
      <p className="rounded-lg border border-line px-4 py-3 text-sm leading-relaxed text-mute">
        모공 크기는 재지 못했어요. 밝은 곳에서 얼굴이 화면을 가득 채우게 후면 카메라로 찍은 사진을 올려 주세요.
      </p>
    );
  }
  const { orientation } = pores;
  const long = pores.averageMm * Math.sqrt(pores.elongation);
  const short = pores.averageMm / Math.sqrt(pores.elongation);
  const vertical = orientation !== "가로형";
  const round = orientation === null || orientation === "원형";
  const [rx, ry] = round ? [pores.averageMm, pores.averageMm] : vertical ? [short, long] : [long, short];
  return (
    <div className="flex gap-4 rounded-lg border border-line p-4">
      <svg viewBox="-0.6 -0.6 1.2 1.2" className="size-20 shrink-0" role="img" aria-label={`모공 모양: ${orientation ?? "방향 판별 불가"}`}>
        <path d="M-0.6 0H0.6M0 -0.6V0.6" stroke="var(--color-line)" strokeWidth="0.015" />
        <ellipse rx={rx} ry={ry} fill="rgb(41 121 255 / 0.35)" stroke="var(--color-cyan)" strokeWidth="0.025" />
      </svg>
      <div className="min-w-0">
        <p className="font-bold">
          평균 {pores.averageMm}mm, {orientation ?? "방향은 판별 불가"}
        </p>
        <p className="mt-0.5 text-sm text-mute tabular-nums">
          {orientation && `길이 비율 ${pores.elongation}배, `}1cm²당 {pores.perCm2}개
        </p>
        <p className="mt-1 text-sm leading-relaxed text-mute">
          {orientation
            ? ORIENTATION_NOTE[orientation]
            : "세로인지 가로인지 보려면 더 선명해야 해요. 메신저로 받은 사진 말고 휴대폰 원본을 올려 주세요."}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-mute">홍채 크기로 환산한 추정치예요. 조명과 초점에 따라 달라져요.</p>
      </div>
    </div>
  );
}
