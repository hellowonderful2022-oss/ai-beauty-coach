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

export const SKIN_AREAS = ["볼", "이마", "코 옆", "입가", "턱"] as const;
export type SkinArea = (typeof SKIN_AREAS)[number];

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

/* ── 메이크업 ─────────────────────────────────────────────── */

export interface MakeupStyle {
  id: string;
  name: string;
  /** 어떤 무드의 스타일인지 */
  mood: string;
  description: string;
  tags: string[];
  lip: { color: string; opacity: number };
  blush: { color: string; opacity: number; placement: "apple" | "high" | "sunkissed" };
  shadow: { color: string; opacity: number };
  liner: { color: string; opacity: number; wing: number };
}
