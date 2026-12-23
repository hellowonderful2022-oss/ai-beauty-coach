import { CANONICAL_VERTICES } from "./face-mesh";
import type { FaceFrame, Point3 } from "@/types/beauty";

const WIDTH = 1000;
const HEIGHT = 1250;
const SCALE = 46;
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** 표준 얼굴은 완전 대칭이라, 측정이 실제로 동작하도록 턱과 입꼬리를 살짝 틀어 둔다. */
const SAMPLE_VERTICES: Point3[] = CANONICAL_VERTICES.map(({ x, y, z }) => {
  const lower = smooth((y + 1) / 9);
  const right = smooth(x / 4);
  return { x: x + 0.42 * lower * lower, y: y - 0.34 * lower * right, z };
});

/** 카메라 없이 쓰는 3D 샘플 얼굴. sway 0~1은 고개를 돌리는 정도. */
export function sampleFrame(now: number, sway: number): FaceFrame {
  const yaw = Math.sin(now / 1900) * 0.42 * sway;
  const pitch = Math.sin(now / 2700) * 0.07 * sway;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const landmarks = SAMPLE_VERTICES.map(({ x, y, z }) => {
    const rx = x * cy + z * sy;
    const rz = -x * sy + z * cy;
    return {
      x: WIDTH / 2 + rx * SCALE,
      y: HEIGHT / 2 + (y * cp - rz * sp) * SCALE,
      z: (y * sp + rz * cp) * SCALE,
    };
  });
  return { image: null, width: WIDTH, height: HEIGHT, landmarks };
}
