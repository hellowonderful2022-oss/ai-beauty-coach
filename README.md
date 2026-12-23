# AI 윤곽 비서 (ai-beauty-coach)

얼굴을 스캔해 피부와 윤곽을 살피고 홈케어·마사지·시술 정보·메이크업을 안내하는 웹 앱(MVP)입니다.

```bash
npm install
npm run dev        # http://localhost:3000
npm run dev:https  # 같은 와이파이의 휴대폰에서 카메라 테스트
npm run check      # 타입 + 린트 + 테스트
```

- 개발 규칙과 구조: [`CLAUDE.md`](./CLAUDE.md)
- 데이터 규격: [`types/beauty.ts`](./types/beauty.ts)
- AI 교체 지점: [`lib/ai-provider.ts`](./lib/ai-provider.ts) — 지금은 데모 데이터를 돌려줍니다.
- 마사지 영상: [`lib/massage-routines.ts`](./lib/massage-routines.ts)의 `youtubeId`에 영상 ID를 넣으면 앱 안에서 재생됩니다.

얼굴 인식 모델과 표준 얼굴 메쉬는 Google MediaPipe(Apache-2.0)를 사용합니다.
