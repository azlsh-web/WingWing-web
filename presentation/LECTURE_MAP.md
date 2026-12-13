# 실전웹서비스개발 강의 ↔ WingWing 적용 지도 (2026-12-13)

기말 발표와 최종보고서(시험장 1시간 작성)를 준비하려고 만들었다.
강의노트 폴더 `실전웹서비스개발/강의자료/강의노트`의 PDF 36개를 모두 글자로 뽑아 읽고, 주차마다 핵심 개념을 골라 지금 코드(`claude/final-talk-deck` = main 61e2d77 + 발표 커밋 2개)에서 실제 쓰인 곳을 찾았다.

- 근거는 저장소 루트 기준 `경로:줄`이다. 줄 번호는 이 브랜치에서 다시 열어 확인했다. 코드가 바뀌면 줄은 어긋날 수 있다.
- 항목 하나하나를 더 자세히 대조한 표는 [`docs/course-audit/`](../docs/course-audit/README.md)(12-11, 1,106항목)에 있다. 다만 그 뒤로 서버 AI 질문 · 토스 테스트 결제 · GA4 · 공개 소개 페이지가 생겨서 **11주차 숫자(⬜ 54)는 낡았다.** 줄 번호도 일부 어긋난다.
- 강의와 **일부러 다른 길을 고른 곳**은 표에 `↔ 다른 길`로 표시하고 이유를 적었다. 발표에서 "왜 강의대로 안 했나"를 물으면 이 칸으로 답한다.

---

## 1. 한눈에 보기

| 주차 | 강의 | 한 줄 요약 | WingWing에서 가장 잘 보이는 곳 |
|---|---|---|---|
| 1 | 웹서비스 개발 개요 | 클라이언트 · 서버 · DB와 HTTP | React(Vercel) → Express(Render) → Supabase 3층 |
| 2 | 웹 페이지 구성 요소와 렌더링 원리 | HTML/CSS/JS, CSR·SSR·SSG, Web Vitals, 배포 자동화 | CSR을 고르고 LCP를 폰 조건으로 재서 과목 화면을 첫 번들에서 뺌 |
| 3 | JavaScript / TypeScript 기초 | 타입, 비동기, 순수 함수, 디자인 패턴 | strict TS · `any` 0곳 · `DataPort` 하나에 mock/http 두 구현(Strategy·Adapter) |
| 4-1 | React 기초 | 선언형 UI, 컴포넌트, Virtual DOM | 공용 부품 `src/ui` + 화면 `src/features` |
| 4-2 | 웹 서비스 설계 기초 | 문제 정의 · 페르소나 · 우선순위 · 원페이저 | `docs/ONE_PAGER.md`, `docs/ACCEPTANCE.md` |
| 5 | React Framework의 이해 | state · props · key · Hooks · Effect | `key`로 상태 초기화, StrictMode 이중 실행 대비, 커스텀 Hook, `lazy` |
| 6 | Node.js Express 웹 서버 | REST, 미들웨어, MVCS, TDD, Render | routes → controllers → services, 오류 응답 한 틀, 401/403 자동 검사 |
| 6 리뷰 | Foodmap API 실습 리뷰 | 요청 한 번의 흐름, `HttpError`+`asyncHandler` | 같은 구조 그대로 |
| 7 | DB 설계와 PostgreSQL · Supabase | ERD, 정규화, 트랜잭션, RLS | 콘텐츠와 기록을 표로 나눔 · 마이그레이션 52개 · DB 함수 한 번에 반영 |
| 7 리뷰 | DB 영구 저장 실습 리뷰 | 메모리 → PostgreSQL, 권한 회수, 503 변환 | 브라우저 역할의 표 권한 전부 회수 |
| 8 | 웹 서비스 인증과 운영 | 신뢰 경계, 토큰, OAuth, 인가, 배포 운영 | 구글(아주대) 로그인만 · `isAuthenticated → requireAdmin` · 로그아웃 토큰 거부 |
| 9 | AI의 발전과 에이전트 개발 | 지침 · 스킬 · 명세 · 하네스 · CI | `AGENTS.md`, 스킬 6개, Claude · Codex · Gemini 분업, CI 3개 |
| 10 | AI 시대의 웹 서비스 보안 | BOLA, 인젝션, XSS, CORS, 비밀정보, 프롬프트 인젝션 | 보안 5원칙을 공용 부품 + 지킴이 테스트로 |
| 10 리뷰 | AI 모델 평가 · 지침과 스킬 | 품질·비용·속도 평가, 지침은 권고 · 강제는 도구로 | `.env` 읽기를 설정으로 막음, 스킬 description에 "쓰지 말 때" |
| 11 | 도메인 · 검색 · 분석 · AI 연동 · 수익화 | SEO, GA4, 서버에서 AI 호출, 결제 | Gemini를 서버에서만 호출 · 토스 결제 금액 서버 대조 · JSON-LD · GA4 |

---

## 2. 주차별 핵심 개념과 적용

### 1주차 — 웹서비스 개발 개요

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 클라이언트-서버-DB 3층, HTTP 요청·응답 | 화면이 `fetch`로 Express에 요청하고, Express만 Supabase에 닿는다 | `src/services/api.ts:44-49`, `docs/ARCHITECTURE.md` |
| 서버의 일 = 요청 확인 → 비즈니스 로직 → 응답 | 라우트에서 인증·권한, 컨트롤러가 요청을 풀고, 서비스가 규칙 처리 | `server/src/routes/subjects.routes.ts:8-9`, `server/src/controllers/subjects.controller.ts` |
| HTTP 메서드 GET·POST·PUT·PATCH·DELETE | 다섯 가지를 모두 쓴다 | `server/src/routes/subjects.routes.ts:9-31`, `server/src/routes/admin.routes.ts:12-23` |
| 상태 코드 2xx·4xx·5xx, JSON | 201·204·400·401·403·404·409·413·429·503을 구분, 500은 원문을 숨김 | `server/src/middleware/error.middleware.ts:5-25`, `docs/API.md` |
| DB · CRUD · PostgreSQL · Supabase | Supabase(PostgreSQL)를 마이그레이션 SQL로 관리 | `supabase/migrations/20261109120000_init.sql` |
| 웹앱 = 화면 일부만 갱신 | SPA + React Query 캐시(5분), 풀이 저장은 캐시 일부만 고침 | `src/data/DataProvider.tsx:44-58` |
| AI 시대 개발자 책임(판단·검증·보안·품질) | AI가 짠 코드는 테스트·점검으로 확인, 결정은 이유와 함께 기록 | `AGENTS.md`, `DECISIONS.md`, `.github/workflows/ci.yml` |
| Git · GitHub | 세션마다 브랜치, `[세션ID]` 커밋 접두사, Actions로 CI | `AGENTS.md`(반드시 지킬 것 5) |
| 실습: GitHub Pages 배포 | ↔ 다른 길: Vercel 자동 배포(main push) | `vercel.json` |

