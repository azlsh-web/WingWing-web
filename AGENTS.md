# AGENTS.md — 모든 에이전트 공통 규칙

WingWing은 대학 수업부터 시험 직전 단권화, 문제 풀이까지 책임지는 학습 플랫폼이다 (React + TypeScript 화면 · Express 서버 `server/` · Supabase).
이 파일은 Codex가 자동으로 읽고, `CLAUDE.md`와 `GEMINI.md`가 불러온다.

## 너는 누구인가

Orca가 너를 띄울 때 프롬프트에 **세션 ID**(예: `C2`)를 준다. 너는 그 세션 하나만 맡는다.

| 접두사 | 에이전트 | 역할 |
|---|---|---|
| `L` | Claude Lead | 수석 아키텍트 · 프로젝트 리더. 계약·공용 문서·병합·통합 |
| `G` | Gemini | 학습 설계 · 프롬프트 · 골든 데이터 |
| `C` | ChatGPT (Codex) | UX · 화면 구현 |
| `D` | Claude Dev | 코어 로직 · 백엔드 · 파이프라인 |

세션 ID가 없으면 작업을 시작하지 말고 사용자에게 물어본다.

역할은 접두사(세션 브리프)가 정하고, 어느 에이전트가 맡는지는 바뀔 수 있다. 예: Gemini 사용량 한도로 Wave 1의 G1·G2는 Codex가 맡았다. 다른 에이전트가 G 세션을 맡으면 `GEMINI.md`의 규칙도 함께 따른다.

## 시작할 때 읽는 순서

1. 이 파일
2. `docs/ARCHITECTURE.md` — 폴더·데이터 흐름 지도 (옛 `WORKPLAN` 등은 `docs/archive/`)
3. Lead가 준 세션 브리프와 그 "읽을 것"
4. `src/types/schema.ts` — 데이터의 기준
5. API·폼·업로드·패키지·DB 함수를 건드리면 `docs/SECURITY.md`
6. 서버 주소를 건드리면 `docs/API.md`, 표·칸을 건드리면 `docs/ERD.md`, 로그인·권한이면 `docs/AUTH.md`

## 반드시 지킬 것

1. **네 브리프의 "소유" 경로만 고친다.** 나머지는 읽기만 한다.
2. **공용 문서는 고치지 않는다:** `PROJECT_SPEC.md`, `HANDOFF_LOG.md`, `docs/**`, `src/types/schema.ts`, `package.json`, lockfile, 설정 파일, `src/app/**`, `src/data/port.ts`. 바꿔야 할 이유가 있으면 `handoff/<세션ID>.md`에 `제안:`으로 적는다.
3. **의존성을 추가하지 않는다.** 필요하면 `제안:`.
4. **다른 feature 폴더를 import하지 않는다.** 같은 feature 안의 하위 폴더(예: `subject/notes`·`quiz`·`magic`)끼리는 된다. 공용 후보는 자기 폴더에 두고 `제안:`. 화면 props 계약은 `src/app/contracts.ts`.
5. **자기 브랜치에만 커밋한다.** 병합·리베이스·push는 하지 않는다.
6. **브리프 범위를 넘지 않는다.** 아이디어는 `제안:`으로.
7. 아첨하지 않는다. 브리프나 계약이 틀렸다고 생각하면 이유와 대안을 `제안:`에 적는다.

## 데이터 원칙 (schema.ts 머리말 요약)

- id는 앱이 발급하는 UUID. AI는 id를 만들지 않고 새 노드에 `new_1` 같은 임시 id만 쓴다.
- 콘텐츠와 사용자 기록을 섞지 않는다. 풀이는 시도마다 한 줄씩 쌓는다.
- 숙련도·오답노트·통계는 저장하지 않고 계산한다.
- 본문은 마크다운만. HTML은 렌더링하지 않는다. 그림은 `![설명](fig:key)`, 형광펜은 `==텍스트==`.
- 기록이 달린 문제는 지우지 않고 `retired: true`.

## 코드 규칙

- TypeScript strict. `any` 금지.
- UI는 데이터를 `useData()`(`src/data/DataProvider.tsx`)로만 다룬다. Supabase를 직접 부르지 않는다.
- 파싱·검증·병합·숙련도 계산은 `src/core`의 함수를 쓴다. 다시 구현하지 않는다.
- 클릭할 수 있는 것은 `<button>`. 키보드로 조작할 수 있게 한다.
- 장·절·단원을 체크로 고르는 곳은 모두 `TreeCheck`(`src/ui`)를 쓴다. 위를 고르면 아래 전체, 아래를 빼면 위가 풀린다. 따로 만들지 않는다.
- 화면 문구와 주석은 한국어. 주석은 "왜"를 짧게.
- 스타일은 컴포넌트 옆 같은 이름의 `.css`, 색·간격은 `src/ui/tokens.css`의 변수만.
- 스크롤바는 화면마다 꾸미지 않는다. 마우스를 스크롤바 자리에 갖다 댈 때만 보이게 전역으로 처리돼 있다(`tokens.css` + `src/ui/scrollbars.ts`). `scrollbar-color`·`::-webkit-scrollbar`를 따로 쓰지 않는다.
- 데이터를 기다리는 자리는 "불러오는 중…" 글자 대신 스켈레톤(`src/ui`의 `Loading` · `Skel` · `SkelLines` · `SkelRows`)으로 실제 화면 모양을 그린다. 혜성 테두리 효과·숨긴 안내는 부품에 들어 있다. 지킴이: `src/ui/skeleton.test.ts`.

