"use client";

import { MASSAGE_ROUTINES } from "@/lib/massage-routines";
import type { FacialAnalysisResult } from "@/types/beauty";
import { METRIC_CARE } from "@/lib/care-catalog";
import { MassagePlayer } from "./MassagePlayer";
import { PriceNote, ProcedureList } from "./Offers";

type Result = { result: FacialAnalysisResult };

export function HomecareCard({ result: { skinStatus, eyebrowAlert } }: Result) {
  const { creamLayers, dryAreas, exfoliationNeeded, exfoliationAreas, comment } = skinStatus;
  return (
    <div className="space-y-7">
      <section>
        <h3 className="text-lg font-bold">
          {creamLayers === 1 ? "수분크림을 얇게 한 번만 발라 주세요" : `수분크림을 ${creamLayers}번 덧발라 주세요`}
        </h3>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {Array.from({ length: 5 }, (_, i) => (
            <span
              key={i}
              className={`h-9 flex-1 rounded-md ${i < creamLayers ? "bg-cyan" : "border border-dashed border-line"}`}
              style={i < creamLayers ? { opacity: 0.4 + (0.6 * (i + 1)) / creamLayers } : undefined}
            />
          ))}
        </div>
        <p className="mt-3 leading-relaxed text-mute">{comment}</p>
        {dryAreas.length > 0 && <Areas label="건조 부위" areas={dryAreas} />}
      </section>

      <section>
        <h3 className="text-lg font-bold">
          {exfoliationNeeded ? "각질 케어가 필요해요" : "오늘은 각질 케어를 쉬어도 돼요"}
        </h3>
        {exfoliationNeeded && (
          <>
            <p className="mt-1 leading-relaxed text-mute">
              저녁 세안 후 순한 각질 패드로 가볍게 닦아 주세요. 따가우면 바로 멈추세요.
            </p>
            <Areas label="각질 부위" areas={exfoliationAreas} />
          </>
        )}
      </section>

      <section>
        <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold">
          눈썹
          <span
            className={`rounded px-2 py-0.5 text-xs font-bold ${
              eyebrowAlert.needed ? "bg-heat text-ink" : "bg-raised text-mute"
            }`}
          >
            {eyebrowAlert.needed ? "정리할 때예요" : "아직 괜찮아요"}
          </span>
        </h3>
        <p className="mt-1 leading-relaxed text-mute">{eyebrowAlert.comment}</p>
      </section>
    </div>
  );
}

function Areas({ label, areas }: { label: string; areas: string[] }) {
  return (
    <dl className="mt-3 flex items-baseline gap-3 text-sm">
      <dt className="shrink-0 text-mute">{label}</dt>
      <dd className="font-semibold">{areas.join(", ")}</dd>
    </dl>
  );
}

export function MassageCard({ result: { contourDiagnosis } }: Result) {
  const { scalpTightnessAlert, massageRoutineId, comment } = contourDiagnosis;
  const routine = MASSAGE_ROUTINES[massageRoutineId];
  const minutes = Math.round(routine.steps.reduce((sum, step) => sum + step.seconds, 0) / 60);
  return (
    <div>
      <h3 className="text-lg font-bold">
        {routine.title} <span className="font-medium text-mute">{minutes}분</span>
      </h3>
      <p className="mt-1 mb-4 leading-relaxed text-mute">{comment}</p>
      <MassagePlayer key={routine.id} routine={routine} />
      {scalpTightnessAlert && (
        <p className="mt-4 rounded-lg border border-heat/50 bg-heat/10 px-4 py-3 text-sm leading-relaxed">
          두피가 당겨 있어요. 헤어라인부터 정수리까지 두피 마사지를 함께 해 주세요.
        </p>
      )}
      <a
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(routine.searchQuery)}`}
        target="_blank"
        rel="noreferrer"
        className="btn-quiet mt-4 grid h-12 place-items-center"
      >
        유튜브에서 관련 영상 찾기
      </a>
    </div>
  );
}

export function ProcedureCard({
  result: { clinicalRecommendation, skinScores },
  onOpenReport,
}: Result & { onOpenReport: () => void }) {
  const { homecareLimitReached, suggestedProcedures, expectedImprovement } = clinicalRecommendation;
  const lowest = [...skinScores].sort((a, b) => a.score - b.score).slice(0, 3);
  const optional = [...new Set(lowest.flatMap(({ metric }) => METRIC_CARE[metric].procedureIds))];
  const options = (
    <>
      <p className="mt-6 mb-3 font-semibold">
        {lowest.map(({ metric }) => metric).join(", ")} 점수를 더 올리고 싶다면
      </p>
      <ProcedureList ids={optional} />
      <div className="mt-3">
        <PriceNote />
      </div>
    </>
  );
  if (!homecareLimitReached) {
    return (
      <div>
        <h3 className="text-lg font-bold">꼭 받아야 할 시술은 없어요</h3>
        <p className="mt-1 leading-relaxed text-mute">{expectedImprovement}</p>
        {options}
      </div>
    );
  }
  return (
    <div>
      <h3 className="text-lg font-bold">홈케어만으로는 어려운 부위가 있어요</h3>
      <p className="mt-1 leading-relaxed text-mute">상담 때 물어볼 만한 시술을 정리했어요.</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {suggestedProcedures.map((procedure) => (
          <li key={procedure.name} className="py-4">
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-[17px] font-bold">{procedure.name}</span>
              <span className="text-sm text-heat">{procedure.targetAreas.join(", ")}</span>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-mute">{procedure.reason}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 leading-relaxed">{expectedImprovement}</p>
      <button type="button" onClick={onOpenReport} className="btn-primary mt-5 h-13 w-full">
        AI 시술 상담 리포트 보기
      </button>
      <p className="mt-3 text-xs leading-relaxed text-mute">
        의학적 진단이 아니에요. 시술은 반드시 전문의와 상담한 뒤 결정하세요.
      </p>
      {options}
    </div>
  );
}
