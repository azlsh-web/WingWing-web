# WORKPLAN — 에이전트·세션 분업 계획

- 소유: **Claude Lead** (수석 아키텍트 · 프로젝트 리더). 다른 세션은 고치지 않는다.
- 기준 문서: [`PROJECT_SPEC.md`](../PROJECT_SPEC.md), [`src/types/schema.ts`](../src/types/schema.ts), [`ARCHITECTURE_REVIEW.md`](ARCHITECTURE_REVIEW.md)
- 실행 방법: [`ORCA_SETUP.md`](ORCA_SETUP.md)

---

## 1. 분업 원칙

1. **계약 먼저, 구현은 병렬.** 세션끼리 의존하지 않도록 Lead가 Phase 0에서 **타입·인터페이스·함수 시그니처·mock 데이터·폴더**를 먼저 고정한다. 이후 세션은 계약만 보고 일하고, 다른 세션의 결과를 기다리지 않는다.
2. **한 경로는 한 주인.** 웨이브마다 모든 파일 경로에 주인이 한 명이다(§4). 주인이 아닌 파일은 읽기만 한다.
3. **공용 문서는 Lead만 쓴다.** `PROJECT_SPEC.md`, `schema.ts`, `HANDOFF_LOG.md`, `WORKPLAN.md`, `package.json`, `src/app/**`. 다른 세션은 자기 `handoff/<세션ID>.md`에 `제안:`으로 적는다. 동시 수정 충돌이 원천적으로 없다.
4. **세션 = Orca 워크트리 1개 = 브랜치 1개 = 브리프 1개.** 세션은 자기 브랜치에만 커밋하고 병합하지 않는다. 병합과 통합은 Lead가 한다.
5. **세션 하나는 반나절 안에 끝나는 크기.** 넘치면 세션을 쪼갠다.
6. **끝의 정의:** 완료 기준을 통과 + `handoff/<세션ID>.md` 작성 + Orca 워크트리 상태 `in-review`.

## 2. 전체 흐름

```
Phase 0  Lead ── L0-a 계약 확정(완료) ─ L0-b 저장소·Orca ─ L0-c 앱 뼈대·인터페이스
                                                                │ 사용자 승인
                ┌───────────────┬───────────────┬───────────────┤
Wave 1 (M1+M2)  Gemini          ChatGPT(Codex)  Claude Dev       │  ← 9개 모두 서로 독립
                G1 뼈대 프롬프트  C1 디자인·홈     D1 코어 로직      │
                G2 문제 프롬프트  C2 AI 왕복       D2 Supabase       │
                                C3 학습 뷰       D3 PDF 그림       │
                                C4 문제 풀이                       │
                └───────────────┴───────────────┴───────────────┘
                                │
Integration     Lead ── L1 병합·연결·E2E ── 사용자 실사용 테스트
                                │
Wave 2 (M3~M5)  G3 수업 업그레이드 프롬프트 / C5 캘린더 / C6 편집·형광펜·포스트잇·버전
                C7 통계 / C8 TTS·Stepped 뷰 / D4 공개·Fork   (브리프는 Wave 1 회고 후 작성)
```

**Wave 1 안에서는 실행 순서가 없다.** 동시에 몇 개를 돌릴지는 사용자의 리뷰 여력으로 정한다. 권장: 4~5개씩 두 번.
- 1차: C1, C2, D1, G1, D2
- 2차: C3, C4, D3, G2

## 3. Phase 0 — Lead가 먼저 고정하는 것

| ID | 할 일 | 산출물 | 상태 |
|---|---|---|---|
| L0-a | 설계 검토와 결정 확정 | `ARCHITECTURE_REVIEW.md`, `schema.ts` v1, 이 문서 | 완료 |
| L0-b | 저장소·Orca 세팅 | `git init`, 첫 커밋, `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`, Orca 등록(repoId `5f2ea005-5831-4f41-bb07-5c4ba15f192b`) | 완료. GitHub 원격은 사용자가 생성 |
| L0-c | 앱 뼈대와 계약 코드 | 아래 목록 | 완료 (2026-11-09). 테스트 14개·빌드·lint 통과, mock으로 학습·풀이·배지 동작 확인 |

