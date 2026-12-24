import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyze/route";
import * as provider from "@/lib/ai-provider";
import { analysisResultSchema } from "@/lib/analysis-schema";
import { measureFace } from "@/lib/face-geometry";
import { CANONICAL_VERTICES, MIRROR_INDEX } from "@/lib/face-mesh";
import { skinRegions, volumeRegions } from "@/lib/face-regions";
import { applyMassage, compareFaces, frontalize, mirrorVisibleSide, MASSAGE_MAX_WIDTH_MM } from "@/lib/face-comparison";
import { hollowDepths } from "@/lib/face-line";
import { diagnoseStyle } from "@/lib/style-fit";
import { straightenSelfie } from "@/lib/face-geometry";
import { applyEfforts, planEfforts } from "@/lib/face-efforts";
import { METRIC_CARE, PROCEDURES } from "@/lib/care-catalog";
import { findPores, summarizePores } from "@/lib/pore-analysis";
import { sampleFrame } from "@/lib/sample-face";
import { SKIN_AREAS, SKIN_METRICS, VOLUME_LOSS_AREAS, type FaceAnalysisInput, type Point3 } from "@/types/beauty";

const input: FaceAnalysisInput = {
  mode: "sample",
  image: null,
  measurements: { asymmetryScore: 23, yawDeg: 0, rollDeg: 0, pores: null },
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
    const { meta, poreMeasurement, ...rest } = await provider.analyzeFace(input);
    const { asymmetryScore, ...contourDiagnosis } = rest.contourDiagnosis;
    void meta;
    void poreMeasurement;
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

describe("모공 측정", () => {
  const scale = 12;
  const size = 180;
  /** 지름이 정해진 어두운 타원을 격자로 찍은 가짜 피부 */
  const skin = (widthMm: number, heightMm: number) => {
    const data = new Float32Array(size * size).fill(170);
    for (let i = 0; i < data.length; i++) {
      const dx = ((i % size) % 24) - 12;
      const dy = (Math.floor(i / size) % 24) - 12;
      const d = Math.hypot(dx / ((widthMm * scale) / 2), dy / ((heightMm * scale) / 2));
      if (d <= 1) data[i] = 130;
    }
    return summarizePores(findPores({ data, size }, scale), [], 0, 2.25, true);
  };

  it("세로, 가로, 원형을 구분하고 크기를 맞힌다", () => {
    expect(skin(0.3, 0.6)?.orientation).toBe("세로형");
    expect(skin(0.6, 0.3)?.orientation).toBe("가로형");
    const round = skin(0.5, 0.5)!;
    expect(round.orientation).toBe("원형");
    expect(round.averageMm).toBeGreaterThan(0.4);
    expect(round.averageMm).toBeLessThan(0.6);
  });

  it("모공이 거의 없으면 숫자를 지어내지 않는다", () => {
    expect(summarizePores([], [], 0, 1, true)).toBeNull();
  });

  it("해상도가 부족하면 방향을 추측하지 않고, 피부결과 같은 방향이면 모공 방향으로 보지 않는다", () => {
    const wide = Array.from({ length: 20 }, () => ({ diameter: 0.3, ratio: 1.7, angle: 0 }));
    expect(summarizePores(wide, [], 0, 1, false)?.orientation).toBeNull();
    expect(summarizePores(wide, [], 0, 1, true)?.orientation).toBe("가로형");
    expect(summarizePores(wide, wide, 0, 1, true)?.orientation).toBe("원형");
  });
});

describe("추구미 비교", () => {
  const face = sampleFrame(0, 0).landmarks!;

  it("같은 얼굴이면 크기와 각도가 달라도 거의 100%다", () => {
    const [c, s] = [Math.cos(0.2), Math.sin(0.2)];
    const moved = face.map(({ x, y, z }) => ({ x: (x * c + z * s) * 1.7, y: y * 1.7, z: (-x * s + z * c) * 1.7 }));
    expect(compareFaces(face, face).similarity).toBe(100);
    expect(compareFaces(face, moved).similarity).toBeGreaterThanOrEqual(98);
  });

  it("옆으로 돌아간 얼굴에서 가려진 쪽이 틀려도 대칭인 정면을 되살린다", () => {
    for (const yaw of [-0.4, 0.4]) {
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      const turned = CANONICAL_VERTICES.map(({ x, y, z }) => ({ x: x * c - z * s, y, z: x * s + z * c }));
      const span = (i: number) => Math.abs(turned[i].x - turned[168].x);
      const hidden = span(234) > span(454) ? 1 : -1;
      const noisy = turned.map((p, i) => (CANONICAL_VERTICES[i].x * hidden > 3 ? { ...p, y: p.y + 0.3 } : p));
      const front = mirrorVisibleSide(noisy);
      front.forEach((p, i) => expect(p.x).toBeCloseTo(-front[MIRROR_INDEX[i]].x, 5));
      expect(compareFaces(CANONICAL_VERTICES, turned).similarity).toBeGreaterThanOrEqual(98);
      expect(compareFaces(CANONICAL_VERTICES, noisy).similarity).toBeGreaterThanOrEqual(90);
    }
  });

  it("깊이가 얕게 추정된 옆모습에서도 눈 사이와 콧볼 폭을 지킨다", () => {
    const [c, s] = [Math.cos(0.4), Math.sin(0.4)];
    const flat = CANONICAL_VERTICES.map(({ x, y, z }) => ({ x: x * c - z * s, y, z: (x * s + z * c) * 0.8 }));
    const { features } = compareFaces(CANONICAL_VERTICES, flat);
    for (const id of ["eye-gap", "nose-width"]) {
      expect(features.find((f) => f.id === id)!.similarity).toBeGreaterThanOrEqual(85);
    }
  });

  it("마사지 예상은 연구 범위를 넘지 않고 눈·코·입을 바꾸지 않는다", () => {
    const before = frontalize(face);
    const after = applyMassage(before);
    const width = (f: Point3[], a: number, b: number) => f[b].x - f[a].x;
    const change = width(before, 172, 397) - width(after, 172, 397);
    expect(change).toBeGreaterThan(0.5);
    expect(change).toBeLessThanOrEqual(MASSAGE_MAX_WIDTH_MM);
    for (const i of [1, 4, 33, 133, 13, 152]) expect(after[i].x).toBeCloseTo(before[i].x, 1);
  });
});

describe("관리 목록", () => {
  it("모든 항목에 제품과 시술이 있고, 시술 ID가 실제로 존재한다", () => {
    for (const metric of SKIN_METRICS) {
      expect(METRIC_CARE[metric].products.length).toBeGreaterThan(0);
      for (const id of METRIC_CARE[metric].procedureIds) expect(PROCEDURES[id]).toBeDefined();
    }
    for (const { procedureIds } of compareFaces(CANONICAL_VERTICES, CANONICAL_VERTICES).features) {
      for (const id of procedureIds) expect(PROCEDURES[id]).toBeDefined();
    }
  });
});

describe("노력으로 가까워지기", () => {
  const face = sampleFrame(0, 0).landmarks!;

  it("이미 같은 얼굴이면 할 일을 지어내지 않는다", () => {
    expect(planEfforts(compareFaces(face, face)).every((effort) => effort.gain === 0)).toBe(true);
  });

  it("눈썹꼬리가 다르면 눈썹 정리로 가까워지고, 모두 더해도 100%를 넘지 않는다", () => {
    const lift = (face[454].x - face[234].x) * 0.02;
    const target = face.map((p, i) => ([70, 300].includes(i) ? { ...p, y: p.y - lift } : p));
    const comparison = compareFaces(face, target);
    const efforts = planEfforts(comparison);
    const brow = efforts.find((effort) => effort.id === "brow")!;
    expect(brow.gain).toBeGreaterThan(0);
    expect(brow.values[0]).toBeGreaterThan(0);
    const { similarity } = applyEfforts(comparison, efforts);
    expect(similarity).toBeGreaterThanOrEqual(comparison.similarity);
    expect(similarity).toBeLessThanOrEqual(100);
  });
});

describe("엄격한 진단", () => {
  it("땅콩처럼 들어간 옆선만 꺼짐으로 잡는다", () => {
    const line = (dent: number) =>
      Array.from({ length: 101 }, (_, y) => ({ y, out: 50 - ((y - 50) / 12) ** 2 - dent * Math.exp(-(((y - 35) / 8) ** 2)) }));
    expect(Math.max(...hollowDepths(line(0)))).toBeLessThan(0.01);
    expect(Math.max(...hollowDepths(line(6)))).toBeGreaterThan(3);
  });

  it("가까이서 찍은 셀카는 얼굴 폭이 평균을 넘지 않게 펴고, 멀리서 찍은 사진은 건드리지 않는다", () => {
    // 표준 얼굴을 렌즈 앞 d(mm)에 두고 찍은 사진
    const shoot = (d: number) => {
      const mm = 140 / (CANONICAL_VERTICES[454].x - CANONICAL_VERTICES[234].x);
      const eyeZ = CANONICAL_VERTICES[33].z;
      const focal = 0.6 * Math.hypot(1500, 2000);
      const at = (x: number, y: number, z: number) => ({
        x: 750 + (x * mm * focal) / (d + (z - eyeZ) * mm),
        y: 1000 + (y * mm * focal) / (d + (z - eyeZ) * mm),
        z: ((z - eyeZ) * mm * focal) / d,
      });
      const points = CANONICAL_VERTICES.map((p) => at(p.x, p.y, p.z));
      const iris = (cx: number) => [0, 5.85, 0, -5.85, 0].map((dx) => at(cx + dx / mm, CANONICAL_VERTICES[33].y, eyeZ));
      return [...points, ...iris(-3), ...iris(3)];
    };
    const near = straightenSelfie(shoot(150), 1500, 2000);
    expect(near.corrected).toBe(true);
    expect(near.measuredWidthMm).toBeLessThan(125);
    expect(straightenSelfie(shoot(1500), 1500, 2000).corrected).toBe(false);
    const truth = compareFaces(CANONICAL_VERTICES, CANONICAL_VERTICES).features.find((f) => f.id === "nose-width")!.mine;
    const [raw, fixed] = [compareFaces(shoot(150), CANONICAL_VERTICES), compareFaces(shoot(150), CANONICAL_VERTICES, { width: 1500, height: 2000 })].map(
      (c) => Math.abs(c.features.find((f) => f.id === "nose-width")!.mine - truth),
    );
    expect(fixed).toBeLessThan(raw / 2);
  });

  it("차이의 방향과 반대인 시술은 권하지 않는다", () => {
    const lips = (dy: number) =>
      CANONICAL_VERTICES.map((p, i) => (i === 17 ? { ...p, y: p.y + dy } : p));
    const ids = (a: Point3[], b: Point3[]) => compareFaces(a, b).features.find((f) => f.id === "lip-fullness")!.procedureIds;
    expect(ids(lips(1), lips(0))).toEqual([]);
    expect(ids(lips(0), lips(1))).toEqual(["lip-filler"]);
  });

  it("무드는 점수가 높은 순이고 범위를 지킨다", () => {
    const { moods } = diagnoseStyle(compareFaces(CANONICAL_VERTICES, CANONICAL_VERTICES));
    expect(moods).toHaveLength(5);
    moods.forEach((mood, i) => {
      expect(mood.score).toBeGreaterThanOrEqual(0);
      expect(mood.score).toBeLessThanOrEqual(i ? moods[i - 1].score : 100);
    });
  });
});
