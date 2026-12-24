"use client";

import { useRef, useState } from "react";
import { formatPrice, PROCEDURES } from "@/lib/care-catalog";
import { MASSAGE_MAX_WIDTH_MM } from "@/lib/face-comparison";
import { useReferenceFace, type ReferenceStatus } from "@/lib/use-reference-face";
import type { FaceComparison, FaceFeatureComparison, FaceFeatureGroup } from "@/types/beauty";
import { ContourCanvas } from "./ContourCanvas";
import { PriceNote } from "./Offers";

const GROUPS: FaceFeatureGroup[] = ["골격", "눈썹", "눈", "코", "입"];
const PROBLEMS: Partial<Record<ReferenceStatus, string>> = {
  unreadable: "이 사진은 열 수 없어요. JPG나 PNG 사진을 골라 주세요.",
  "no-face": "얼굴을 찾지 못했어요. 정면이 잘 보이는 사진을 골라 주세요.",
  failed: "얼굴 인식 모델을 불러오지 못했어요. 다시 시도해 주세요.",
};

export function StyleCompare({ reference }: { reference: ReturnType<typeof useReferenceFace> }) {
  const input = useRef<HTMLInputElement>(null);
  const { status, comparison, isExample } = reference;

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
      {comparison && <Comparison comparison={comparison} />}
    </div>
  );
}

function Comparison({ comparison }: { comparison: FaceComparison }) {
  const [progress, setProgress] = useState(100);
  const [showTarget, setShowTarget] = useState(true);
  const [solid, setSolid] = useState<"mine" | "target">("mine");
  const [yawDeg, setYawDeg] = useState(0);
  const { targetYawDeg, targetMirrored } = comparison;

  return (
    <div className="mt-6">
      <div className="mb-3 flex gap-2">
        {(["mine", "target"] as const).map((face) => (
          <button
            key={face}
            type="button"
            aria-pressed={solid === face}
            onClick={() => setSolid(face)}
            className={`btn-quiet h-11 flex-1 text-sm ${solid === face ? "border-cyan text-cyan" : ""}`}
          >
            {face === "mine" ? "내 얼굴" : "추구미 얼굴"}
          </button>
        ))}
      </div>
      <ContourCanvas
        comparison={comparison}
        progress={progress / 100}
        showTarget={showTarget}
        solid={solid}
        yawDeg={yawDeg}
      />
      <label className="mt-3 flex items-center gap-3 text-sm">
        <span className="shrink-0">돌려 보기</span>
        <input
          type="range"
          min={-40}
          max={40}
          value={yawDeg}
          onChange={(event) => setYawDeg(Number(event.target.value))}
          aria-label="얼굴 돌려 보기"
          className="h-8 w-full accent-cyan"
        />
      </label>
      <div className="mt-1 flex gap-2">
        <button type="button" onClick={() => setYawDeg(0)} className="btn-quiet h-11 px-4 text-sm">
          정면
        </button>
        {targetMirrored && (
          <button type="button" onClick={() => setYawDeg(targetYawDeg)} className="btn-quiet h-11 px-4 text-sm">
            추구미 사진과 같은 각도
          </button>
        )}
      </div>
      <label className="mt-3 flex items-center gap-3 text-sm">
        <span className="shrink-0">지금</span>
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          onChange={(event) => setProgress(Number(event.target.value))}
          aria-label="마사지 전후"
          className="h-8 w-full accent-cyan"
        />
        <span className="shrink-0">마사지 8주 뒤</span>
      </label>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-heat">주황색이 줄어들 수 있는 폭이에요. 최대 {MASSAGE_MAX_WIDTH_MM}mm</p>
        <button type="button" aria-pressed={showTarget} onClick={() => setShowTarget(!showTarget)} className="btn-quiet h-11 px-3 text-sm">
          {showTarget ? "점선 숨기기" : "점선 보기"}
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-mute">
        34명이 8주 동안 페이셜 롤러를 쓴 연구에서 보고된 변화를 최대치로 그린 예시예요. 개인차가 크고, 멈추면 돌아올 수 있어요. 가까이서 찍은 사진은 코가 크고 얼굴이 좁게 재져요.
      </p>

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
  const { label, unit, mine, target, similarity, difference, massage, makeup, procedureIds } = feature;
  const same = similarity >= 85;
  return (
    <li className="py-4">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{label}</span>
        <span className="shrink-0 text-sm tabular-nums">
          나 {mine}
          {unit} <span className="text-mute">추구미 {target}{unit}</span>
        </span>
      </p>
      <p className={`mt-0.5 text-sm ${same ? "text-cyan" : "text-heat"}`}>{difference}</p>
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