### 2주차 — 웹 페이지의 구성 요소와 렌더링 원리

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| HTML 메타 · viewport · `lang` | `lang="ko"`, 모바일 viewport, description, canonical, Open Graph | `index.html:2,6,16-25` |
| 시맨틱 HTML · 접근성 | `main`·`nav`·`header`·`article`·`aside`, `aria-*`, "클릭할 수 있는 것은 `<button>`" 규칙 | `src/app/AppFrame.tsx:54`, `AGENTS.md`(코드 규칙) |
| CSS 캐스케이드 · 반응형 | 색·간격은 `tokens.css` 변수만, PC(1280×800)와 폰(Pixel 7) 두 크기로 e2e | `src/ui/tokens.css`, `playwright.config.ts:20-21` |
| CSR · SSR · SSG | ↔ 다른 길: CSR(SPA). 로그인 뒤 쓰는 앱이고 사람마다 펜·기록이 달라 서버가 미리 그릴 게 적다. 대신 첫 HTML에 소개 글과 `noscript` | `docs/COURSE_CHECKLIST.md:42-44`, `index.html:78-86` |
| Core Web Vitals(LCP·INP·CLS) | 폰 조건(CPU 4배 느리게, 느린 4G)으로 재고, 과목 화면 JS를 홈 첫 번들에서 뺌 | `tools/vitals.mjs`, `src/app/App.tsx:35-44`, `DECISIONS.md` |
| 로딩 지연과 이탈 | 무료 서버가 잠들면 30초 → 앱 시작 때 미리 깨우고 10분마다 깨움, 기다리는 자리는 스켈레톤 | `src/main.tsx:27-29`, `.github/workflows/keep-warm.yml`, `src/ui/Skeleton.tsx` |
| URL 구조 · 프래그먼트는 서버로 안 감 | 화면은 `#/경로?subject=…` 해시 라우팅, 서버는 `/api/subjects/:id` | `src/utils/hashRoute.ts`, `server/src/routes/subjects.routes.ts` |
| MPA vs SPA 라우팅 | SPA, 모든 경로를 `index.html`로 재작성 | `vercel.json:38-41` |
| 개발자 도구 Network · 응답 헤더 | 서버가 `Server-Timing` 헤더를 보내 처리 시간을 Network 탭에서 본다 | `server/src/app.ts:36,43-53` |
| npm · lockfile · `npm ci` | 루트·서버 각각 lockfile, CI·Render는 `npm ci` | `.github/workflows/ci.yml`, `render.yaml:9` |
| 프레임워크 선택(UI · 백엔드 · 풀스택) | ↔ 다른 길: 수업 예제는 SvelteKit, WingWing은 React + Express 분리(저장소 2개 제출 구조) | `package.json`, `docs/COURSE_ALIGNMENT.md` |
| CI/CD · Vercel · "자동 배포 ≠ 테스트" | push마다 lint·test·build·e2e, `/assets/*` 1년 캐시, 테스트는 직접 씀 | `.github/workflows/ci.yml`, `vercel.json` |

### 3주차 — JavaScript / TypeScript 기초

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| TS 컴파일 · strict | `strict`, `noUncheckedIndexedAccess`, `tsc -b && vite build`를 CI가 돌림 | `tsconfig.app.json:21,26`, `package.json:9` |
| `any` vs `unknown`, `as`는 검증이 아니다 | `any` 0곳. 밖에서 온 값은 `unknown`으로 받아 "객체인가 → 칸이 있나 → 타입이 맞나"를 직접 따짐 | `src/core/stored.ts:1-22`, `server/src/utils/input.ts:3-24` |
| 타입은 실행 중 사라진다 → 실행 중 검사 | 서버 입력 검사 부품(`textField`·`uuid`·`intField`), NaN이면 기본값 | `server/src/utils/input.ts`, `src/core/clock.ts:8-9` |
| 리터럴 · 유니온 타입 | 데이터 종류를 리터럴 유니온으로 닫음 | `src/types/schema.ts` |
| `import type` · 모듈 | `verbatimModuleSyntax`로 강제, `src/core/index.ts`가 공개 입구 | `tsconfig.app.json:15`, `src/core/index.ts` |
| 참조 공유 · 깊은 복사 | 가짜 DB가 `structuredClone` 사본만 내줌 | `src/data/mock/mockPort.ts:151,242,360` |
| `undefined` vs `null` | DB의 null을 앱에서는 "없음(undefined)"으로 바꿈 | `src/data/http/rows.ts:3-14` |
| `async`/`await` · `response.ok` | `!res.ok`면 `ApiError`를 던짐 | `src/services/api.ts:66` |
| 이벤트 → 상태 → 화면, 파생 값 · 중복 상태 금지 | 숙련도·오답노트·통계는 저장하지 않고 계산 | `src/types/schema.ts:12`, `src/core/mastery.ts` |
| 순수 함수와 부수 효과 분리 | `src/core`는 순수 계산(DOM 없이 vitest), 저장은 `src/data` | `docs/ARCHITECTURE.md`, `vite.config.ts:41-43` |
| 디자인 패턴: Strategy · Adapter · Observer | `DataPort` 하나에 mock/http 구현을 갈아 끼움 · DB 행(snake_case) ↔ 앱 타입 변환 · 구독/알림(`useSyncExternalStore`) | `src/data/port.ts:99`, `src/data/http/rows.ts`, `src/data/busy.tsx:63-67` |
| 실습: 계산기 · GitHub Pages | ↔ 다른 길: 이 저장소에는 없음(개인 실습) | — |

