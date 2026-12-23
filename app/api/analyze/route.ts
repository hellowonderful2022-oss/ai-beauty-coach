import { analyzeFace } from "@/lib/ai-provider";
import { analysisInputSchema, analysisResultSchema } from "@/lib/analysis-schema";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const input = analysisInputSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const result = analysisResultSchema.parse(await analyzeFace(input.data));
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    // 얼굴 이미지가 로그에 남지 않도록 입력값은 기록하지 않는다.
    console.error("[analyze]", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "analysis_failed" }, { status: 502 });
  }
}