**L0-c의 "임시 구현"은 실제로 동작한다.** 세션이 시작하기 전에도 앱은 샘플 과목으로 뼈대 만들기(붙여넣기)·읽기·문제 풀이·배지 갱신이 된다. 각 세션은 자기 폴더의 임시 구현을 **완성본으로 교체**하는 것이 일이다. props 계약은 `src/app/contracts.ts`.

**L0-c 산출물 (세션들이 기대는 계약)**

| 경로 | 내용 |
|---|---|
| `package.json` | Vite · React 19 · TS strict · vitest · eslint. 미리 설치: `zod`, `react-markdown`, `remark-gfm`, `pdfjs-dist`, `@supabase/supabase-js`, `@tanstack/react-query`, `nanoid`, `fractional-indexing`. **세션은 의존성을 추가하지 않는다** (필요하면 `제안:`) |
| `src/app/` | 라우팅, 3열 레이아웃 셸(1열·2열·3열 슬롯), 상단 탭, 각 feature의 빈 페이지 연결 |
| `src/data/port.ts` | `DataPort` 인터페이스 — UI가 데이터에 접근하는 유일한 길. 과목·트리·블록·리비전·문제·시도·자산·요청·적용 기록의 읽기/쓰기 |
| `src/data/mock/` | `DataPort`의 메모리 + localStorage 구현, 시드 데이터(생명과학 2장, unit 10개, 문제 15개, 2주치 시도) |
| `src/data/DataProvider.tsx` | `useData()` 훅. 환경 변수로 mock/supabase 선택 |
| `src/core/*.ts` | 코어 함수의 **시그니처 + 단순한 임시 구현**: `buildTree`, `buildPrompt`, `parsePayload`, `planApply`, `computeMastery`, `contentHash`. UI는 이것을 그대로 호출하고, D1이 속을 채운다 |
| `src/ui/` | 최소 공용 부품(`Button`, `Modal`, `Toast`, `Badge`)과 `tokens.css`의 **변수 이름**. 값과 모양은 C1이 다듬는다 |
| `fixtures/payloads/` | 액션별 손으로 만든 정상·오류 예시 각 2개. G 세션이 진짜 결과로 늘린다 |
| `prompts/README.md` | 프롬프트 템플릿의 자리표시자 계약 (§6) |
| `handoff/` | 세션별 인수인계 파일 자리 |

## 4. 경로 주인 (Wave 1)

| 경로 | 주인 | 비고 |
|---|---|---|
| `PROJECT_SPEC.md`, `HANDOFF_LOG.md`, `docs/**`, `AGENTS.md` 등 | Lead | |
| `src/types/schema.ts` | Lead | |
| `package.json`, lockfile, 설정 파일 | Lead | |
| `src/app/**` | Lead | 라우팅·레이아웃 셸 |
| `src/data/port.ts`, `src/data/DataProvider.tsx` | Lead | 인터페이스 |
| `src/data/mock/**` | Lead | 시드 보강이 필요하면 `제안:` |
| `src/ui/**` | **C1** | 공용 부품의 모양과 토큰 값 |
| `src/features/home/**` | **C1** | |
| `src/features/ai-roundtrip/**` | **C2** | |
| `src/features/learn/**` | **C3** | 1열 트리 포함 |
| `src/features/quiz/**` | **C4** | |
| `src/core/**` | **D1** | 시그니처는 바꾸지 않는다(바꿔야 하면 `제안:`) |
| `supabase/**`, `src/data/supabase/**` | **D2** | |
| `src/features/pdf/**` | **D3** | |
| `prompts/upsert-skeleton.md`, `prompts/_shared/**`, `fixtures/payloads/upsert-skeleton/**` | **G1** | |
| `prompts/append-quizzes.md`, `fixtures/payloads/append-quizzes/**` | **G2** | |
| `handoff/<세션ID>.md` | 각 세션 | 자기 파일만 |