### 4-1주차 — React 기초

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 선언형 UI · 컴포넌트 조합 | 함수 컴포넌트만, 공용 부품 `src/ui` + 화면 `src/features` | `docs/ARCHITECTURE.md` |
| 한 컴포넌트를 재사용 → 한 곳만 고침 | 장·절·단원 체크는 모두 `TreeCheck` 하나(규칙으로 강제) | `src/ui/TreeCheck.tsx`, `AGENTS.md` |
| Facebook 재설계: 코드 분할 · 미리 받기 · CSS 변수 테마 | 화면을 `lazy`로 나누고 홈이 한가할 때 과목 화면을 미리 받음, 테마는 `data-theme` + CSS 변수 | `src/app/App.tsx:35-44`, `src/ui/themes.ts:48-52` |
| Virtual DOM은 공짜가 아니다 → 측정 | `memo`로 다시 그리기를 줄이고, 성능은 폰 조건으로 측정 | `src/ui/index.tsx:193`, `tools/vitals.mjs` |
| Node · npm · Vite · react-ts | React 19 + TS + Vite 8 | `package.json` |

### 4-2주차 — 웹 서비스 설계 기초

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 문제 정의(누가 · 상황 · 불편 · 근거) | "강의노트는 뼈대뿐, 녹음은 길다 → 정리에 시간을 다 씀" | `PROJECT_SPEC.md:18-32`, `docs/ONE_PAGER.md` |
| 페르소나 · 사용자 여정 · 역할별 흐름 | 한 문서에 정리(학생 · 과목 주인 · 관리자) | `docs/ONE_PAGER.md` |
| 기능 우선순위 P1~P3 · MVP · KPI | 원페이저에 우선순위와 KPI 후보. 12-11 감사 기준 KPI 목표 숫자는 비어 있음 | `docs/ONE_PAGER.md`, `docs/course-audit/04-05.md` |
| 사용자 행동 → 기능 → 데이터 · 완료 기준 | 기능마다 입력 → 기대 결과 → 확인 → 근거 표 | `docs/ACCEPTANCE.md` |
| 화면 → API → DB | `DataPort` → Express 라우트 → 서비스 → Supabase | `src/data/http/httpPort.ts:56`, `docs/API.md` |
| 와이어프레임 | 설계 지도 artifact(저장소 밖)에 화면별 와이어프레임 · 실제 캡처 | `PROJECT_SPEC.md:36-46` |
| 원페이저 PDF · 5분 발표 | 원페이저는 문서로 있음, 한 장 PDF는 저장소에 없음 | — |

### 5주차 — React Framework의 이해

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| JSX · Fragment · children | `AppFrame`이 `children`으로 공통 틀, 감싸는 DOM 없이 `Fragment` | `src/app/AppFrame.tsx:19,29,60`, `src/features/subject/notes/Reading.tsx:355` |
| 목록 렌더링과 변하지 않는 key | `.map` + 블록 UUID를 key로 | `src/features/subject/notes/Reading.tsx:355-367` |
| key를 바꾸면 상태 초기화 | 보는 사람이 바뀌면 `<DataProvider key={who.id}>`로 통째로 새로 시작 | `src/app/App.tsx:132,221,307` |
| 제어 입력(`value` + `onChange`) | 과목 만들기 폼 | `src/features/home/SubjectForm.tsx:129-132` |
| 상태 끌어올리기 · props 계약 | 화면 props 계약을 한 파일에 모음 | `src/app/contracts.ts` |
| `useRef` · `useEffect`와 정리 함수 | 포커스 이동에 ref, `setInterval`은 cleanup에서 `clearInterval` | `src/features/subject/focus/battle/MapOverview.tsx:17`, `src/features/home/useNow.ts:7` |
| StrictMode 개발 모드 이중 실행 | 일회용 코드 교환 · 결제 승인을 한 번만 하게 막아 둔 곳 3곳 | `src/main.tsx:32`, `src/components/AuthCallbackHandler.tsx:11`, `src/features/plans/PayResultPage.tsx:17` |
| 커스텀 Hook · `useContext` | `useData`·`useAuth`·`useNotes` 등, `DataContext`·`AuthContext` | `src/data/DataProvider.tsx:12,61-66`, `src/contexts/AuthContext.tsx` |
| `useReducer` · `useMemo` · `useCallback` · `useId` · `useLayoutEffect` | 폼 줄 상태는 reducer, 접근성 id는 `useId`, 그리기 전 스크롤 측정은 `useLayoutEffect` | `src/features/home/SubjectForm.tsx:64`, `src/features/subject/quiz/Workbook.tsx:163`, `src/features/home/index.tsx:40` |
| (강의 package.json 예시) React Query | 서버 상태 캐시, 저장 뒤 캐시를 바로 고침 | `src/data/DataProvider.tsx:47-58` |
| (강의 밖) `Suspense` + `lazy`, `useSyncExternalStore` | 무거운 화면은 늦게 받고 자리는 스켈레톤, 해시 라우터는 외부 상태 구독 | `src/app/App.tsx:35-50`, `src/utils/hashRoute.ts` |
| 실습: localStorage 유지 · react-router | localStorage는 `src/core/stored.ts`로 감싸 검사 후 사용. ↔ 다른 길: react-router 대신 작은 해시 라우터(의존성을 늘리지 않으려고) | `src/core/stored.ts`, `src/utils/hashRoute.ts:1-4` |
| 쓰지 않은 것 | `useTransition`·`useDeferredValue` 0곳 | — |

