import type { CareProcedure, CareProduct, MassageRoutineId, PriceRange, SkinMetric } from "@/types/beauty";

/**
 * 관리 방법·제품·시술 목록. 제휴와 협찬도 여기에서만 연결한다.
 *
 * - 제품: partnerUrl에 제휴 링크를 넣으면 화면에 "광고"가 자동으로 붙는다.
 * - 시술: sponsor에는 정액 광고만 넣는다. 환자를 연결하고 건당·매출 비율로 받는 수수료는
 *   의료법 제27조 제3항(환자 소개·알선·유인 금지) 위반 소지가 크다.
 * - 광고 여부가 점수나 추천 순서를 바꾸게 만들지 않는다.
 */

/** 시술 가격은 2026년 12월에 공개된 병원 가격표와 시세 정리 글을 모은 범위(원). */
const price = (min: number, max: number, per = "1회"): PriceRange => ({ min: min * 10_000, max: max * 10_000, per });

const PROCEDURE_LIST: CareProcedure[] = [
  { id: "vascular-laser", name: "혈관 레이저(브이빔·엑셀V)", effect: "늘어난 혈관을 줄여 붉은 기를 옅게 해요", downtime: "붉은 기·멍 0~7일", caution: "여러 번 받아야 하고, 먼저 피부과에서 붉은 원인을 확인해야 해요", price: price(10, 33), sponsor: null },
  { id: "rf-microneedle", name: "고주파 니들(포텐자 등)", effect: "모공 주변 탄력을 채워 덜 보이게 해요", downtime: "붉은 기 1~3일", caution: "색소 침착이 생길 수 있어 자외선 차단이 꼭 필요해요", price: price(15, 25), sponsor: null },
  { id: "fractional-laser", name: "프락셀 레이저", effect: "패인 흉터와 피부결을 완만하게 해요", downtime: "딱지·붉은 기 3~7일", caution: "피부색이 짙으면 색소 침착 위험이 커요", price: price(15, 40), sponsor: null },
  { id: "subcision", name: "서브시전", effect: "흉터를 아래로 당기는 조직을 끊어 줘요", downtime: "멍 5~10일", caution: "패인 흉터에만 맞아요", price: price(10, 30), sponsor: null },
  { id: "rejuran", name: "리쥬란 힐러", effect: "피부 속 수분과 탄력을 보충해요", downtime: "주사 자국 1~3일", caution: "연어 성분 알레르기가 있으면 받을 수 없어요", price: price(22, 40), sponsor: null },
  { id: "aqua-peel", name: "아쿠아필", effect: "묵은 각질과 피지를 물로 녹여 빼요", downtime: "거의 없음", caution: "피부가 붉고 따가운 날은 피해야 해요", price: null, sponsor: null },
  { id: "lip-filler", name: "입술 필러", effect: "입술 볼륨과 세로 주름을 채워요", downtime: "붓기·멍 3~7일", caution: "드물게 혈관이 막힐 수 있어 숙련된 의사에게 받아야 해요", price: price(15, 35, "1cc"), sponsor: null },
  { id: "masseter-botox", name: "사각턱 보톡스", effect: "씹는 근육이 커서 넓은 턱을 갸름하게 해요", downtime: "거의 없음", caution: "뼈가 넓은 턱에는 효과가 적고, 볼이 꺼져 보일 수 있어요", price: price(5, 15), sponsor: null },
  { id: "ultrasound-lifting", name: "초음파 리프팅(울쎄라)", effect: "처진 턱선과 볼을 당겨요", downtime: "붓기·통증 1~7일", caution: "볼살이 적으면 더 꺼져 보일 수 있어요", price: price(80, 200, "300샷"), sponsor: null },
  { id: "temple-filler", name: "관자·옆볼 필러", effect: "꺼진 곳을 채워 옆선을 매끈하게 해요. 보통 양쪽에 1~4cc가 들어요", downtime: "붓기·멍 3~7일", caution: "드물지만 혈관이 막히면 실명까지 갈 수 있어요. 응급 대처가 되는 숙련된 의사에게만 받으세요", price: price(5, 37, "1cc"), sponsor: null },
  { id: "lateral-canthoplasty", name: "뒤트임", effect: "눈꼬리 길이와 각도를 바꿔요", downtime: "붓기 1~2주", caution: "수술이에요. 흰자가 드러나거나 다시 붙을 수 있어요", price: price(43, 165, "수술"), sponsor: null },
  { id: "ptosis-correction", name: "눈매교정", effect: "눈 뜨는 힘을 보강해 눈이 더 크게 떠져요", downtime: "붓기 2~4주", caution: "수술이에요. 눈이 덜 감기거나 좌우가 다를 수 있어요", price: price(50, 350, "수술"), sponsor: null },
  { id: "alar-reduction", name: "콧볼 축소", effect: "콧볼 폭을 줄여요", downtime: "붓기 1~2주", caution: "수술이에요. 흉터가 남고 되돌리기 어려워요", price: price(100, 120, "수술"), sponsor: null },
  { id: "mouth-corner-botox", name: "입꼬리 보톡스", effect: "입꼬리를 내리는 근육을 풀어요", downtime: "거의 없음", caution: "표정이 어색해질 수 있고 3~6개월 뒤 돌아와요", price: null, sponsor: null },
  { id: "brow-tattoo", name: "눈썹 반영구", effect: "눈썹 선과 각도를 새로 잡아요", downtime: "딱지 5~7일", caution: "한번 하면 몇 년 가요. 먼저 눈썹 그리기로 연습해 보세요", price: null, sponsor: null },
];

export const PROCEDURES: Record<string, CareProcedure> = Object.fromEntries(
  PROCEDURE_LIST.map((item) => [item.id, item]),
);