feature끼리 필요한 것은 **서로 import하지 않는다.** 단 하나의 예외: 모든 feature는 `src/features/ai-roundtrip`의 `AIRoundTrip`(계약 컴포넌트)을 가져다 쓸 수 있다. 공용이 될 만한 것은 자기 폴더에 두고 `제안:`으로 올리면 Lead가 통합 때 `src/ui`나 `src/core`로 옮긴다.

## 5. 세션 브리프 — Wave 1

모든 세션 공통: 시작할 때 `AGENTS.md`를 읽는다. 끝나면 `handoff/<ID>.md`에 ① 한 일 ② 완료 기준 통과 여부와 확인 방법 ③ 남은 일 ④ `제안:`을 적는다.

### [G1] 콘텐츠 스타일 + 뼈대 생성 프롬프트 — Gemini
- **목표:** 사용자가 강의노트/교재 PDF를 자기 AI에 첨부하고 이 프롬프트를 붙이면, `UpsertSkeletonPayload` JSON이 나오게 한다.
- **소유:** `prompts/_shared/style.md`, `prompts/upsert-skeleton.md`, `fixtures/payloads/upsert-skeleton/**`
- **읽을 것:** `PROJECT_SPEC.md` §1~§3, `schema.ts` §2·§3·§8, `prompts/README.md`
- **해야 할 것**
  - `style.md`: 구어체 브릿지 규칙(앞뒤 단원과 이어지는 한 호흡, TTS로 읽기 좋게 — LaTeX·표·코드블록 금지, 보충 요소는 개념 성격에 맞게 AI가 선택), 요약체 개념 Box 규칙(그림 먼저, 핵심만, 수식 허용), `oneLineSummary` 규칙
  - `upsert-skeleton.md`: 기존 트리가 있을 때는 **추가만** 하는 병합 규칙, `kind` 규칙(unit 아래 금지), 임시 id `new_N`, 그림 찾기(`figures`: 쪽 번호 + 정규화 bbox + 캡션), 출력은 JSON 하나
  - `samples/opensource-sw/`의 실제 강의노트(01 리눅스 40쪽, 02 Bash 62쪽, 03 Git 24쪽. Lead가 워크트리에 복사해 둔다)로 **01로 첫 뼈대 → 02·03으로 병합** 순서를 재현한다. 너 자신(Gemini)이 "사용자의 AI" 역할로 직접 돌려 보고, 가능하면 사용자에게 ChatGPT·Claude 결과도 받아 비교한다. 결과를 fixture로 저장(정상 3개 이상, 흔한 실패 사례 2개 이상)
- **완료 기준:** fixture 정상본이 `schema.ts`의 `UpsertSkeletonPayload` 모양과 같다. 두 번째 자료로 병합 요청을 했을 때 기존 노드를 다시 출력하지 않는다. AI별로 자주 틀린 점이 handoff에 있다
- **하지 않을 것:** 코드 작성, 스키마 수정

### [G2] 문제 생성 프롬프트 — Gemini
- **목표:** 선택한 범위의 개념으로 `AppendQuizzesPayload`를 만드는 프롬프트.
- **소유:** `prompts/append-quizzes.md`, `fixtures/payloads/append-quizzes/**`
- **읽을 것:** `PROJECT_SPEC.md` §3-D, `schema.ts` §6·§8, `prompts/README.md`
- **해야 할 것:** 형식별 규칙 — OX(개념 체크), mc3(가벼운 예제), mc5(선지 하나에 세부 개념 하나, 여러 unit을 덮으면 `coveredNodeIds`), short(기출 단답, `acceptedAnswers`). 선지별 해설이 정답을 흘리지 않기, 기존 문제와 중복 피하기(`{{EXISTING_QUESTIONS}}`), 개수 제한 없이 범위를 빠짐없이 덮기, 원본 그림은 `assetKey`로만 참조
- **완료 기준:** 형식별 정상 fixture 각 1개 이상 + 실패 사례 2개. 같은 범위로 두 번 요청해 중복이 줄어드는지 확인한 결과가 handoff에 있다
- **하지 않을 것:** 코드 작성, 스키마 수정

