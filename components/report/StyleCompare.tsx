"use client";

import { useRef } from "react";
import { formatPrice, PROCEDURES } from "@/lib/care-catalog";
import { useReferenceFace, type ReferenceStatus } from "@/lib/use-reference-face";
import type { FaceComparison, FaceFeatureComparison, FaceFeatureGroup, FaceFrame, LookColors } from "@/types/beauty";
import { EffortView } from "./EffortView";
import { FaceLineCard } from "./FaceLineCard";
import { StyleFitCard } from "./StyleFitCard";
import { PriceNote } from "./Offers";

const GROUPS: FaceFeatureGroup[] = ["골격", "눈썹", "눈", "코", "입"];
const PROBLEMS: Partial<Record<ReferenceStatus, string>> = {
  unreadable: "이 사진은 열 수 없어요. JPG나 PNG 사진을 골라 주세요.",
  "no-face": "얼굴을 찾지 못했어요. 정면이 잘 보이는 사진을 골라 주세요.",
  failed: "얼굴 인식 모델을 불러오지 못했어요. 다시 시도해 주세요.",
};

export function StyleCompare({ reference, frame }: { reference: ReturnType<typeof useReferenceFace>; frame: FaceFrame }) {
  const input = useRef<HTMLInputElement>(null);
  const { status, comparison, colors, isExample } = reference;

  return (
    <div>
      <h3 className="text-lg font-bold">
        {comparison && !isExample ? `추구미와 ${comparison.similarity}% 닮았어요` : "닮고 싶은 얼굴을 올려 주세요"}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-mute">
        정면에 무표정인 사진이 정확해요. 올린 사진은 서버로 보내지 않고 이 기기에서만 비교해요.
      </p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="추구미 사진 선택"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void reference.openPhoto(file);
        }}
      />
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={status === "loading"}
          onClick={() => input.current?.click()}
          className="btn-primary h-13 flex-1"
        >
          {status === "loading" ? "얼굴을 비교하고 있어요" : comparison && !isExample ? "다른 사진 올리기" : "추구미 사진 올리기"}
        </button>
        {!comparison && (
          <button type="button" onClick={reference.openStandard} className="btn-quiet h-13 px-4 text-sm">
            예시 보기
          </button>
        )}
      </div>
      {PROBLEMS[status] && <p role="alert" className="mt-3 text-sm text-heat">{PROBLEMS[status]}</p>}
      {comparison?.targetMirrored && (
        <p className="mt-3 text-sm leading-relaxed text-mute">
          옆모습 사진이라 잘 보이는 쪽을 반대쪽에 비춰 대칭인 정면 3D 얼굴을 만들었어요. 가려진 쪽은 실제와 다를 수 있어요.
        </p>
      )}
      {isExample && (
        <p className="mt-3 text-sm text-heat">
          지금은 3D 기본 얼굴과 비교한 예시예요. 미의 기준이 아니니 추구미 사진을 올려 주세요.
        </p>
      )}
      {comparison && <Comparison key={reference.version} comparison={comparison} colors={colors} frame={frame} />}
      <FaceLineCard frame={frame} />
    </div>
  );
}

function Comparison({ comparison, colors, frame }: { comparison: FaceComparison; colors: LookColors | null; frame: FaceFrame }) {
  return (
    <div>
      <StyleFitCard comparison={comparison} colors={colors} frame={frame} />
      <EffortView comparison={comparison} frame={frame} />
      <h3 className="mt-9 text-lg font-bold">부위별 차이</h3>
      {comparison.selfieWidthMm && (
        <p className="mt-1 text-sm leading-relaxed text-mute">
          가까이서 찍어 얼굴 폭이 {comparison.selfieWidthMm}mm로 좁게 나온 사진이라 왜곡을 펴서 비교했어요. 펴는 정도에 따라 크게 달라지는 항목은 채점하지 않아요.
        </p>
      )}
      {GROUPS.map((group) => (
        <section key={group} className="mt-7">
          <h4 className="text-[17px] font-bold">{group}</h4>
          <ul className="mt-1 divide-y divide-line">
            {comparison.features
              .filter((feature) => feature.group === group)
              .map((feature) => (
                <Feature key={feature.id} feature={feature} />
              ))}
          </ul>
        </section>
      ))}
      <div className="mt-6">
        <PriceNote />
      </div>
    </div>
  );
}

function Feature({ feature }: { feature: FaceFeatureComparison }) {
  const { label, unit, mine, target, similarity, reliable, difference, massage, makeup, procedureIds } = feature;
  const same = !reliable || similarity >= 85;
  return (
    <li className="py-4">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{label}</span>
        <span className="shrink-0 text-sm tabular-nums">
          나 {mine}
          {unit} <span className="text-mute">추구미 {target}{unit}</span>
        </span>
      </p>
      <p className={`mt-0.5 text-sm ${!reliable ? "text-mute" : same ? "text-cyan" : "text-heat"}`}>{reliable ? difference : "판정 보류. 1.5m 떨어져 찍은 사진이 필요해요"}</p>
      {!same && (
        <dl className="mt-2 grid grid-cols-[3.5rem_1fr] gap-y-1.5 text-sm leading-relaxed">
          <dt className="text-mute">마사지</dt>
          <dd>{massage}</dd>
          <dt className="text-mute">화장</dt>
          <dd>{makeup}</dd>
          {procedureIds.length > 0 && (
            <>
              <dt className="text-mute">시술</dt>
              <dd>
                {procedureIds.map((id) => {
                  const { name, price, caution } = PROCEDURES[id];
                  return (
                    <span key={id} className="block">
                      {name}, {price ? formatPrice(price) : "가격은 병원 문의"}
                      <span className="block text-mute">{caution}.</span>
                    </span>
                  );
                })}
              </dd>
            </>
          )}
        </dl>
      )}
    </li>
  );
}