### 6주차 — Node.js Express 웹 서버 (+ 6주차 실습 리뷰 Foodmap API)

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 진입점과 앱 분리, `/health` | `server.ts`가 `createApp()`을 listen, `/health`(DB 안 봄)와 `/health/db` | `server/server.ts`, `server/src/app.ts:56-75` |
| MVCS 폴더 구조 | routes → controllers → services, middleware · utils · config. Model 폴더 대신 서비스가 supabase-js를 직접 부름 | `server/src/` |
| 미들웨어 파이프라인 | 보안 헤더 → 요청 로그 → CORS → Server-Timing → 요청 제한 → JSON → 라우터 → 404 → 오류 | `server/src/app.ts:25-108` |
| REST(명사 주소 + 메서드) | `/api/subjects`, `/notes`, `/marks`. 동작 주소(`approve`·`apply`·`undo`)는 이유를 문서에 | `docs/API.md` |
| `HttpError` + `asyncHandler` + 오류 미들웨어 | 실습 리뷰와 같은 구조, 오류 응답은 한 틀 | `server/src/utils/asyncHandler.ts:15-17`, `server/src/middleware/error.middleware.ts` |
| 멱등성(중복 생성 방지) | 화면이 줄 UUID를 정해 보내고, 같은 id면 새로 넣지 않고 있던 줄을 돌려줌. 결제 승인은 `Idempotency-Key` | `server/src/services/records.service.ts:31-43`, `server/src/utils/toss.ts` |
| 미들웨어로 로깅 · Rate Limit · CORS | 요청 한 줄 로그(본문 · 토큰 제외), 경로별 `limits.*`, `CLIENT_URL`만 허용 | `server/src/middleware/requestLog.middleware.ts`, `server/src/middleware/security.middleware.ts:82-90`, `server/src/app.ts:33-40` |
| TDD · 테스트가 문서 | jest + supertest, 401/403 주소 목록, CI에서 자동 실행. 테스트를 먼저 썼는지는 코드로 알 수 없음 | `server/tests/api.test.ts`, `.github/workflows/ci.yml` |
| Render 배포 | `render.yaml`(rootDir server, healthCheckPath, 비밀은 `sync:false`) | `render.yaml` |
| 실습 리뷰: 메모리 저장은 재시작하면 사라짐 → DB | 모든 업무 데이터가 Supabase에 있음 | 7주차 행 |
| 실습 리뷰: Axios `baseURL` | ↔ 다른 길: axios 대신 `fetch`(Bearer 토큰 + 30초 제한) | `src/services/api.ts` |

### 7주차 — DB 설계와 PostgreSQL · Supabase (+ 7주차 실습 리뷰 DB 영구 저장)

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 개념 → 논리 → 물리 설계, ERD, 카디널리티 | ERD 그림과 1:1 · 1:N · N:M, 필수/선택 참여 | `docs/ERD.md` |
| PK · FK · 복합키 · ON DELETE | UUID PK, `quiz_nodes(quiz_id,node_id)` 복합 PK, `on delete cascade/set null` | `supabase/migrations/20261109120000_init.sql` |
| 제약조건 NOT NULL · CHECK · UNIQUE | `kind in (...)`, 빈 이름 막는 CHECK | `supabase/migrations/20261211110000_nonblank_names.sql` |
| 인덱스(조회 빠름 ↔ 쓰기 비용) | 자주 찾는 경로마다 복합 인덱스 | `supabase/migrations/20261109120000_init.sql` |
| 정규화 · 이상 현상 | 콘텐츠와 풀이 기록을 다른 표로, 계산할 수 있는 값은 저장 안 함. jsonb 칸 등 일부러 어긴 곳은 이유를 적음 | `docs/ERD.md`(정규화 점검) |
| 트랜잭션(전부 또는 전무) | 🪄 결과 반영 · 되돌리기, 과목+시험 만들기, 이용권 켜기를 DB 함수 하나로 | `supabase/migrations/20261211120000_atomic_saves.sql`, `20261208100000_reapply_keep_ids.sql` |
| JSONB | 선지(`quizzes.choices`), 반영 작업 내용 등 | `docs/ERD.md` |
| RLS · 관리자 키는 서버에만 | 표마다 RLS를 켜고, 브라우저 역할(anon · authenticated)의 표 · 함수 권한을 통째로 회수. 서버만 secret 키 | `supabase/migrations/20261112060000_browser_lockdown.sql:9-17`, `server/src/config/supabase.ts` |
| Supabase Auth · Storage | 구글 로그인, 큰 파일은 서명 URL로 Storage에 직접 → 서버가 `verifyUploaded`로 검사 | `docs/AUTH.md`, `docs/SECURITY.md` |
| 마이그레이션 | SQL 파일 52개, 서버 테스트가 PGlite에 처음부터 다 올려 봄 | `supabase/migrations/`, `server/tests/migrations.postgres.ts` |
| 무료 플랜(1주 비활성이면 정지) | 하루 한 번 `/health/db`로 DB까지 깨움 | `.github/workflows/keep-warm.yml` |
| 실습 리뷰: DB 오류 → 503 | Postgres 오류 코드로 400 · 403 · 404 · 409 · 503을 나눔 | `server/src/config/supabase.ts:34-65` |
| 실습 리뷰: snake_case ↔ camelCase | `rows.ts`·`snapshot.ts`가 화면 타입으로 바꿈 | `src/data/http/rows.ts` |
| 실습 리뷰: "등록 API에 권한 검사가 없다" | 모든 라우트에 `isAuthenticated`, 401/403 자동 검사 목록 | `server/tests/api.test.ts` |
| PostGIS 확장 | ↔ 다른 길: 위치 기능이 없어 안 씀 | `docs/COURSE_CHECKLIST.md` |

