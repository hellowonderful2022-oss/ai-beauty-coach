import "server-only";
import type { FaceAnalysisInput, FacialAnalysisResult } from "@/types/beauty";

/**
 * AI 교체 지점 — 실제 AI를 붙일 때 수정하는 유일한 파일.
 *
 * 지금은 고정된 데모 결과를 돌려준다. 비대칭 지수만 스캔에서 실제로 측정한 값이고,
 * 나머지(피부·볼륨·두피·눈썹·시술)는 사진을 보지 않고 만든 예시다.
 *
 * Gemini 등을 연결하려면 이 함수의 본문만 바꾼다.
 *   - input.image: 얼굴 JPEG data URL (샘플 모드는 null)
 *   - API 키: process.env에서 읽는다 (서버에서만 실행됨)
 *   - 반환값: FacialAnalysisResult, meta.engine은 "live"
 */
export async function analyzeFace(input: FaceAnalysisInput): Promise<FacialAnalysisResult> {
  return {
    skinStatus: {
      dryAreas: ["볼", "입가"],
      creamLayers: 3,
      exfoliationNeeded: true,
      exfoliationAreas: ["코 옆", "턱"],
      comment: "볼과 입가가 건조해요. 수분크림을 얇게 펴 바르고 1분씩 흡수시키며 덧발라 주세요.",
    },
    contourDiagnosis: {
      volumeLossAreas: ["옆볼", "팔자"],
      asymmetryScore: input.measurements.asymmetryScore,
      scalpTightnessAlert: true,
      massageRoutineId: "cheek-lift-guasha",
      comment: "옆볼과 팔자 주변 볼륨이 꺼져 보여요. 두피와 관자 근막을 함께 풀어주면 좋아요.",
    },
    eyebrowAlert: {
      needed: true,
      comment: "눈썹산 아래 잔털이 자랐어요. 오늘 정리하면 좋아요.",
    },
    clinicalRecommendation: {
      homecareLimitReached: true,
      suggestedProcedures: [
        {
          name: "볼륨 필러",
          category: "필러",
          targetAreas: ["옆볼", "팔자"],
          reason: "마사지로는 이미 줄어든 볼륨 자체를 채우기 어려워요.",
          downtime: "붓기·멍 3~7일",
          caution: "드물게 혈관 폐색이 생길 수 있어 숙련된 전문의에게 받아야 해요.",
        },
        {
          name: "초음파 리프팅",
          category: "리프팅",
          targetAreas: ["옆볼"],
          reason: "피부 깊은 층의 탄력은 홈케어 자극이 닿기 어려워요.",
          downtime: "대부분 당일 일상 복귀",
          caution: "볼살이 적으면 더 꺼져 보일 수 있어 지방층 두께를 먼저 확인해야 해요.",
        },
      ],
      expectedImprovement:
        "옆볼 그늘과 팔자 음영이 옅어져 보일 수 있어요. 효과와 유지 기간은 사람마다 달라요.",
    },
    meta: { engine: "mock", analyzedAt: new Date().toISOString() },
  };
}