interface MetricCare {
  daily: string;
  /** 마사지로 할 수 있는 것과 없는 것 */
  massage: { note: string; routineId: MassageRoutineId | null };
  products: CareProduct[];
  procedureIds: string[];
}

/** 제품 가격은 대략적인 시중 가격대다. 특정 상품의 가격이 아니다. */
const product = (
  id: string,
  name: string,
  how: string,
  [min, max]: [number, number],
  searchQuery: string,
  irritating = false,
): CareProduct => ({ id, name, how, price: { min, max, per: "1개" }, searchQuery, irritating, partnerUrl: null });

export const METRIC_CARE: Record<SkinMetric, MetricCare> = {
  수분: {
    daily: "세안 후 3분 안에 보습제를 바르고, 물 온도는 미지근하게 유지해 주세요.",
    massage: { note: "크림을 바를 때 가볍게 눌러 흡수시키는 정도면 충분해요.", routineId: null },
    products: [
      product("ceramide-cream", "세라마이드 크림", "아침저녁 마지막 단계에 발라요", [15_000, 40_000], "세라마이드 크림"),
      product("hyaluronic-serum", "히알루론산 세럼", "물기가 남은 얼굴에 먼저 발라요", [10_000, 30_000], "히알루론산 세럼"),
    ],
    procedureIds: ["rejuran"],
  },
  각질: {
    daily: "뜯거나 문지르지 말고, 일주일에 1~2번만 순하게 정리해 주세요.",
    massage: { note: "각질이 일어난 날은 괄사를 쉬어 주세요.", routineId: null },
    products: [product("pha-toner", "PHA 토너", "저녁에 주 1~2회 화장솜으로 닦아요", [12_000, 30_000], "PHA 토너", true)],
    procedureIds: ["aqua-peel"],
  },
  "붉은 기": {
    daily: "뜨거운 물과 사우나, 술을 줄이고 자외선 차단제를 매일 발라 주세요.",
    massage: { note: "문지르면 더 붉어질 수 있어요. 얼굴 대신 두피를 풀어 주세요.", routineId: "scalp-fascia-lift" },
    products: [
      product("azelaic-serum", "아젤라산 세럼", "저녁에 이틀에 한 번부터 시작해요", [12_000, 35_000], "아젤라산 세럼"),
      product("mineral-sunscreen", "무기자차 선크림", "아침 마지막 단계에 넉넉히 발라요", [12_000, 30_000], "무기자차 선크림"),
    ],
    procedureIds: ["vascular-laser"],
  },
  유분: {
    daily: "세안은 하루 두 번까지만 하고, 낮에는 기름종이로 눌러 닦아 주세요.",
    massage: { note: "마사지로 피지 분비를 줄일 수는 없어요.", routineId: null },
    products: [
      product("niacinamide-serum", "나이아신아마이드 세럼", "아침저녁 토너 다음에 발라요", [6_000, 25_000], "나이아신아마이드 세럼"),
      product("gel-cream", "오일프리 젤크림", "이마와 코는 얇게 발라요", [10_000, 30_000], "오일프리 젤크림"),
    ],
    procedureIds: ["aqua-peel"],
  },
  모공: {
    daily: "코팩은 피하고, 자외선 차단으로 탄력을 지켜 주세요.",
    massage: { note: "마사지로 모공 크기는 줄지 않아요. 세게 하면 오히려 늘어나 보일 수 있어요.", routineId: null },
    products: [
      product("bha-toner", "BHA(살리실산) 토너", "저녁에 주 2~3회 코와 볼 안쪽에 발라요", [15_000, 35_000], "BHA 살리실산 토너", true),
      product("retinol-serum", "저함량 레티놀 세럼", "저녁에 주 2회부터 시작해요. 임신 중에는 쓰지 않아요", [15_000, 45_000], "저함량 레티놀 세럼", true),
    ],
    procedureIds: ["rf-microneedle", "rejuran"],
  },
  입술: {
    daily: "침을 바르거나 각질을 뜯지 말고, 자기 전에 립밤을 두껍게 올려 주세요.",
    massage: { note: "립밤을 바른 뒤 손끝으로 원을 그리며 10초만 문질러 주세요.", routineId: null },
    products: [
      product("lip-balm", "무향 립밤", "하루 4~5번 덧발라요", [3_000, 15_000], "무향 립밤 바세린"),
      product("lip-mask", "립 슬리핑 마스크", "자기 전에 도톰하게 발라요", [12_000, 25_000], "립 슬리핑 마스크"),
    ],
    procedureIds: ["lip-filler"],
  },
  흉터: {
    daily: "새로 난 뾰루지는 짜지 말고 패치를 붙이고, 자외선 차단으로 자국이 짙어지지 않게 해 주세요.",
    massage: { note: "마사지로 패인 흉터는 채워지지 않아요.", routineId: null },
    products: [
      product("vitamin-c", "비타민C 세럼", "아침에 발라 붉고 갈색인 자국을 관리해요", [15_000, 45_000], "비타민C 세럼", true),
      product("spot-patch", "하이드로콜로이드 패치", "뾰루지가 터진 자리에 바로 붙여요", [3_000, 10_000], "하이드로콜로이드 패치"),
    ],
    procedureIds: ["fractional-laser", "subcision"],
  },
};

const won = new Intl.NumberFormat("ko-KR");

export function formatPrice({ min, max, per }: PriceRange): string {
  const large = min >= 10_000 && min % 10_000 === 0 && max % 10_000 === 0;
  const range = large
    ? `${won.format(min / 10_000)}~${won.format(max / 10_000)}만 원`
    : `${won.format(min)}~${won.format(max)}원`;
  return `${per} ${range}`;
}

export const shoppingSearchUrl = (query: string) =>
  `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(query)}`;
