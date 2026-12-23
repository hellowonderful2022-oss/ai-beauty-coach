import { formatPrice, METRIC_CARE, PROCEDURES, shoppingSearchUrl } from "@/lib/care-catalog";
import type { SkinMetric } from "@/types/beauty";

/** 광고 표시는 추천 내용 바로 앞에, 접히지 않는 자리에 둔다(공정위 추천·보증 심사지침). */
function AdBadge() {
  return <span className="mr-1.5 rounded bg-heat px-1.5 py-0.5 text-[11px] font-bold text-ink">광고</span>;
}

export function ProductList({ metric, hold }: { metric: SkinMetric; hold: boolean }) {
  return (
    <ul className="space-y-3">
      {METRIC_CARE[metric].products.map((item) => (
        <li key={item.id}>
          <a
            href={item.partnerUrl ?? shoppingSearchUrl(item.searchQuery)}
            target="_blank"
            rel={item.partnerUrl ? "sponsored noreferrer" : "noreferrer"}
            className="flex items-start justify-between gap-3 rounded-lg border border-line p-3 transition-colors hover:border-cobalt"
          >
            <span className="min-w-0">
              <span className="block font-semibold">
                {item.partnerUrl && <AdBadge />}
                {item.name}
              </span>
              <span className="mt-0.5 block text-sm text-mute">{item.how}</span>
              {hold && item.irritating && (
                <span className="mt-1 block text-sm text-heat">붉은 기가 가라앉은 뒤에 시작하세요.</span>
              )}
              {item.partnerUrl && (
                <span className="mt-1 block text-xs text-mute">구매하면 이 앱이 수수료를 받아요.</span>
              )}
            </span>
            <span className="shrink-0 text-right text-sm">
              <span className="block tabular-nums">약 {formatPrice({ ...item.price, per: "" }).trim()}</span>
              <span className="text-cyan">{item.partnerUrl ? "구매하기" : "가격 비교"}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function ProcedureList({ ids }: { ids: string[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {ids.map((id) => {
        const item = PROCEDURES[id];
        return (
          <li key={id} className="py-3">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{item.name}</span>
              <span className="shrink-0 text-sm tabular-nums">
                {item.price ? formatPrice(item.price) : "가격은 병원 문의"}
              </span>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-mute">
              {item.effect}. 회복: {item.downtime}.
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-mute">주의: {item.caution}.</p>
            {item.sponsor && (
              <a href={item.sponsor.url} target="_blank" rel="sponsored noreferrer" className="btn-quiet mt-2 inline-block px-3 py-2 text-sm">
                <AdBadge />
                {item.sponsor.clinic}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function PriceNote() {
  return (
    <p className="text-xs leading-relaxed text-mute">
      시술 가격은 2026년에 공개된 병원 가격표와 시세 글을 모은 범위이고, 제품 가격은 대략적인 가격대예요. 병원과 상품에 따라 달라요. 시술은 전문의와 상담한 뒤 결정하세요.
    </p>
  );
}