### 8주차 — 웹 서비스 인증과 운영

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 신뢰 경계: 본문의 userId는 주장일 뿐 | 본인 id는 검증된 `req.auth.id`로만, 기록 조회 · 삭제는 `user_id`로 거름 | `server/src/services/records.service.ts`, `server/src/controllers/users.controller.ts:9` |
| HTTP 무상태 · Bearer 토큰 | 매 요청 `Authorization: Bearer` | `server/src/middleware/auth.middleware.ts:23-27` |
| JWT: 디코딩은 인증이 아니다 | 서버가 직접 풀지 않고 `auth.getUser(token)`으로 검증, 실패 401 · 인증 서버 오류 503 | `server/src/middleware/auth.middleware.ts:54-61` |
| 비밀번호 해시 · 솔트 | ↔ 다른 길: 이메일 · 비밀번호 로그인을 없앰(11-23) → 우리 DB에 비밀번호가 없음. 되살리면 지킴이 테스트가 실패 | `server/tests/security-rules.test.ts:59-67`, `docs/AUTH.md` |
| 쿠키 · 서버 세션 | ↔ 다른 길: Supabase SDK 세션 + Bearer 토큰(쿠키를 안 쓰니 CSRF는 구조상 없음, XSS는 CSP로 보완) | `docs/AUTH.md:103` |
| OAuth · OIDC, 콜백에서 코드 교환 | 구글만 `signInWithOAuth` → `/auth/callback` → `exchangeCodeForSession` | `src/services/authApi.ts:30-37`, `src/utils/oauthCallback.ts:18-31` |
| `auth.users` ↔ `profiles` 같은 UUID | `profiles.id references auth.users(id)` + 가입 트리거 | `supabase/migrations/20261112040000_lab_accounts.sql:8-9,74` |
| 인증과 인가 분리 · 역할 미들웨어 | `isAuthenticated` → `requireApproved` / `requireMaker` / `requireAdmin`(403) | `server/src/middleware/auth.middleware.ts:91-108` |
| 로그아웃 · 토큰 철회 | 서버가 로그아웃한 토큰을 만료 전에도 거부(`isRevoked`) | `server/src/middleware/auth.middleware.ts:28-29`, `server/src/middleware/auth-cache.ts` |
| 키 구분: publishable · secret | 브라우저는 로그인만, 업무 데이터는 Express만 | `src/config/supabase.ts`, `server/src/config/supabase.ts` |
| 관리자 승인 워크플로 · RPC · 중복 승인 | "제보 → 승인" 대신 "공개 신청 → 관리자 승인/거절", 한 DB 함수에서 잠금 + 기록 + 상태 변경, 이미 처리된 신청은 거부 | `supabase/migrations/20261211100000_publish_review_log.sql:30-63` |
| 운영: 환경 분리 · 환경변수 · 헬스체크 · 로그 | Vercel + Render + Supabase, 배포 뒤 점검표와 되돌리는 법 | `docs/OPERATIONS.md`, `render.yaml` |

### 9주차 — AI의 발전과 에이전트를 활용한 웹 개발

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 프롬프트 = 목표 · 제약 · 기대 결과 · 입출력 예시 | 세션 브리프와 🪄 zip 지시문이 이 틀 | `docs/WORKFLOW.md`, `handoff/` |
| 토큰 과금 | AI 질문 답 길이 상한 1024토큰, 하루 사용 횟수를 DB에서 셈 | `server/src/services/ask.service.ts:29`, `supabase/migrations/20261211140000_ai_usage.sql` |
| 저장소 지침(AGENTS.md · CLAUDE.md) | `AGENTS.md` 하나에 공통 규칙, `CLAUDE.md`·`GEMINI.md`가 불러옴 | `AGENTS.md`, `CLAUDE.md:1` |
| 에이전트 스킬(SKILL.md) | `.claude/skills/` 6개, Codex · Gemini용 입구 `.agents/skills/` 2개 | `.claude/skills/*/SKILL.md` |
| 컨텍스트 엔지니어링 | "시작할 때 읽는 순서"로 필요한 문서만 읽게 함 | `AGENTS.md`(시작할 때 읽는 순서) |
| 도구 호출 · MCP | 쓰는 쪽으로만(브라우저 미리보기 · 터미널 · artifact). WingWing을 MCP 서버로 만드는 건 계획뿐 | `AGENTS.md`(스킬 · 도구), `BACKLOG.md` |
| 명세 주도 개발 · 완료 기준 | `schema.ts` 머리말이 데이터 기준, `ACCEPTANCE.md`가 기능별 완료 기준 | `src/types/schema.ts:1-17`, `docs/ACCEPTANCE.md` |
| 작업 분해 · 오케스트레이션 · 병렬 통합 | Lead · Codex · Gemini · Dev 세션 분업, 소유 경로만 고침, 공통 계약 `contracts.ts`·`port.ts` | `AGENTS.md`, `docs/ORCA_SETUP.md`, `src/app/contracts.ts` |
| 자동화 테스트 · 종단 간 검증 · 하네스 | vitest + 서버 jest/PGlite + Playwright PC · 폰(테스트 파일 93개) | `package.json`, `playwright.config.ts`, `e2e/` |
| 장기 작업 재개 · 인수인계 | `handoff/<세션ID>.md`(한 일 · 완료 기준 · 남은 일), `DECISIONS.md`, `BACKLOG.md` | `HANDOFF_LOG.md`, `handoff/` |
| 에이전트 평가 | 콘텐츠 생성 AI를 지표로 비교, 비용 · 속도는 못 잼(문서에 그대로 적음) | `docs/MODEL_EVAL.md`, `tools/workflow/평가.py` |
| CI | `ci.yml`(화면 · 서버 · e2e), `security.yml`(매주 월요일), `keep-warm.yml` | `.github/workflows/` |
| GitHub Actions 안의 에이전트 | 쓰지 않음 | — |

