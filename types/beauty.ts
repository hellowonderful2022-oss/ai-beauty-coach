/**
 * 표준 데이터 규격 — 얼굴 분석 결과의 단일 기준(Single Source of Truth).
 *
 * AI(lib/ai-provider.ts)는 이 규격으로만 반환하고, UI(components/)는 이 규격만 소비합니다.
 * 필드를 바꿀 때는 lib/analysis-schema.ts(런타임 검증)도 함께 수정해야 하며,
 * 둘이 어긋나면 타입 검사가 실패합니다.
 */

/* ── 공통 어휘 ─────────────────────────────────────────────── */

export const VOLUME_LOSS_AREAS = ["옆볼", "팔자", "눈밑", "관자", "턱선"] as const;
export type VolumeLossArea = (typeof VOLUME_LOSS_AREAS)[number];

export const SKIN_AREAS = ["볼", "이마", "코", "코 옆", "입가", "입술", "턱"] as const;
export type SkinArea = (typeof SKIN_AREAS)[number];

/** 피부 점수 항목. 모두 0~100점이고 100점은 흠이 보이지 않는 "깐달걀" 피부다. */
export const SKIN_METRICS = ["수분", "각질", "붉은 기", "유분", "모공", "입술", "흉터"] as const;
export type SkinMetric = (typeof SKIN_METRICS)[number];

export const MASSAGE_ROUTINE_IDS = [
  "cheek-lift-guasha",
  "nasolabial-release",
  "scalp-fascia-lift",
] as const;
export type MassageRoutineId = (typeof MASSAGE_ROUTINE_IDS)[number];

/* ── 분석 결과 ─────────────────────────────────────────────── */

export interface SkinStatus {
  /** 건조 부위 */
  dryAreas: SkinArea[];
  /** 수분크림 추천 레이어링 횟수 (1~5) */
  creamLayers: number;
  /** 각질 관리 필요 여부 */
  exfoliationNeeded: boolean;
  /** 각질 관리 부위. exfoliationNeeded가 false면 빈 배열 */
  exfoliationAreas: SkinArea[];
  /** 오늘의 스킨케어 코멘트 */
  comment: string;
}

export interface SkinScore {
  metric: SkinMetric;
  /** 0~100. 높을수록 좋다 */
  score: number;
  /** 해당 증상이 보이는 부위 */
  areas: SkinArea[];
  /** 사진에서 보이는 상태 */
  finding: string;
}

export interface PoreMeasurement {
  /** 눈에 띄는 모공의 평균 지름(mm). 홍채 크기로 환산한 추정치 */
  averageMm: number;
  /** 얼굴 세로축 기준 모공이 늘어난 방향. 해상도가 부족해 알 수 없으면 null */
  orientation: "세로형" | "가로형" | "원형" | null;
  /** 긴 쪽 ÷ 짧은 쪽. 1이면 완전한 원 */
  elongation: number;
  /** 볼 1cm²당 눈에 띄는 모공 수 */
  perCm2: number;
}

export interface ContourDiagnosis {
  /** 볼륨 꺼짐 부위. 예: ["옆볼", "팔자"] */
  volumeLossAreas: VolumeLossArea[];
  /** 안면 비대칭 지수 0~100. 0이 완전 대칭, 높을수록 비대칭 */
  asymmetryScore: number;
  /** 두피 마사지 필요 알림 */
  scalpTightnessAlert: boolean;
  /** 추천 괄사/두피 마사지 영상 ID → lib/massage-routines.ts */
  massageRoutineId: MassageRoutineId;
  /** 윤곽·두피 상태 코멘트 */
  comment: string;
}

export interface EyebrowAlert {
  /** 눈썹 정리 주기 알림 여부 */
  needed: boolean;
  comment: string;
}

export interface SuggestedProcedure {
  name: string;
  category: "필러" | "리프팅" | "스킨부스터" | "보톡스" | "수술";
  targetAreas: VolumeLossArea[];
  /** 추천 이유 */
  reason: string;
  /** 일반적인 회복 기간 */
  downtime: string;
  /** 부작용·주의사항 */
  caution: string;
}

export interface ClinicalRecommendation {
  /** 홈케어 한계 도달 여부 */
  homecareLimitReached: boolean;
  /** 추천 성형/리프팅 시술. homecareLimitReached가 false면 빈 배열 */
  suggestedProcedures: SuggestedProcedure[];
  /** 기대 개선 효과 설명 */
  expectedImprovement: string;
}

export interface AnalysisMeta {
  /** "mock"이면 UI가 반드시 데모 데이터임을 표시한다 */
  engine: "mock" | "live";
  /** ISO 8601 */
  analyzedAt: string;
}

export interface FacialAnalysisResult {
  skinStatus: SkinStatus;
  /** SKIN_METRICS의 모든 항목이 하나씩 들어 있다 */
  skinScores: SkinScore[];
  /** 사진 해상도가 부족하면 null */
  poreMeasurement: PoreMeasurement | null;
  contourDiagnosis: ContourDiagnosis;
  eyebrowAlert: EyebrowAlert;
  clinicalRecommendation: ClinicalRecommendation;
  meta: AnalysisMeta;
}

/* ── 분석 요청 ─────────────────────────────────────────────── */

export const SCAN_MODES = ["camera", "photo", "sample"] as const;
export type ScanMode = (typeof SCAN_MODES)[number];

export interface FaceMeasurements {
  /** 3D 랜드마크로 계산한 비대칭 지수 0~100 */
  asymmetryScore: number;
  /** 고개 좌우 회전(도). 0이 정면 */
  yawDeg: number;
  /** 고개 기울기(도). 0이 수평 */
  rollDeg: number;
  /** 사진 픽셀에서 잰 모공. 잴 수 없으면 null */
  pores: PoreMeasurement | null;
}

