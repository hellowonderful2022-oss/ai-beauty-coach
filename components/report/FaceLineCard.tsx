"use client";

import { LINE_LIMITS_MM } from "@/lib/face-line";
import { useFaceLine } from "@/lib/use-face-line";
import type { FaceFrame } from "@/types/beauty";
import { PriceNote, ProcedureList } from "./Offers";

/** 땅콩형처럼 옆선이 들어간 곳이 있는지 재고, 매끈해 보이게 하는 방법을 알려 준다. */
export function FaceLineCard({ frame }: { frame: FaceFrame }) {
  const state = useFaceLine(frame);
  if (state.status === "unavailable") return null;
  if (state.status === "loading") return <p className="mt-9 text-sm text-mute">얼굴 옆선을 재고 있어요.</p>;
  const { line } = state;
  const zones = [
    { name: "관자놀이", ...line.temple },
    { name: "광대 아래 옆볼", ...line.cheek },
  ];
  const hollow = zones.filter((zone) => zone.grade !== "꺼짐 없음");
  return (
    <section className="mt-9">
      <h3 className="text-lg font-bold">
        {hollow.length ? `${hollow.map((zone) => zone.name).join(", ")}에 꺼짐이 있어요` : "옆선에 땅콩형 꺼짐은 없어요"}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-mute">
        윤곽을 고무줄로 감쌌을 때 뜨는 틈을 쟀어요. {LINE_LIMITS_MM.slight}mm부터 살짝, {LINE_LIMITS_MM.clear}mm부터 뚜렷한 꺼짐으로 봐요.
      </p>
      <dl className="mt-3 divide-y divide-line border-y border-line">
        {zones.map((zone) => (
          <div key={zone.name} className="flex justify-between py-3">
            <dt>{zone.name}</dt>
            <dd className="font-semibold tabular-nums">
              {zone.depthMm}mm, {zone.grade}
            </dd>
          </div>
        ))}
      </dl>
      {line.tooClose && (
        <p className="mt-3 text-sm leading-relaxed text-heat">
          너무 가까이서 찍은 사진이라 옆선이 실제보다 좁고 밋밋하게 나와요. 머리를 뒤로 묶고 1.5m 떨어져 2배 줌으로 찍으면 확실히 알 수 있어요.
        </p>
      )}
      <h4 className="mt-5 text-sm font-bold text-cyan">옆선을 매끈하게</h4>
      <ul className="mt-2 space-y-1.5 leading-relaxed">
        <li>머리: 관자놀이 옆에 볼륨을 넣고, 귀 앞 잔머리를 광대 높이까지 내려요.</li>
        <li>화장: 관자놀이는 밝히고 광대 옆과 턱선 바깥은 옅게 음영을 줘요.</li>
        <li>피할 것: 가르마를 붙여 묶거나, 광대 바로 옆에서 끊기는 단발은 굴곡이 더 보여요.</li>
      </ul>
      <p className="mt-2 text-sm text-mute">마사지로는 꺼진 곳이 채워지지 않아요.</p>
      <h4 className="mt-5 mb-2 text-sm font-bold text-cyan">
        {hollow.length ? "채우고 싶다면" : "지금 사진으로는 권하지 않지만, 알아 둘 시술"}
      </h4>
      <ProcedureList ids={["temple-filler"]} />
      <div className="mt-3">
        <PriceNote />
      </div>
    </section>
  );
}