### 10주차 — AI 시대의 웹 서비스 보안

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 보안은 설계 단계에서 | 기능마다 새로 짜지 않고 공용 부품 + 지킴이 테스트(5원칙) | `docs/SECURITY.md`, `server/tests/security-rules.test.ts` |
| BOLA/IDOR: 서버가 소유권 검증 | 모든 조회 · 변경에서 "내 것인가"를 다시 보고, 남의 것은 403 대신 404(존재를 숨김) | `server/src/services/access.service.ts:99-104`, `server/src/services/payment.service.ts:88` |
| 입력 검증 · SQL 인젝션 | 서버 입력 검사 부품, `.or()`에는 `orEq`로만, DB 함수 동적 SQL은 `format(%I/%L)`·`using`만 | `server/src/utils/input.ts`, `server/src/utils/filters.ts`, `supabase/migrations/20261211120000_atomic_saves.sql:13-40` |
| XSS · 출력 통제 · CSP | 마크다운만 그리고 HTML은 렌더링 안 함(`dangerouslySetInnerHTML` 0곳), CSP 헤더 | `src/ui/MarkdownView.tsx`, `vercel.json:4-12` |
| CORS 명시 출처 | `CLIENT_URL` 목록만, 와일드카드 없음 | `server/src/app.ts:33-40` |
| CSRF · 쿠키 속성 | ↔ 다른 길: 쿠키 대신 Bearer 토큰 → CSRF 구조상 없음 | `docs/AUTH.md:103` |
| 무차별 대입 · 요청 제한 | 토큰 1분 600번 · IP 1분 1500번, 경로별 `limits.*`, 틀린 토큰 15분 잠금 | `server/src/middleware/security.middleware.ts:25-97`, `server/src/middleware/auth.middleware.ts:10-12` |
| 비밀정보 격리 | 브라우저 변수는 `VITE_*` 공개값뿐, Gemini · 토스 시크릿은 서버에만 | `server/src/utils/gemini.ts:4`, `render.yaml` |
| 업로드 검증 | 같은 허용 표를 브라우저(`checkUpload`)와 서버(`verifyUploaded`)가 씀, SVG · 실행 파일 거부 | `src/core/uploadPolicy.ts`, `server/src/utils/uploadPolicy.ts` |
| 간접 프롬프트 인젝션 | AI 프롬프트가 `<수업자료>`·`<문제>`·`<학생질문>` 안의 지시를 따르지 않게 하고, AI에는 답만 맡김(게시 · 삭제 권한 없음) | `server/src/services/ask.service.ts:42-53` |
| 의존성 점검 | `npm run security:check`(npm audit + 지킴이), CI 매주 | `package.json`, `.github/workflows/security.yml` |
| 실습 하네스(401 · 403 · 남의 것 · 로그아웃 후) | 자동 검사 목록 + 라우트 점검 스킬 | `server/tests/api.test.ts`, `.claude/skills/ww-route-check/scripts/check-routes.mjs` |

### 10주차 리뷰 — AI 모델 평가 · 지침과 스킬

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 품질 · 비용 · 속도를 함께 평가 | 모델 비교 기록, 재지 않은 칸은 "비어 있다"고 적음 | `docs/MODEL_EVAL.md` |
| 단계별 모델 분리 | 세션 접두사로 역할(L · G · C · D) 분리 | `AGENTS.md`(너는 누구인가) |
| 지침 파일 계층 · 지도처럼 짧게 | `CLAUDE.md`가 `@AGENTS.md`를 불러오고, 세부는 `docs/*` 경로로 연결 | `CLAUDE.md:1`, `AGENTS.md` |
| 지침은 권고, 강제는 도구로(`.env` 차단) | Claude 설정의 읽기 금지 + `.geminiignore` + `.gitignore` | `.claude/settings.json`, `.geminiignore:6-8` |
| 스킬 표준(SKILL.md + scripts · references) | `ww-route-check`가 `references/roles.md` + `scripts/check-routes.mjs`, 강의 예제와 같은 모양 | `.claude/skills/ww-route-check/` |
| description에 "쓰지 말 때" | 스킬마다 "~할 때는 쓰지 않는다" | `.claude/skills/ww-route-check/SKILL.md:3` |
| 반복 검사는 스크립트, 판단은 모델 | `ww-check`·`ww-route-check`가 스크립트로 먼저 거르고 점검표로 판단 | `.claude/skills/ww-check/` |

### 11주차 — 도메인 · 검색최적화 · 분석 · AI 연동 · 수익화

| 핵심 개념 | WingWing 적용 | 근거 |
|---|---|---|
| 도메인 · DNS · HTTPS | `https://wingwing-web.vercel.app`(Vercel 자동 인증서). ↔ 자체 도메인은 없음 | `index.html:18` |
| 초기 HTML에 본문(SPA는 빈 `#root`) | 첫 HTML에 소개 글 + 공개 정적 페이지 3개(`about`·`guide`·`privacy`) | `index.html:78-86`, `public/about.html` |
| `robots.txt` · `sitemap.xml` | `/auth/` 막음, 공개 페이지 4개 사이트맵 | `public/robots.txt`, `public/sitemap.xml` |
| 메타 · Open Graph · JSON-LD | `WebSite` + `WebApplication` 구조화 데이터 | `index.html:17-60` |
| Search Console · 네이버 소유 확인 | 두 곳 소유 확인 메타. 사이트맵 제출 · 색인 상태는 저장소로 확인 못함 | `index.html:29-30` |
| GA4 · 해시 경로 문제 | SPA라 화면이 바뀔 때 `page_view`를 직접 보냄, 개인정보 · 과목 id는 안 보냄, DNT · GPC 존중 | `src/analytics/index.ts` |
| 서버에서 AI 호출(키는 서버 환경변수) | Gemini를 서버에서만 호출, 오류를 `timeout`·`busy`·`blocked` 등으로 나눠 쉬운 말 안내 | `server/src/utils/gemini.ts`, `server/src/services/ask.service.ts` |
| AI 비용 통제 | 입력 길이 상한(블록 1500자 · 전체 6000자 · 8개), 출력 1024토큰, 1분 10번, 요금제별 하루 횟수 | `server/src/services/ask.service.ts:25-29`, `server/src/routes/ask.routes.ts:7` |
| RAG(검색 → 보강 → 생성), 근거 없으면 안내 | 문제에 묶인 개념 블록을 DB에서 찾아 `<수업자료>`로 넘기고, 없으면 "수업 자료에 없는 내용이에요". 벡터 검색은 안 씀 | `server/src/services/ask.service.ts:46,128-160` |
| 결제(PG) · 금액 서버 대조 · DONE일 때만 | 토스 테스트 결제, 주문 금액은 서버가 저장, 브라우저가 보낸 금액이 다르면 승인 안 함 | `server/src/services/payment.service.ts:84-97` |
| 웹훅도 서버가 검증 | 웹훅 내용을 믿지 않고 토스에 다시 조회 | `server/src/routes/billing.routes.ts`, `server/src/services/payment.service.ts` |
| 수익 방식 · 상품 · 가격 | 무료 · 플러스 · 프로 30일 이용권, 다른 건 비용이 드는 세 가지(AI 질문 · 과목 수 · 용량) | `docs/MONETIZATION.md` |
| 광고(AdSense · ads.txt) · 개인정보처리방침 | ↔ 다른 길: 광고는 안 함(로그인 뒤 도구라 검색 유입이 적고 내용이 수업 자료). 처리방침 페이지는 있음 | `docs/MONETIZATION.md:89-92`, `public/privacy.html` |