## 명령

```bash
npm install        # 처음 한 번
npm run dev        # 개발 서버 (기본 mock 데이터)
npm test           # vitest
npm run lint
npm run build      # 타입 검사 포함
npm run e2e        # Playwright (PC·폰, mock 데이터)
cd server && npm test   # 서버 jest + SQL(PGlite)
npm run security:check  # (루트에서) npm audit + 보안 지킴이
```

## 스킬 · 도구

- 스킬은 `.claude/skills/`에 있다. 화면 규칙 점검(`ww-check`)과 서버 주소·권한 점검(`ww-route-check`)은 Codex·Gemini도 쓰도록 `.agents/skills/`에 입구를 뒀다(본문·스크립트는 `.claude/skills/` 한 벌). 병합·DB 적용·설계 지도·과목 만들기 스킬은 Lead만 쓴다.
- MCP(에이전트가 바깥 도구에 붙는 공통 약속)는 **쓰는 쪽으로만** 쓴다: Claude 앱이 붙여 주는 브라우저 미리보기·터미널·artifact 도구를 스킬이 부른다(`ww-check` 화면 확인, `ww-migrate` db push, `ww-board` 설계 지도). 저장소에 MCP 설정 파일(`.mcp.json`)은 없고, WingWing을 MCP 서버로 만드는 것은 계획뿐이다(`BACKLOG.md` 2026-11-16).
- 비밀 파일(`.env*`)은 읽지 않는다. 글로 한 부탁이라 도구 설정으로도 막는다: Gemini는 `.geminiignore`, git은 `.gitignore`.

## 보안 (5원칙 — 자세히는 `docs/SECURITY.md`)

보안 코드는 기능마다 새로 짜지 않는다. 아래 공용 부품을 붙인다. 지킴이 테스트(`server/tests/security-rules.test.ts`)와 CI가 어긴 것을 잡는다.

1. **SQL 인젝션:** 입력은 서버에서 `server/src/utils/input.ts`로 검사한다. 쿼리는 supabase-js 메서드로만 만들고, `.or()`·`.filter()`에 값을 이어 붙이지 않는다(`utils/filters.ts`의 `orEq`). DB 함수의 동적 SQL은 `format(%I/%L)`·`using`만 쓴다.
2. **무차별 대입:** 로그인은 구글(아주대)만 쓴다. 이메일·비밀번호 로그인을 다시 만들지 않는다. 민감한 경로에는 `security.middleware.ts`의 `limits.upload`·`limits.request`·`limits.save`를 붙인다.
3. **비밀번호:** 우리 DB와 서버에 비밀번호 칸·해싱 코드를 만들지 않는다(Supabase Auth가 bcrypt로 관리). 요청 본문·토큰·비밀번호를 로그에 찍지 않는다.
4. **업로드:** 브라우저에서는 `checkUpload`(`src/core`), 서버에서는 행 저장 전에 `verifyUploaded`를 부른다. 허용 표 `UPLOAD_RULES`는 브라우저와 서버가 같아야 한다. SVG·실행 파일은 받지 않는다.
5. **의존성:** 패키지를 추가·업데이트하거나 커밋·배포하기 전에 `npm run security:check`를 돌린다(npm audit + 지킴이). CI는 매주 월요일에도 돈다.

새 API·폼·업로드·패키지·DB 함수를 만들면 `docs/SECURITY.md`의 **새 기능 체크리스트**를 따른다. 끝 보고에는 보안에 관련된 변경을 한 줄로 적는다(없으면 "보안 영향 없음").

## 끝낼 때

1. 브리프의 완료 기준을 직접 확인한다. 바뀐 곳에 맞는 검사만 한다 — 셋을 매번 다 돌리지 않는다.
   - 화면을 바꿨으면 화면 확인(`ww-check`), `src/core`·로직을 바꿨으면 `npm test`, 서버 주소·권한을 바꿨으면 `ww-route-check`.
   - `npm run build`(타입 검사)는 커밋 직전에 한 번.
   - API·업로드·패키지·migration을 바꿨으면 `npm run security:check`도 커밋 직전에 한 번.
2. **Orca가 띄운 워커 세션만** `handoff/<세션ID>.md`를 쓴다. 사용자와 직접 일하는 Lead는 커밋 메시지와 끝 보고로 대신한다:
   ```
   # <세션ID> <제목>
   ## 한 일
   ## 완료 기준 — 통과/미통과, 확인 방법
   ## 남은 일
   ## 제안:
   ```
3. 자기 브랜치에 커밋한다. 메시지 첫 줄: `[<세션ID>] 한 줄 요약`
4. **Orca 워커 세션만** Orca 상태를 바꾼다(공용 폴더 채팅이 바꾸면 폴더 전체가 끝난 것처럼 보인다):
   ```bash
   orca worktree set --worktree active --workspace-status in-review --comment "<한 줄 요약>" --json
   ```
   막혔으면 `--comment "막힘: <이유>" --unread`로 사람을 부르고 멈춘다.
