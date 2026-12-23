import { describe, expect, it, vi } from "vitest";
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
