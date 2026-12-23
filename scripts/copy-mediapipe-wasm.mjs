// 얼굴 인식 런타임을 CDN 없이 자체 호스팅하기 위해 설치 시 public/으로 복사합니다.
import { cpSync, mkdirSync } from "node:fs";

const from = new URL("../node_modules/@mediapipe/tasks-vision/wasm/", import.meta.url);
const to = new URL("../public/mediapipe/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const ext of ["js", "wasm"]) {
  const file = `vision_wasm_internal.${ext}`;
  cpSync(new URL(file, from), new URL(file, to));
}