export interface FaceAnalysisInput {
  mode: ScanMode;
  /** JPEG data URL. 샘플 모드는 null */
  image: string | null;
  measurements: FaceMeasurements;
}

/* ── 스캔 프레임 (엔진 → 화면) ─────────────────────────────── */

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** 한 순간의 얼굴. 좌표는 모두 width×height 픽셀 기준이며 z는 작을수록 앞쪽. */
export interface FaceFrame {
  /** 거울 모드가 이미 적용된 이미지. 샘플 모드는 null */
  image: HTMLCanvasElement | null;
  width: number;
  height: number;
  /** 얼굴을 찾지 못하면 null. 앞의 468개가 메쉬 정점 */
  landmarks: Point3[] | null;
}

/* ── 추구미 비교 ──────────────────────────────────────────── */

export type FaceFeatureGroup = "골격" | "눈썹" | "눈" | "코" | "입";

export interface FaceFeatureComparison {
  id: string;
  group: FaceFeatureGroup;
  label: string;
  unit: "°" | "%";
  mine: number;
  target: number;
  /** 0~100. 100이면 같다 */
  similarity: number;
  /** 렌즈 왜곡에 따라 값이 크게 흔들리면 false. 채점에서 뺀다 */
  reliable: boolean;
  /** 차이를 말로 풀어 쓴 문장 */
  difference: string;
  /** 방법별로 바꿀 수 있는 정도 */
  massage: string;
  makeup: string;
  /** lib/care-catalog.ts의 시술 ID */
  procedureIds: string[];
}

/** 정면으로 돌려 놓은 얼굴. 단위 mm, 원점은 미간. */
export type FrontalFace = Point3[];

/** 사진에서 뽑은 화장 색 */
export interface LookColors {
  skin: string;
  lip: string;
  cheek: string;
  /** 피부와 눈썹의 밝기 차이 */
  contrast: number;
}

export type StyleFitGrade = "A" | "B" | "C" | "D";

export interface StyleFit {
  /** 점수가 높은 순 */
  moods: {
    id: string;
    name: string;
    why: string;
    score: number;
    grade: StyleFitGrade;
    strengths: string[];
    gaps: string[];
    makeup: MakeupStyle;
  }[];
  /** 추구미 얼굴이 속한 무드 */
  targetMoodId: string;
}

export type FaceLineGrade = "꺼짐 없음" | "살짝 꺼짐" | "뚜렷한 꺼짐";

/** 얼굴 옆선이 안으로 들어간 정도 */
export interface FaceLine {
  temple: { depthMm: number; grade: FaceLineGrade };
  cheek: { depthMm: number; grade: FaceLineGrade };
  /** 너무 가까이서 찍어 옆선을 믿기 어려운 사진 */
  tooClose: boolean;
}

export type FaceEffortId = "brow" | "liner" | "lip" | "shading" | "massage";

/** 추구미에 가까워지려고 직접 할 수 있는 노력 */
export interface FaceEffort {
  id: FaceEffortId;
  label: string;
  how: string;
  minutes: string;
  /** 추구미에 가장 가까워지는 조절 값. 뜻은 lib/face-efforts.ts에 있다 */
  values: number[];
  /** 이 노력만 했을 때 닮은 정도가 오르는 폭(%p). 0이면 도움이 되지 않는다 */
  gain: number;
  /** 내 사진 위에 화장으로 그려 보일 수 있는지 */
  onPhoto: boolean;
}

export interface FaceComparison {
  similarity: number;
  features: FaceFeatureComparison[];
  mine: FrontalFace;
  /** 내 얼굴 폭에 맞춰 크기를 조절한 추구미 얼굴 */
  target: FrontalFace;
  /** 추구미 사진에서 고개가 돌아간 각도 */
  targetYawDeg: number;
  /** 고개가 돌아가 있어 잘 보이는 쪽을 반대쪽에 비춰 만든 대칭 얼굴이면 true */
  targetMirrored: boolean;
  /** 가까이서 찍어 왜곡을 편 경우, 펴기 전 얼굴 폭(mm). 아니면 null */
  selfieWidthMm: number | null;
}

/* ── 관리 방법과 비용 ─────────────────────────────────────── */

export interface PriceRange {
  min: number;
  max: number;
  /** 예: "1회" */
  per: string;
}

export interface CareProduct {
  id: string;
  name: string;
  how: string;
  price: PriceRange;
  searchQuery: string;
  /** 자극이 있어 붉은 피부에는 미뤄야 하는 제품 */
  irritating: boolean;
  /** 제휴 링크. 있으면 화면에 반드시 "광고"로 표시된다 */
  partnerUrl: string | null;
}

export interface CareProcedure {
  id: string;
  name: string;
  effect: string;
  downtime: string;
  caution: string;
  /** 근거 있는 시세를 찾지 못했으면 null */
  price: PriceRange | null;
  /** 정액 광고만 허용. 환자 연결 수수료는 의료법 위반 소지가 있다 */
  sponsor: { clinic: string; url: string } | null;
}

/* ── 메이크업 ─────────────────────────────────────────────── */

export interface MakeupStyle {
  id: string;
  name: string;
  /** 어떤 무드의 스타일인지 */
  mood: string;
  description: string;
  tags: string[];
  lip: { color: string; opacity: number; blend?: "multiply" | "color" };
  blush: { color: string; opacity: number; placement: "apple" | "high" | "sunkissed" | "undereye" };
  shadow: { color: string; opacity: number };
  liner: { color: string; opacity: number; wing: number };
}