### [C1] 디자인 시스템 + 홈 — ChatGPT(Codex)
- **목표:** 앱 전체의 시각 언어를 정하고 홈 화면을 만든다.
- **소유:** `src/ui/**`, `src/features/home/**`
- **해야 할 것:** `tokens.css` 값(색, 간격, 글꼴, 테두리 — 브릿지는 테두리 없음, 개념 Box는 뚜렷한 테두리, 배지 4상태 색), 공용 부품 다듬기(이름·props는 유지), 홈: 과목 카드 그리드("뼈대 없음" 표시, 비활성 아님) + 과목 추가 카드 + 과목 생성 모달(과목명 필수, 시험 여러 개, 방식, 날짜·장소 미정 가능, 시간표, 학기 기간). 기존 `ajou-bio-demo/src/components/SubjectPicker.tsx` 참고
- **완료 기준:** mock 데이터로 과목을 만들면 카드가 생기고 새로고침해도 남는다. 1280px·1024px에서 깨지지 않는다
- **하지 않을 것:** 다른 feature 폴더 수정, 의존성 추가

### [C2] AI 왕복 컴포넌트 — ChatGPT(Codex)
- **목표:** 모든 AI 액션이 공유하는 "프롬프트 복사 → 붙여넣기 → 검증 → [✨ 생성하기] → 적용·되돌리기" 컴포넌트.
- **소유:** `src/features/ai-roundtrip/**`
- **계약:** `<AIRoundTrip request={...} onApplied={...} />` 형태. 내부에서 `buildPrompt`, `parsePayload`, `planApply`(src/core)와 `useData()`만 쓴다
- **해야 할 것:** 상태 기계 `idle → copied → invalid | ready → applied` (+ `rejected`: 다른 과목·만료된 requestId). 클립보드 복사 실패 시 프롬프트를 직접 선택해 복사하는 대안. 오류는 "어느 칸이 왜"를 한국어로. ready에서 요약("새 단원 3개, Box 9개, 그림 4개") 미리보기. applied 뒤 `[되돌리기]`. 개발 모드 디버그 메뉴: `fixtures/payloads/`를 바로 붙여넣기
- **완료 기준:** fixture 정상본은 ready까지, 오류본은 invalid로 가고 오류 위치가 보인다. 상태마다 키보드만으로 조작된다
- **하지 않을 것:** 파싱·검증·적용 로직을 직접 구현(그건 D1의 `src/core`). 임시 구현이 부족하면 `제안:`

### [C3] 학습 뷰 (읽기) — ChatGPT(Codex)
- **목표:** 과목 내부의 1열 목차와 2열 학습 화면.
- **소유:** `src/features/learn/**`
- **해야 할 것**
  - 1열: `ajou-bio-demo/src/components/TableOfContents.tsx`를 이식(재귀, 접기/펼치기, 노드 선택 = 하위 전체 범위, 접힌 곳 `•`). 클릭 요소는 `<button>`, 키보드로 탐색. 오른쪽에 배지 슬롯 — `computeMastery` 결과로 4상태 배지. 상단 `[+ 새 강의노트 추가]` 자리(C2 컴포넌트를 `UPSERT_SKELETON` 요청으로 넣는다)
  - 빈 과목: 2열 중앙에 `[📄 첫 강의노트/교재로 뼈대 만들기]` 하나만
  - 2열: 선택 범위의 unit마다 브릿지(테두리 없음) → 개념 Box(테두리, 그림 먼저) 순서. 마크다운 렌더링(HTML 렌더링 금지), `![설명](fig:key)` 그림, `==형광펜==` 표시(읽기만)
  - 3열: 이번 웨이브에서는 빈 슬롯(포스트잇은 C6)
