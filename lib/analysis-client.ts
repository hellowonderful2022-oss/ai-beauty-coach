import { analysisResultSchema } from "@/lib/analysis-schema";
import type { FaceAnalysisInput, FacialAnalysisResult } from "@/types/beauty";

export async function requestAnalysis(
  input: FaceAnalysisInput,
  signal?: AbortSignal,
): Promise<FacialAnalysisResult> {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok) throw new Error(`분석 요청 실패 (${response.status})`);
  return analysisResultSchema.parse(await response.json());
}
