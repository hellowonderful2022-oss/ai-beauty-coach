# AI 퍼스널 외모관리·윤곽 비서 — 하네스 기준

@AGENTS.md

아래 세 원칙은 **절대 원칙**이다. 어떤 요청을 처리하든 어기지 않는다. 어겨야만 가능한 요청이면 코드를 쓰기 전에 사용자에게 먼저 알린다.

## 절대 원칙

### 1. 폴더 구조 분리

| 폴더 | 담는 것 | 담지 않는 것 |
| --- | --- | --- |
| `/types` | 데이터 타입과 공통 어휘 | 로직, JSX |
| `/lib` | 비즈니스·AI 분석·카메라·얼굴 인식 로직, 콘텐츠 데이터 | JSX, 색상·레이아웃, `/components` import |
| `/components` | 화면과 캔버스 렌더링 | 분석 판단, `fetch`, `ai-provider` import |
| `/app` | 라우팅과 API 진입점 | 위 셋에 속하는 모든 것 |

의존 방향은 `components → lib → types` 한 방향뿐이다. ESLint가 강제한다(`eslint.config.mjs`).

### 2. 데이터 인터페이스 고정

- 모든 얼굴 분석 결과는 `/types/beauty.ts`의 `FacialAnalysisResult`로만 반환하고 소비한다.
- 추구미 비교(`FaceComparison`)는 AI 결과가 아니라 기기 안에서 계산한 값이며 같은 파일에 정의한다.
- 화면용 별도 결과 타입, `any`, 규격 밖 임시 필드를 만들지 않는다.
- 규격 변경 순서: `types/beauty.ts` → `lib/analysis-schema.ts` → `lib/ai-provider.ts` → 화면. 스키마가 타입과 어긋나면 `npm run typecheck`가 실패한다.
- 부위 이름은 `VOLUME_LOSS_AREAS`, `SKIN_AREAS`에 있는 값만 쓴다. 부위를 추가하면 `lib/face-regions.ts`에 얼굴 위 위치도 추가한다.

### 3. UI 교체 및 AI 교체

- **화면을 수정할 때 `/lib/ai-provider.ts`를 건드리지 않는다.** 화면은 `useFaceScan()`(`lib/use-face-scan.ts`)이 주는 상태와 함수만으로 다시 만들 수 있다.
- **실제 AI(Gemini 등)를 연결할 때는 `/lib/ai-provider.ts` 한 파일만 수정한다.** `analyzeFace(input)`의 시그니처는 고정이다.
- `ai-provider.ts`는 서버 전용이다. API 키는 서버 환경변수로만 읽고 `NEXT_PUBLIC_`을 붙이지 않는다.

## 데이터 흐름

```
카메라/사진/샘플 → lib/use-face-scan.ts (랜드마크·비대칭 측정)
  → lib/analysis-client.ts → POST /api/analyze
  → lib/ai-provider.ts  ← AI 교체 지점
  → lib/analysis-schema.ts (규격 검증, 어긋나면 502)
  → FacialAnalysisResult → components/
```

## AI 분석

- `lib/ai-provider.ts`가 Claude API로 사진을 분석한다. `.env.local`의 `ANTHROPIC_API_KEY`가 있어야 켜진다.
- 키가 없거나 샘플 모드면 데모 결과(`meta.engine: "mock"`)를 돌려준다. 호출이 실패했을 때는 데모로 대신하지 않고 오류를 낸다.
- 비대칭 지수는 랜드마크로 잰 값을 쓴다. AI에게 추측시키지 않는다.
- 다른 AI로 바꿀 때는 `analyzeWithClaude`만 교체하고 `meta.engine`은 `"live"`로 둔다.

## 지켜야 할 안전 규칙

- `meta.engine === "mock"`인 결과에는 항상 데모 데이터 표시를 보여준다.
- 시술 관련 화면에는 "의학적 진단이 아니며 전문의 상담이 필요하다"는 안내를 유지한다. 효과를 보장하는 표현을 쓰지 않는다.
- 얼굴 이미지는 저장하거나 로그에 남기지 않는다. 외부로 보내는 곳은 `ai-provider.ts`뿐이다.
- `next.config.ts`의 `connect-src 'self'`를 풀지 않는다. MediaPipe가 Google로 보내는 사용량 통계를 막고 있다.
- 얼굴형 전후는 3D 윤곽으로만 보여준다. 사용자의 사진을 실제처럼 변형한 성형·마사지 전후 이미지는 만들지 않는다.
- 내 사진 위에는 화장만 그린다(`draw-efforts.ts`). 사진 속 얼굴 모양은 옮기지 않는다.
- 렌즈 왜곡에 따라 값이 크게 흔들리는 항목(`reliable: false`)은 채점하지 않고 "판정 보류"로 표시한다.
- 마사지 예상 변화는 `MASSAGE_MAX_WIDTH_MM`(연구에서 보고된 범위)를 넘기지 않는다.
- 추구미 사진은 서버로 보내지 않는다.
- 제품·시술·가격은 `lib/care-catalog.ts`에만 둔다. AI가 가격을 지어내게 하지 않는다. 근거 없는 시술 가격은 `null`로 둔다.
- 제휴 링크와 협찬에는 "광고"를 추천 내용 바로 앞에 표시한다. 광고 여부가 점수나 추천 순서를 바꾸지 않는다.
- 병원에서 환자 연결 건당 또는 매출 비율 수수료를 받는 기능을 만들지 않는다(의료법 제27조 제3항).
- 앱에 기본으로 넣는 콘텐츠에는 실존 연예인의 이름이나 사진을 쓰지 않는다. 초상권·퍼블리시티권 문제가 있다.

## 명령어

- `npm run dev` — 개발 서버 / `npm run dev:https` — 휴대폰에서 카메라 테스트(카메라는 HTTPS 필요)
- `npm run check` — 타입·린트·테스트. 작업을 마치기 전에 반드시 통과시킨다.