- **완료 기준:** mock 시드 과목을 열어 범위를 고르면 브릿지와 개념이 번갈아 보이고, 배지가 상태별로 다르게 보인다
- **하지 않을 것:** 편집·형광펜 칠하기·포스트잇·버전(Wave 2 C6)

### [C4] 문제 풀이 — ChatGPT(Codex)
- **목표:** 문제 생성 진입, 풀이, 채점, 필터.
- **소유:** `src/features/quiz/**`
- **해야 할 것:** 생성 진입(범위 → 형식 → 이미 문제가 있으면 모달: Primary `전체 범위 추가 생성(중복 제외)` / Secondary `비어있는 항목만 생성` → C2 컴포넌트). 풀이 레이아웃: 시험 방식이 open-book이면 3열 패널, closed-book·undecided면 2열 시험지 — 화면에서 바꿀 수 있게. 제출 전 해설·오답 메모 숨김 → 채점 직후 선지별 해설 + 내 메모를 같이 펼침. short는 정답 보기 후 자기 채점. 계산 연습장 토글(저장 안 함). 필터: 기출/AI, 오답/별표. 별표, 오답 메모 저장, 문제 삭제 = `retired`
- **완료 기준:** 시드 문제를 풀면 시도가 쌓이고, 새로고침 후에도 배지와 오답 필터가 맞다
- **하지 않을 것:** 통계 차트(C7)

### [D1] 코어 로직 — Claude Dev
- **목표:** `src/core`의 임시 구현을 실제 구현으로 바꾼다. 순수 함수만, 화면·DB 없음.
- **소유:** `src/core/**`
- **해야 할 것:** `validate.ts`(zod, `schema.ts` 타입과 같은 모양임을 타입 테스트로 보장, JSON Schema 내보내기 → 프롬프트의 `{{OUTPUT_SCHEMA}}`), `parsePayload`(펜스·잡담·끝 쉼표에 관대, 한국어 오류, requestId 대조), `buildTree`, fractional index, `buildPrompt`(템플릿 + 자리표시자 채우기, 범위가 크면 나눠 요청), `planApply`(병합 규칙: 추가만, unit 아래 금지, tempId → UUID, 그림 key 충돌 해소, 문제 `contentHash` 중복 제외, 결과는 DB에 넣을 행 목록 + `AIApplyJob`), `computeMastery`(최근 시도 기준, 상위 노드 합산, coveredNodeIds 반영)
- **완료 기준:** `npm test` 통과. `fixtures/payloads/**`의 정상본은 모두 통과, 오류본은 모두 정확한 위치로 실패. 병합을 두 번 해도 기존 노드 id가 그대로다
- **하지 않을 것:** 시그니처 변경(필요하면 `제안:`), UI 수정

### [D2] Supabase 백엔드 — Claude Dev
- **목표:** DB·보안·저장소와 `DataPort`의 Supabase 구현.
- **소유:** `supabase/**`, `src/data/supabase/**`
- **준비(사용자):** Supabase 대시보드에서 개발용 프로젝트 생성, 익명 로그인 켜기, `.env.local`에 URL·publishable 키 입력, 터미널에서 `npx supabase login`. 세부 순서는 `ORCA_SETUP.md` §Supabase. 비밀번호·키는 사용자가 직접 입력하고 세션은 다루지 않는다.
- **해야 할 것:** `npx supabase init`, 마이그레이션(`ARCHITECTURE_REVIEW.md` §6 + `materials` 테이블), `npx supabase link`·`db push`(DB 비밀번호 입력은 사용자가), RLS(소유자만, 공개 과목은 읽기만, 전사본은 항상 소유자만), `unit` 아래 자식 금지 트리거, `apply_plan(jsonb)` RPC(코어가 만든 행 목록을 한 트랜잭션으로 넣기), 비공개 Storage 버킷 + 서명 URL, 익명 로그인, `DataPort` 구현과 mock과 같은 동작을 확인하는 계약 테스트
- **완료 기준:** 같은 계약 테스트가 mock과 Supabase 두 구현에서 모두 통과. 다른 사용자로는 내 과목이 안 읽힌다
- **하지 않을 것:** 병합 규칙을 SQL로 다시 구현(규칙은 D1 한 곳에만)

