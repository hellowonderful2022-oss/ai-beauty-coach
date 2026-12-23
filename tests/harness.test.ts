import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyze/route";
import * as provider from "@/lib/ai-provider";
import { analysisResultSchema } from "@/lib/analysis-schema";
import { measureFace } from "@/lib/face-geometry";
import { CANONICAL_VERTICES } from "@/lib/face-mesh";
import { skinRegions, volumeRegions } from "@/lib/face-regions";
import { sampleFrame } from "@/lib/sample-face";
import { SKIN_AREAS, VOLUME_LOSS_AREAS, type FaceAnalysisInput, type Point3 } from "@/types/beauty";

const input: FaceAnalysisInput = {
  mode: "sample",
  image: null,
  measurements: { asymmetryScore: 23, yawDeg: 0, rollDeg: 0 },
};
const post = (body: unknown) =>
  POST(new Request("http://localhost/api/analyze", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", ""));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Claude 분석", () => {
  const photo: FaceAnalysisInput = { ...input, mode: "photo", image: "data:image/jpeg;base64,QUJD" };
  const claudeSays = async (stop_reason: string, change: (output: Record<string, unknown>) => void = () => {}) => {
    const { meta, ...rest } = await provider.analyzeFace(input);
    const { asymmetryScore, ...contourDiagnosis } = rest.contourDiagnosis;
    void meta;
    void asymmetryScore;
    const output = { ...rest, contourDiagnosis };
    change(output);
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json({
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "test",
        content: [{ type: "text", text: JSON.stringify(output) }],
        stop_reason,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    return fetch;
  };

  it("사진을 보내고, 측정한 비대칭 지수를 합쳐 규격대로 돌려준다", async () => {
    const fetch = await claudeSays("end_turn");
    const response = await post(photo);
    expect(response.status).toBe(200);
    const result = analysisResultSchema.parse(await response.json());
    expect(result.meta.engine).toBe("live");
    expect(result.contourDiagnosis.asymmetryScore).toBe(23);

    const body = JSON.parse(String(fetch.mock.calls[0][1].body));
    expect(body.messages[0].content[0].source).toEqual({ type: "base64", media_type: "image/jpeg", data: "QUJD" });
    expect(JSON.stringify(body.output_config.format)).not.toContain("asymmetryScore");
  });

  it("거절되면 데모로 대신하지 않고 오류를 낸다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await claudeSays("refusal");
    expect((await post(photo)).status).toBe(502);
  });

  it("홈케어로 충분하면 시술을 보여주지 않는다", async () => {
    await claudeSays("end_turn", (output) => {
      (output.clinicalRecommendation as { homecareLimitReached: boolean }).homecareLimitReached = false;
    });
    const result = await provider.analyzeFace(photo);
    expect(result.clinicalRecommendation.suggestedProcedures).toEqual([]);
  });

  it("샘플 모드는 Claude를 부르지 않는다", async () => {
    const fetch = await claudeSays("end_turn");
    expect((await provider.analyzeFace(input)).meta.engine).toBe("mock");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("AI 교체 지점", () => {
  it("현재 AI의 결과가 표준 규격을 지킨다", async () => {
    const result = analysisResultSchema.parse(await provider.analyzeFace(input));
    expect(result.contourDiagnosis.asymmetryScore).toBe(23);
  });

  it("규격에 맞는 결과를 돌려준다", async () => {
    const response = await post(input);
    expect(response.status).toBe(200);
    analysisResultSchema.parse(await response.json());
  });

  it("잘못된 요청은 400으로 막는다", async () => {
    expect((await post({ mode: "sample" })).status).toBe(400);
    expect((await post({ ...input, image: "https://example.com/a.jpg" })).status).toBe(400);
  });

  it("AI가 규격을 어기면 화면까지 보내지 않고 502로 막는다", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const good = await provider.analyzeFace(input);
    const bad = { ...good, skinStatus: { ...good.skinStatus, creamLayers: 99 } };
    const spy = vi.spyOn(provider, "analyzeFace").mockResolvedValue(bad);
    expect((await post(input)).status).toBe(502);
    spy.mockRestore();
    log.mockRestore();
  });
});

describe("비대칭 측정", () => {
  const rotate = (points: Point3[], yaw: number, roll: number) =>
    points.map(({ x, y, z }) => {
      const rx = x * Math.cos(yaw) + z * Math.sin(yaw);
      const rz = -x * Math.sin(yaw) + z * Math.cos(yaw);
      return { x: rx * Math.cos(roll) - y * Math.sin(roll), y: rx * Math.sin(roll) + y * Math.cos(roll), z: rz };
    });

  it("완전 대칭인 얼굴은 0점이다", () => {
    expect(measureFace(CANONICAL_VERTICES).asymmetryScore).toBe(0);
  });

  it("고개를 돌리거나 기울여도 점수가 거의 변하지 않는다", () => {
    const face = sampleFrame(0, 0).landmarks!;
    const front = measureFace(face);
    const turned = measureFace(rotate(face, 0.2, 0.12));
    expect(front.asymmetryScore).toBeGreaterThan(5);
    expect(Math.abs(turned.asymmetryScore - front.asymmetryScore)).toBeLessThanOrEqual(2);
    expect(Math.abs(turned.rollDeg - front.rollDeg)).toBeGreaterThanOrEqual(5);
  });
});

describe("부위 위치", () => {
  it("규격의 모든 부위에 얼굴 위 위치가 있다", () => {
    const face = sampleFrame(0, 0).landmarks!;
    for (const area of VOLUME_LOSS_AREAS) {
      const [left, right] = volumeRegions(face, area);
      expect(left.center.x).toBeLessThan(right.center.x);
    }
    for (const area of SKIN_AREAS) expect(skinRegions(face, area).length).toBeGreaterThan(0);
  });
});
