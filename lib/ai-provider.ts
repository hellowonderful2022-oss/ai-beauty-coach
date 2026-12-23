import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { analysisResultSchema } from "./analysis-schema";
import type { FaceAnalysisInput, FacialAnalysisResult } from "@/types/beauty";

/**
 * AI 교체 지점 — AI를 바꿀 때 수정하는 유일한 파일.
 *
 * ANTHROPIC_API_KEY가 있고 사진이 있으면 Claude가 실제로 분석하고(meta.engine "live"),
 * 키가 없거나 샘플 모드면 고정된 데모 결과를 돌려준다(meta.engine "mock").
 * Claude 호출이 실패하면 데모로 대신하지 않고 오류를 낸다. 가짜 결과를 진짜로 오해하면 안 된다.
 */
export async function analyzeFace(input: FaceAnalysisInput): Promise<FacialAnalysisResult> {
  if (!input.image || !process.env.ANTHROPIC_API_KEY) return demoResult(input);
  return analyzeWithClaude(input.image, input);
}

const MODEL = "claude-opus-5-6";

/** 비대칭 지수는 3D 좌표로 이미 측정했으므로 Claude에게 추측시키지 않는다. */
const claudeSchema = analysisResultSchema.omit({ meta: true }).extend({
  contourDiagnosis: analysisResultSchema.shape.contourDiagnosis.omit({ asymmetryScore: true }),
});

const INSTRUCTIONS = `당신은 사용자가 직접 올린 자기 얼굴 사진을 보고 오늘의 외모 관리를 돕는 코치입니다. 결과는 앱 화면에 그대로 표시됩니다.

판단 기준
- 사진에서 실제로 보이는 것만 근거로 삼습니다. 조명, 화장, 보정, 화질 때문에 확실하지 않으면 해당 부위를 넣지 말고 comment에 그 이유를 적습니다. 문제가 없으면 빈 배열과 false가 올바른 답입니다.
- 그늘은 조명 때문일 수 있습니다. 볼륨 꺼짐은 양쪽 조명 차이로 설명되지 않을 때만 넣습니다.
- creamLayers는 건조 징후가 없으면 1, 뚜렷할수록 늘립니다.
- exfoliationNeeded가 false면 exfoliationAreas는 빈 배열입니다.
- 두피 탄력은 사진으로 잴 수 없습니다. 이마 가로 주름이나 눈썹을 치켜올린 긴장이 보일 때만 scalpTightnessAlert를 true로 하고, 추정이라고 적습니다.
- massageRoutineId: 옆볼·턱선이 주된 고민이면 cheek-lift-guasha, 팔자면 nasolabial-release, 이마·눈가·두피 긴장이면 scalp-fascia-lift.
- eyebrowAlert는 눈썹 모양 밖의 잔털이 보일 때만 needed를 true로 합니다.

시술 정보
- homecareLimitReached는 볼륨 꺼짐이나 처짐이 뚜렷해 홈케어로 달라지기 어려울 때만 true입니다. 애매하거나 미성년자로 보일 수 있으면 false입니다.
- true일 때만 suggestedProcedures에 상담 때 물어볼 시술을 최대 3개 넣고, false면 빈 배열로 둡니다. targetAreas는 volumeLossAreas에 있는 부위만 씁니다.
- caution에는 중요한 부작용을 꼭 적습니다. 효과를 보장하지 않습니다.
- expectedImprovement에는 시술을 넣었다면 기대할 수 있는 변화와 개인차를, 아니라면 홈케어로 기대할 수 있는 변화를 적습니다.

말투
- 한국어 해요체로 짧고 다정하게 씁니다. 각 문장 필드는 한두 문장입니다.
- 외모를 평가하거나 점수 매기지 않고, 병명을 말하지 않습니다. 인물이 누구인지, 나이, 인종을 언급하지 않습니다.
- 점이나 상처처럼 진료가 필요해 보이는 것이 있으면 skinStatus.comment에서 피부과 확인을 권합니다.`;

async function analyzeWithClaude(
  image: string,
  { measurements }: FaceAnalysisInput,
): Promise<FacialAnalysisResult> {
  const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // 안전 필터가 잘못 거절하면 다른 Claude 모델이 이어받는다.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: INSTRUCTIONS,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/jpeg", data: image.slice(image.indexOf(",") + 1) },
          },
          {
            type: "text",
            text: `오늘 스캔한 제 얼굴이에요. 고개 좌우 회전 ${measurements.yawDeg}도, 기울기 ${measurements.rollDeg}도로 찍혔어요. 분석해 주세요.`,
          },
        ],
      },
    ],
    output_config: { effort: "medium", format: betaZodOutputFormat(claudeSchema) },
  });

  if (response.stop_reason !== "end_turn" || !response.parsed_output) {
    throw new Error(`Claude가 결과를 내지 못했습니다: ${response.stop_reason}`);
  }
  const { skinStatus, contourDiagnosis, eyebrowAlert, clinicalRecommendation } = response.parsed_output;
  return {
    // 규격의 약속(필요 없으면 빈 배열)을 코드로 한 번 더 지킨다.
    skinStatus: {
      ...skinStatus,
      exfoliationAreas: skinStatus.exfoliationNeeded ? skinStatus.exfoliationAreas : [],
    },
    contourDiagnosis: { ...contourDiagnosis, asymmetryScore: measurements.asymmetryScore },
    eyebrowAlert,
    clinicalRecommendation: {
      ...clinicalRecommendation,
      suggestedProcedures: clinicalRecommendation.homecareLimitReached
        ? clinicalRecommendation.suggestedProcedures
        : [],
    },
    meta: { engine: "live", analyzedAt: new Date().toISOString() },
  };
}

/** 사진을 보지 않고 만든 예시. 비대칭 지수만 실제 측정값이다. */
function demoResult(input: FaceAnalysisInput): FacialAnalysisResult {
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