### [D3] PDF 그림 파이프라인 — Claude Dev
- **목표:** 서버 비용 없이 브라우저에서 강의노트 그림을 만든다.
- **소유:** `src/features/pdf/**`
- **해야 할 것:** `pdfjs-dist`로 PDF를 페이지 이미지로 렌더링(웹 워커), `FigureDraft`(쪽 + bbox)대로 잘라 webp로 만들기, bbox가 없거나 이상하면 페이지 전체로 대체, 잘린 영역을 드래그로 고치는 확인 화면, 사용자가 직접 영역을 잘라 그림 추가, `DataPort`로 업로드. 원본 PDF는 올리지 않는다
- **완료 기준:** 30쪽 PDF와 fixture의 `figures`로 그림이 만들어지고 미리보기에서 영역을 고칠 수 있다. 렌더링 중 화면이 멈추지 않는다
- **하지 않을 것:** 학습 뷰 수정. 결과 화면을 어디에 넣을지는 Lead가 통합 때 정한다

## 5-1. 세션 브리프 — 화면 시안 (구조 v2 검토용)

### [C0] 구조 v2 클릭 시안 — ChatGPT(Codex)
- **목표:** 코드로 만들기 전에 사용자가 **클릭해 보고 결정할 수 있는 화면 시안**(Figma 대용)을 만든다. 실제 앱은 건드리지 않는다.
- **소유:** `design/**` (새 폴더)
- **읽을 것:** `docs/USER_FLOW.md` §1·§2·**§6**, `src/ui/tokens.css`(색·간격 값을 복사해 쓴다), `src/data/mock/seed.ts`(샘플 과목 "오픈소스SW입문"의 목차·내용 모양)
- **만들 것:** `design/ia-v2/index.html` 하나 — 빌드·의존성 없이 더블클릭으로 열리는 정적 HTML(CSS·JS 안에 포함). 화면끼리 클릭으로 이동한다.
  1. 홈 `오늘 | 자료 생성 | 통계` — 오늘: "지금 할 일"(최대 5개, 단계 상태 기준) + 과목 카드
  2. 자료 생성 — 과목 선택 → 목차 트리(단원마다 내용·기록·문제 상태) → ①뼈대 ②수업 기록(날짜별 메모·전사본 입력, 반영) ③문제. ① 없으면 ②③ 잠김. AI 왕복 패널 모양(프롬프트 복사 → 붙여넣기 → 생성하기). ③에서 미반영 기록 안내
  3. 과목 화면 — 오른쪽 위 `개념 | 문제 | 통계`만. 개념: 1열 목차 + 2열 브릿지·개념 Box + 3열 포스트잇 자리
  4. 문제 탭 고르는 화면 — 안 푼 / 틀린 / 전부 다시 / 새 문제 만들기(→ 자료 생성 ③, 범위 선택된 채). 기본 버튼이 데이터로 바뀌는 것. 0개면 자료 생성 ③으로 바로
  5. 풀이 — 오픈북(개념 옆) / 시험지 전환, **문제 카드마다 연습장**, 제출 후 선지별 해설·오답 메모
  6. 통계 — 홈(전체 과목)과 과목 통계의 자리와 차트 모양만
  - 화면마다 **상태 바꾸기 토글**: 빈 과목 / 뼈대만 있음 / 수업 기록 미반영 있음 / 문제를 다 풂
