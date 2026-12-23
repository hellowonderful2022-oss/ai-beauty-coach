import { z } from "zod";
import {
  MASSAGE_ROUTINE_IDS,
  SCAN_MODES,
  SKIN_AREAS,
  SKIN_METRICS,
  VOLUME_LOSS_AREAS,
  type FaceAnalysisInput,
  type FacialAnalysisResult,
} from "@/types/beauty";

const score = z.number().min(0).max(100);
const skinAreas = z.array(z.enum(SKIN_AREAS));
const volumeAreas = z.array(z.enum(VOLUME_LOSS_AREAS));
const text = z.string().min(1);

const pores = z.object({
  averageMm: z.number().min(0),
  orientation: z.enum(["세로형", "가로형", "원형"]).nullable(),
  elongation: z.number().min(1),
  perCm2: z.number().min(0),
});

const resultShape = z.object({
  skinStatus: z.object({
    dryAreas: skinAreas,
    creamLayers: z.number().int().min(1).max(5),
    exfoliationNeeded: z.boolean(),
    exfoliationAreas: skinAreas,
    comment: text,
  }),
  skinScores: z
    .array(z.object({ metric: z.enum(SKIN_METRICS), score, areas: skinAreas, finding: text }))
    .refine(
      (scores) =>
        scores.length === SKIN_METRICS.length &&
        SKIN_METRICS.every((metric) => scores.some((item) => item.metric === metric)),
      "모든 피부 항목이 하나씩 있어야 합니다",
    ),
  poreMeasurement: pores.nullable(),
  contourDiagnosis: z.object({
    volumeLossAreas: volumeAreas,
    asymmetryScore: score,
    scalpTightnessAlert: z.boolean(),
    massageRoutineId: z.enum(MASSAGE_ROUTINE_IDS),
    comment: text,
  }),
  eyebrowAlert: z.object({ needed: z.boolean(), comment: text }),
  clinicalRecommendation: z.object({
    homecareLimitReached: z.boolean(),
    suggestedProcedures: z.array(
      z.object({
        name: text,
        category: z.enum(["필러", "리프팅", "스킨부스터", "보톡스", "수술"]),
        targetAreas: volumeAreas,
        reason: text,
        downtime: text,
        caution: text,
      }),
    ),
    expectedImprovement: text,
  }),
  meta: z.object({ engine: z.enum(["mock", "live"]), analyzedAt: z.iso.datetime() }),
});

export const analysisResultSchema = resultShape satisfies z.ZodType<FacialAnalysisResult>;

/** 스캐너는 긴 변 1280px JPEG를 보내므로 넉넉한 상한이다. */
const MAX_IMAGE_CHARS = 3_000_000;

export const analysisInputSchema = z.object({
  mode: z.enum(SCAN_MODES),
  image: z.string().startsWith("data:image/jpeg;base64,").max(MAX_IMAGE_CHARS).nullable(),
  measurements: z.object({
    asymmetryScore: score,
    yawDeg: z.number(),
    rollDeg: z.number(),
    pores: pores.nullable(),
  }),
}) satisfies z.ZodType<FaceAnalysisInput>;

/** satisfies는 스키마에만 있는 필드를 잡지 못하므로 반대 방향도 검사한다. */
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const SCHEMA_MATCHES_TYPES: [
  Exact<Required<z.infer<typeof analysisResultSchema>>, FacialAnalysisResult>,
  Exact<Required<z.infer<typeof analysisInputSchema>>, FaceAnalysisInput>,
] = [true, true];
