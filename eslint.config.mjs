import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// CLAUDE.md의 절대 원칙(components → lib → types)을 코드로 강제한다.
const forbid = (files, patterns, extra = {}) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }], ...extra },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  forbid(
    ["components/**/*.{ts,tsx}"],
    [
      { group: ["**/ai-provider"], message: "화면은 AI를 직접 부르지 않습니다. useFaceScan()을 쓰세요." },
      { group: ["@mediapipe/*"], message: "얼굴 인식은 lib/face-landmarker.ts에서만 다룹니다." },
      { group: ["@/app/*"], message: "components는 app을 참조하지 않습니다." },
    ],
    {
      "no-restricted-globals": ["error", { name: "fetch", message: "서버 요청은 lib에서만 합니다." }],
    },
  ),
  forbid(
    ["lib/**/*.{ts,tsx}"],
    [{ group: ["@/components/*", "**/components/*", "@/app/*"], message: "lib은 화면을 참조하지 않습니다." }],
  ),
  forbid(
    ["types/**/*.ts"],
    [{ group: ["@/*", "react"], message: "types는 아무것도 참조하지 않습니다." }],
  ),
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/mediapipe/**"]),
]);

export default eslintConfig;
