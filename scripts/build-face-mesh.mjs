// MediaPipe canonical face model(OBJ) → lib/face-mesh-data.json 변환기.
// 결과 JSON이 저장소에 포함되어 있으므로 평소에는 실행할 필요가 없습니다.
//   node scripts/build-face-mesh.mjs <canonical_face_model.obj>
// 원본: github.com/google-ai-edge/mediapipe → modules/face_geometry/data (Apache-2.0)
import { readFileSync, writeFileSync } from "node:fs";
import { FaceLandmarker } from "@mediapipe/tasks-vision";

const lines = readFileSync(process.argv[2], "utf8").split("\n");
const round = (n) => Math.round(n * 1e4) / 1e4;
// OBJ(y 위, z 앞)를 MediaPipe 랜드마크 좌표계(y 아래, z 뒤)로 변환
const vertices = lines
  .filter((l) => l.startsWith("v "))
  .map((l) => l.trim().split(/\s+/).slice(1).map(Number))
  .map(([x, y, z]) => [round(x), round(-y) + 0, round(-z) + 0]);
const triangles = lines
  .filter((l) => l.startsWith("f "))
  .map((l) => l.trim().split(/\s+/).slice(1).map((v) => parseInt(v, 10) - 1));

const edgeKeys = new Set();
for (const { start, end } of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
  edgeKeys.add(`${Math.min(start, end)},${Math.max(start, end)}`);
}
const edges = [...edgeKeys].map((k) => k.split(",").map(Number));

const pairs = (list) => list.map(({ start, end }) => [start, end]);
const F = FaceLandmarker;
const contours = {
  oval: pairs(F.FACE_LANDMARKS_FACE_OVAL),
  lips: pairs(F.FACE_LANDMARKS_LIPS),
  eyes: pairs([...F.FACE_LANDMARKS_LEFT_EYE, ...F.FACE_LANDMARKS_RIGHT_EYE]),
  brows: pairs([...F.FACE_LANDMARKS_LEFT_EYEBROW, ...F.FACE_LANDMARKS_RIGHT_EYEBROW]),
};

const mirror = vertices.map(([x, y, z]) => {
  let best = -1;
  let bestD = Infinity;
  vertices.forEach(([a, b, c], j) => {
    const d = (a + x) ** 2 + (b - y) ** 2 + (c - z) ** 2;
    if (d < bestD) [best, bestD] = [j, d];
  });
  return best;
});
if (mirror.some((m, i) => mirror[m] !== i)) throw new Error("좌우 대응이 1:1이 아닙니다");

writeFileSync(
  new URL("../lib/face-mesh-data.json", import.meta.url),
  JSON.stringify({ vertices, triangles, edges, contours, mirror }),
);
console.log({ v: vertices.length, t: triangles.length, e: edges.length });