---

## 3. 일부러 다른 길을 고른 것 (발표 · 보고서용 요약)

| 강의 | WingWing | 이유 |
|---|---|---|
| SSR · SSG · SvelteKit(2주차) | CSR(SPA) + React | 로그인 뒤 사람마다 다른 화면, 서버가 미리 그릴 게 적음. SEO는 첫 HTML 소개 글 + 정적 페이지로 보완 |
| react-router(5주차 실습) | 직접 만든 작은 해시 라우터 | 의존성을 늘리지 않으려고, 주소 모양은 실습과 같게 |
| Axios(6주차 리뷰) | `fetch` | 같은 일을 표준 API로 |
| 이메일 · 비밀번호 + 해시 · 솔트(8 · 10주차) | 아주대 구글 로그인만 | 비밀번호를 아예 갖지 않으면 유출 · 무차별 대입 걱정이 없음 |
| 쿠키 세션 + CSRF 방어(8 · 10주차) | Supabase 세션 + Bearer 토큰 | 쿠키를 안 써서 CSRF가 구조상 없음, XSS는 CSP · HTML 미렌더링으로 |
| 제보 → 관리자 승인(8주차 실습) | 공개 신청 → 관리자 승인 | 같은 워크플로를 WingWing의 "과목 공개"에 적용 |
| 403(권한 없음) | 남의 것은 404 | 그런 과목이 있다는 것조차 알려 주지 않음 |
| PostGIS(7주차) · 광고(11주차) · 자체 도메인(11주차) | 안 씀 | 위치 기능 없음 · 검색 유입 적은 로그인 도구 · 운영비 0원 유지 |

## 4. 아직 비어 있는 것 (질문 대비)

- 4-2주차: KPI 목표 숫자, 한 장짜리 원페이저 PDF
- 9주차: GitHub Actions 안에서 도는 에이전트, 컨텍스트 롯 대응(`/compact`)을 코드로 보일 것은 없음
- 10주차 리뷰: 모델 비용 · 속도 측정
- 11주차: 자체 도메인, Search Console 사이트맵 제출 · 색인 상태 확인, 벡터 검색, AI 답을 실제 키로 돌린 기록(`docs/AI_FEATURE.md`가 "미확인"으로 적음)
- 운영: 진짜 아이폰 확인 기록, Supabase 대시보드 Redirect URLs 실제 값(저장소로는 확인 불가)
- 6주차: 테스트를 먼저 썼는지(TDD 순서)는 코드만으로 증명할 수 없음

---

## 5. 읽은 파일 (36개 전부)

