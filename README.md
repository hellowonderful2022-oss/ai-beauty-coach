# AI 윤곽 비서 (ai-beauty-coach)

얼굴을 스캔해 피부와 윤곽을 살피고 홈케어·마사지·시술 정보·메이크업을 안내하는 웹 앱(MVP)입니다.

```bash
npm install
npm run dev        # http://localhost:3000
npm run dev:https  # 같은 와이파이의 휴대폰에서 카메라 테스트
npm run check      # 타입 + 린트 + 테스트
```

## 실제 AI 분석 켜기

1. https://platform.claude.com 에서 API 키를 만들고 결제 수단을 등록합니다.
2. `.env.example`을 `.env.local`로 복사하고 키를 넣습니다.
3. `npm run dev`를 다시 실행합니다.

키가 없으면 데모 데이터가 표시됩니다. 키가 있으면 카메라·사진 스캔 때 얼굴 이미지가 Anthropic으로 전송됩니다.
비용이 드는 API이므로 로그인이나 사용량 제한 없이 인터넷에 공개 배포하지 마세요.

## 구조

- 개발 규칙과 구조: [`CLAUDE.md`](./CLAUDE.md)
- 데이터 규격: [`types/beauty.ts`](./types/beauty.ts)
- AI 교체 지점: [`lib/ai-provider.ts`](./lib/ai-provider.ts) — Claude API를 사용합니다.
- 마사지 영상: [`lib/massage-routines.ts`](./lib/massage-routines.ts)의 `videos`에 유튜브 영상을 추가합니다.
- 제품·시술·가격·제휴 링크: [`lib/care-catalog.ts`](./lib/care-catalog.ts)

얼굴 인식 모델과 표준 얼굴 메쉬는 Google MediaPipe(Apache-2.0)를 사용합니다.