- **완료 기준:** 1280px 브라우저에서 6개 화면을 클릭으로 오갈 수 있고 상태 토글이 동작한다. `design/ia-v2/README.md`에 화면 목록, 시안을 만들며 생긴 **사용자가 정해야 할 질문**, 구조 v2와 다르게 한 부분과 이유. 화면 캡처 3장 이상(`design/ia-v2/shots/`)
- **하지 않을 것:** `src/**` 수정, 의존성 추가, 실제 데이터 저장

## 6. 프롬프트 템플릿 계약 (G 세션과 D1이 공유)

템플릿은 마크다운이고, 앱이 `{{이름}}`을 채운다. 응답은 JSON 하나여야 한다(앱은 펜스·잡담을 걸러 내지만 프롬프트는 JSON만 요구한다).

| 자리표시자 | 모든 액션 | 내용 |
|---|---|---|
| `{{PROTOCOL}}`, `{{REQUEST_ID}}` | ✓ | 응답에 그대로 돌려줘야 하는 값 |
| `{{SUBJECT_NAME}}` | ✓ | 과목명 |
| `{{OUTPUT_SCHEMA}}` | ✓ | 해당 액션 페이로드의 JSON Schema (D1이 zod에서 생성) |
| `{{TREE_OUTLINE}}` | ✓ | 들여쓴 목차. 한 줄: `- [id] (kind) label — oneLineSummary` |
| `{{STYLE_GUIDE}}` | ✓ | `prompts/_shared/style.md` 전문 |

| 액션 | 추가 자리표시자 |
|---|---|
| `UPSERT_SKELETON` | `{{MATERIAL_NAME}}`, `{{MATERIAL_PAGE_COUNT}}`, `{{EXISTING_ASSET_KEYS}}` — PDF는 사용자가 자기 AI에 직접 첨부 |
| `APPEND_QUIZZES` | `{{QUIZ_FORMAT}}`, `{{SCOPE_UNITS}}`(unit마다 id·label·현재 개념 본문), `{{EXISTING_QUESTIONS}}`(범위 안 기존 문제 지문), `{{AVAILABLE_ASSETS}}` |
| `UPGRADE_FROM_LECTURE` (Wave 2) | `{{LECTURE_SESSION_ID}}`, `{{LECTURE_DATE}}`, `{{LIVE_SCRATCHPAD}}`, `{{TRANSCRIPT}}`, `{{SCOPE_UNITS_WITH_CONTENT}}`(현재 브릿지·개념, 사용자 수정 포함), `{{NEIGHBOR_SUMMARIES}}` |

## 7. 통합 — L1 (Lead)

1. 브랜치를 하나씩 병합: D1 → D2 → C1 → C2 → C3 → C4 → D3 → G1·G2 (계약을 지켰다면 충돌이 없어야 한다. 충돌이 나면 계약이 샌 곳이므로 원인을 기록)
2. feature에 흩어진 공용 후보를 `src/ui`·`src/core`로 정리
3. 시나리오 E2E: 빈 과목 → 강의노트로 뼈대 → 그림 확인 → 읽기 → 두 번째 노트 병합 → 문제 생성 → 풀이 → 새로고침 → 배지 확인 (mock, Supabase 둘 다)
4. `HANDOFF_LOG.md`에 Wave 1 회고, Wave 2 브리프 작성

## 8. 사람이 할 일

| 언제 | 할 일 |
|---|---|
| Phase 0 전 | Orca 앱 실행, 질문 답변(§9) |
| Phase 0 끝 | L0-c 뼈대 확인 후 Wave 1 출발 승인 |
| Wave 1 중 | 세션이 `in-review`가 되면 Lead에게 알림(또는 Lead가 확인). G 세션에는 직접 AI에 돌려 볼 자료 제공 |
| 통합 후 | 실제 강의노트로 써 보고 막힌 곳 목록 |

## 9. 열린 질문

`HANDOFF_LOG.md` 최신 항목의 "사용자 질문"을 본다.