폴더: `C:\Users\azlsh\Downloads\eclass\2026학년 2학기\실전웹서비스개발\강의자료\강의노트\`
방법: `pdftotext -enc UTF-8 -layout`으로 글자를 뽑아 읽음. 36개 모두 한글 · 영문 글자가 정상으로 나왔다(그림뿐인 파일 없음).
"직접" = 처음부터 끝까지 읽음. "대조" = 같은 강의의 다른 판본과 단어 단위로 비교해 차이를 모두 확인함(차이가 없거나 아래 판본 차이뿐).

| # | 파일 | 쪽 | 읽은 방법 |
|---|---|---|---|
| 1 | Lecture 01/Lecture01_Web Service Development.pdf | 28 | 직접 |
| 2 | Lecture 01/Lecture01_웹서비스 개발 개요.pdf | 28 | 직접 |
| 3 | Lecture 02/Lecture 02 _ Web Page Components and Rendering Principles.pdf | 54 | 직접 |
| 4 | Lecture 02/Lecture02 _ 웹 페이지의 구성 요소와 렌더링 원리.pdf | 54 | 직접 |
| 5 | Lecture 03/Lecture03 _ JavaScript _ TypeScript Basics.pdf | 50 | 직접 |
| 6 | Lecture 03/Lecture03 _ JavaScript _ TypeScript 기초.pdf | 50 | 직접 |
| 7 | Lecture 04/Lecture04 _ React Fundamentals.pdf | 24 | 직접 |
| 8 | Lecture 04/Lecture04 _ React 기초.pdf | 24 | 직접 |
| 9 | Lecture 04/Lecture04 _ Web Service Planning Fundamentals.pdf | 19 | 직접 |
| 10 | Lecture 04/Lecture04 _ 웹 서비스 설계 기초.pdf | 19 | 직접 |
| 11 | Lecture 05/Lecture05_React Framework의 이해.pdf | 65 | 직접 |
| 12 | Lecture 05/Lecture05_Understanding the React Framework.pdf | 65 | 직접 |
| 13 | Lecture 06/Lecture 06 _ Node.js Express 프레임워크를 이용한 웹 서버 개발.pdf | 27 | 직접 |
| 14 | Lecture 06/Lecture 06 _ Web Server Development Using the Node.js Express Framework.pdf | 27 | 직접 |
| 15 | Lecture 07/Lecture 07 _ Database Design with PostgreSQL and Supabase.pdf | 56 | 직접 |
| 16 | Lecture 07/Lecture 07 _ 데이터베이스 설계와 PostgreSQL · Supabase.pdf | 56 | 직접 |
| 17 | Lecture 08/Lecture 08 _ Web Service Authentication and Operations.pdf | 44 | 직접 |
| 18 | Lecture 08/Lecture 08 _ 웹 서비스 인증과 운영.pdf | 44 | 직접 |
| 19 | Lecture 09/Lecture 09 _ The Evolution of AI and Web Development with Agents.pdf | 49 | 직접 |
| 20 | Lecture 09/Lecture 09 _ 인공지능의 발전과 에이전트를 활용한 웹 개발.pdf | 49 | 직접 |
| 21 | 사이트 PDF (12-11)/01 웹서비스 개발 개요.pdf | 28 | 대조(2번과, 차이 2곳 — 아래) |
| 22 | 사이트 PDF (12-11)/02 웹 페이지의 구성 요소와 렌더링 원리.pdf | 54 | 대조(4번과, 코드 괄호 · 줄바꿈만 다름) |
| 23 | 사이트 PDF (12-11)/03 JavaScript TypeScript 기초.pdf | 50 | 대조(6번과 단어 단위 동일) |
| 24 | 사이트 PDF (12-11)/04-1 React 기초.pdf | 24 | 대조(8번과 단어 단위 동일) |
| 25 | 사이트 PDF (12-11)/04-2 웹 서비스 설계 기초.pdf | 19 | 대조(10번과 바이트 동일) |
| 26 | 사이트 PDF (12-11)/05 React Framework의 이해.pdf | 65 | 대조(11번과 단어 단위 동일) |
| 27 | 사이트 PDF (12-11)/06 Node.js Express 웹 서버 개발.pdf | 27 | 직접 · 13번과 바이트 동일 |
| 28 | 사이트 PDF (12-11)/07 데이터베이스 설계와 PostgreSQL Supabase.pdf | 56 | 직접 · 16번과 바이트 동일 |
| 29 | 사이트 PDF (12-11)/07-0 6주차 실습 리뷰 Foodmap API.pdf | 9 | 직접 (이 판본뿐) |
| 30 | 사이트 PDF (12-11)/08 웹 서비스 인증과 운영.pdf | 44 | 대조(18번과 바이트 동일) |
| 31 | 사이트 PDF (12-11)/08-0 7주차 실습 리뷰 DB 영구 저장.pdf | 16 | 직접 (이 판본뿐) |
| 32 | 사이트 PDF (12-11)/09 인공지능의 발전과 에이전트를 활용한 웹 개발.pdf | 49 | 직접 · 20번과 단어 단위 동일 |
| 33 | 사이트 PDF (12-11)/10 AI 시대의 웹 서비스 보안.pdf | 20 | 직접 (이 판본뿐) |
| 34 | 사이트 PDF (12-11)/10-0 AI 모델 평가 지침과 스킬.pdf | 12 | 직접 (이 판본뿐) |
| 35 | 사이트 PDF (12-11)/11 도메인 검색 최적화 분석 AI 연동 수익화.pdf | 38 | 직접 (이 판본뿐) |
| 36 | 사이트 PDF (12-11)/기말고사 시험계획.pdf | 1 | 직접 |

### 판본 차이 (내용이 다른 곳만)

- **1주차 사이트판(21)**: 주차표 2회차 제목이 "웹 페이지의 구성 요소와 렌더링 원리"(강의판은 "HTML / CSS / JS / Web 기본"), 슬라이드 제목 "웹서비스의 정의"(강의판 "웹서비스란 무엇인가?").
- **1주차 영문판(1)**: 머리말이 "Fall 2025"(다른 영문판은 Fall 2026). 한글판에 있는 "DNS 조회 예시(2026.09.04)" 줄이 없다.
- **5주차 영문판 · 7주차 영문판 등**: 예제 문자열과 식당 이름만 번역(아주식당 → Ajou Diner). 의미 차이 없음.
- **번호 표기**: 6주차 실습 리뷰는 "LECTURE 07", 7주차 실습 리뷰는 "LECTURE 08"로 강의 번호가 한 칸 밀려 있다.
- **10 · 10-0 · 11주차와 실습 리뷰 2개**는 사이트판만 있고 영문판이 없다.

## 6. 못 읽은 것

- **못 연 파일은 없다.** 36개 모두 글자로 읽었다.
- **슬라이드 안 그림의 정보**는 글로 나오지 않아 반영하지 못했다: 1주차 브라우저 점유율 차트 수치, 2주차 390px/820px 비교 화면 · Core Web Vitals 그림 · 렌더링 도식, 3주차 계산기 실행 화면(50쪽), 4-1주차 "React를 사용하는 서비스" 아이콘(8쪽) · Hello React 화면(24쪽), 4-2주차 와이어프레임(15쪽) · 원페이저 예시 그림(17~18쪽), 5주차 실행 결과 화면, 6주차 MVCS 적용 사례 그림(19쪽), 7주차 DB 순위 차트(8쪽) · 로고(37 · 46쪽), 9주차 힌튼 사진 · AlexNet · 신경망 도식(18~19쪽 근처).
- **8주차 한글판 26쪽 역할 표**는 글자 추출 때 칸이 밀려 영문판(17번)으로 읽었다.
- 강의노트 폴더 밖 자료(교수님 구두 설명, 수업 사이트의 PRD 보충 자료, 기말 최종보고서 템플릿)는 범위 밖이다. **최종보고서 템플릿은 PDF에 없다** — 시험장에서 받는다.

## 7. 시험 · 마감 (36번 · 1번 PDF에서)

- **기말고사 = 프로젝트 최종보고서 작성.** 두 회차 중 하나: 12/14(월) 19:30–20:30 또는 12/21(월) 16:30–17:30. 시험장에서 1시간, 현장 답안지에 템플릿대로 쓴다. 이 문서의 1 · 3 · 4절이 보고서 뼈대로 쓸 만하다.
- **기말 발표 영상 마감 12/14** — YouTube 영상 · 결과 사이트 링크 · 깃허브 저장소 링크 제출(1주차 강의).
