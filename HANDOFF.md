# Lead 인수인계 (2026-11-12 밤, 최종 갱신 2026-11-13)

> **🪄 마술봉(모두가 자기 과목을 만드는 기능) 이어받기 (2026-11-16): 먼저 [`handoff/L3-magic-v2.md`](handoff/L3-magic-v2.md)를 끝까지 읽는다.** 만든 것·지금 상태·검증 기록·다음 순서(생명과학 리허설)·열린 문제가 다 있다. 아래 내용은 그 전 기록이다.

> **지금 상태 한 줄 (2026-11-15 밤):** 생명과학 7·8장 공개, 오픈소스SW입문 1~3장 + 새 수업 3개(11/6·11/11·11/13) 펫쌤·강조·문제 반영(Gemini, `make_zip` 버튼 하나 흐름). 과목 화면은 📒 버튼 하나로 개념 ↔ 오답노트(PC는 🏠 바로 오른쪽, 숫자 없음), 풀이 화면(C6)·풀이 기록(D6)·간식(C5) 병합 끝, 남은 worktree에 안 넣은 커밋 없음. 결정은 `DECISIONS.md`, 과목 만들기 절차·교훈은 `docs/WORKFLOW.md`.

> **한 장짜리 기준 지도: https://claude.ai/artifact/MFTXTBvgUN6CkZhmDqWcVk** (왜·화면·데이터·흐름·코드·결정·문서 전부). 글 버전은 `PROJECT_SPEC.md`·`docs/ARCHITECTURE.md`.
> 다른 Claude 계정이 이어받을 때 **이 파일부터 끝까지** 읽는다. 사용자는 Lead(세션 ID `L…`)하고만 대화한다. 답은 항상 한국어.
> 그다음 `AGENTS.md`, `CLAUDE.md`를 읽는다.

## 0. 사용자와 일하는 규칙 (꼭 지킬 것)

- **한국어**, 쉬운 말. "꾸러미" 같은 지어낸 말 대신 zip·프롬프트 같은 직관적인 말을 쓴다.
- 결정·확인은 **선택지 질문 도구(AskUserQuestion)**로 묻는다. 추천안을 맨 앞에 두고 "(추천)"을 붙인다.
- **할 일은 글 목록으로 보여 주지 않는다.** "오늘 할 일", "다음: ○○" 같은 줄 대신 달력 칸 상태나 🪄 버튼 배지 같은 UI로 보여 준다(사용자가 여러 번 화냄).
- 화면 검토는 피그마식 **보드**(여러 장면 + 데이터 흐름, Artifact)로 보여 준다.
- 비밀값(키·비밀번호·OAuth 시크릿)은 **사용자가 직접 입력**한다. 채팅에 받지 않는다. `.env*`는 git 제외.
- DB에서 지우는 일(DROP 등)은 명시적 허락 없이 하지 않는다. 쓰지 않는 표·칸은 남긴다.
- main에 push하면 Vercel이 자동 배포한다(https://wingwing-web.vercel.app). push는 허락돼 있다.
- 사용자는 **웹개발 수업(실전웹서비스개발)에서 배운 그대로** 만들기를 원한다. 기준은 수업 실습 저장소다(아래 2절).

## 1. 지금 큰 방향 (2026-11-12 확정)

사용자의 시험이 약 1달 뒤(2026-12 중순)라서 **자기 사이트로 공부를 당장 시작**해야 한다.

1. **생명과학부터** 만들어 친구가 로그인해서 볼 수 있게 한다. 그다음 오픈소스SW입문. 두 과목은 **전체**를 만든다. 시험 날짜는 D-day 표시용이고, 공부 범위는 학습 화면 목차에서 고른다.
2. 진짜 목표는 **과목 만드는 과정을 체계화한 모델**이다.
   - 무엇이든 만들고 배치하는 일은 **같은 과정**으로 한다: zip(지시서 + 자료) → AI → 결과 zip → 검사 → 반영.
   - 나중에 친구들이 각자 AI에 zip을 넘기는 방식을 확정할 수 있게, **실행 기록(데이터)을 쌓는다**.
   - 지금은 Claude Code가 그 "AI" 역할을 한다. 단, 지시서만 보고 한다.
3. 만드는 것은 **3가지**.
   - ① **뼈대**: 목차 + 개념 항목. 항목 하나가 블록 하나이고, 출처 쪽이 붙는다.
   - ② **펫쌤 설명 = 듣기 설명**: 브릿지 포함. 항목 아래 보이고 🎧가 읽는다. 만들 때는 **수업 전사본만** 참고한다.
   - ③ **문제**: OX·3지·5지로 개념을 빠짐없이 묻는다. 기출이 있으면 출제 경향을 반영한다. 선지마다 오답 해설과 다시 볼 항목을 단다.
4. **학습 화면**
   - **2열** = AI가 정리한 필기(충실히 들은 학생이 강의노트·교재로 목차 순서대로 정리한 것) + 펫쌤 설명
   - **3열** = 포스트잇(내 생각)
   - 펜으로 밑줄을 긋고, 이해한 뒤 문제를 푼다. 원본 쪽은 출처를 눌렀을 때 띄운다.
   - 포스트잇 질문에 AI가 답하는 기능은 **나중에**.
5. **자료는 로컬에 정갈하게 배치돼 있다는 가정**이다.
   - 위치: `C:\Univ\2026\3-1_26-2\Class\practical-web-service-development\WingWing\<과목>\BaseData\<종류>\`
   - 생명과학 종류: 교재/교재.pdf, 강의노트, 강의녹음(m4a·전사 txt), 노션필기, 소스(장끝문제·퀴즈캡쳐), 참고자료 등
   - 같은 폴더에 예전 자동화 엔진 `_engine`(T1~T6), `_prompts`, `인수인계.md`가 있다(옛 Firebase 사이트용). 참고만 한다.
   - **1차 가공부터 새로** 한다(예전 OCR·ProcessedData는 재사용하지 않는다).
6. 사이트 🪄의 ChatGPT zip 왕복(모두가 자기 과목을 만드는 흐름)은 **나중에**.

설계 결정의 자세한 기록은 아래 보드에 있다(Artifact, 사용자 계정에서 열림).
- 데이터 지도(노드 구조): https://claude.ai/artifact/8peNgUXFxcYdQjfjWUF3QQ
- 단권화 보드(화면 흐름, 일부는 옛 결정): https://claude.ai/artifact/AdkSJ1qv2RVwuqhUrXR2Jh
- 설계 지도(1단계 과목·수업·시험): https://claude.ai/artifact/GAThygKQtafDa5mcvy722Q

## 2. 로그인·권한 (D1 작업, 거의 끝)

- 담당: Orca 워커 **D1** (Claude Dev).
  - worktree: `C:\Users\azlsh\orca\workspaces\WingWing-web\d1-auth`
  - 브랜치: `azlsh-web/d1-auth`
  - dispatch `ctx_d75bf405d6b1`, run `run_90483955a0a0`
- 수업 실습 저장소를 그대로 따른다.
  - https://github.com/ajou-hyunseok-oh/pwd-week8-server
  - https://github.com/ajou-hyunseok-oh/pwd-week8-client
  - pwd-week7
  - 강의노트 원문: https://ajou-hyunseok-oh.github.io/pwd-2026-2/ (로컬 PDF: `C:\Univ\2026\3-1_26-2\Class\practical-web-service-development\강의노트`)
- **구조**
  - `server/`(Express, TypeScript)
  - Supabase Auth: 구글 + 이메일
  - `profiles`: user_type `user|admin`, is_active
  - 열람 신청 `access_requests`: 실습의 submissions와 같은 구조(pending/approved/rejected, reviewed_by/at)
  - 승인 RPC: 한 트랜잭션, 중복 요청이면 같은 결과
  - 미들웨어: `isAuthenticated → requireApproved → requireAdmin`, 401/403
  - **Express가 모든 DB 요청을 secret 키로** 한다. 브라우저는 로그인만 한다.
  - 문서: `server/README.md`, `docs/AUTH.md`(실습과 다른 점 표 포함)
- **사용자가 한 설정**
  - Google Cloud 프로젝트 `wingwing-514511`(학교 조직), 동의 화면 **내부**: ajou.ac.kr 계정만 구글 로그인, 나머지는 이메일 가입
  - OAuth 클라이언트 `WingWing Web`(원본 127.0.0.1:5173 · wingwing-web.vercel.app, 리디렉션은 Supabase 콜백)
  - Supabase Google 공급자 켬
  - Redirect URLs에 `http://127.0.0.1:5173/auth/callback` 추가 요청함(확인은 로그인 시험으로)
  - `d1-auth/server/.env` 채움(형식 확인함)
- **확인됨**: `db:check`, `auth:check`, `test:live` 전부 통과. 401→403→승인→읽기 왕복 성공, 남은 시험 데이터 0.
- **✅ 끝남 (2026-11-13)**
  - azlsh@ajou.ac.kr = admin(change-user-type)
  - admin_writes, browser_lockdown(`20261112060000`) 원격에 올라감. 공개 키로 표를 직접 읽으면 401 확인
  - D1 브랜치는 main에 병합됨(커밋 5280791, 7dbb91a)
  - Render `wingwing-api`: https://wingwing-api.onrender.com, `/health` 200, CORS = vercel 주소
  - Vercel 환경변수: `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=https://wingwing-api.onrender.com`(Config 타입)
  - 라이브 시크릿 창에서 구글 로그인 → "이상혁 · 관리자" 확인
  - Supabase Anonymous sign-ins **꺼짐**(설정 확인)
  - D1 워커는 worker_done(작업 끝)
  - 남은 제안은 `handoff/D1.md`: 열람자 버튼 숨기기, port.ts 노트 메서드
  - 익명 계정 약 111개가 남아 있다(옛 방식·시험이 만든 것, 권한 없음). 정리는 사용자가 원할 때만.
  - DB 권한을 바꾸는 `supabase db push`는 Claude 자동 권한 검사에서 막힌다. 사용자가 터미널에서 직접 `npx supabase db push --remote --yes`를 실행한다(`--linked`는 곧 없어질 이름).
- **(기록) 그때 멈춘 곳**
  - D1이 로컬 서버(3000)와 화면(http://127.0.0.1:5173)을 띄워 두었다.
  - 사용자가 **azlsh@ajou.ac.kr로 구글 로그인**하기를 기다린다.
  - D1의 질문 메시지 `msg_9112e940dfe1`에 아직 답하지 않았다. 사용자가 "로그인했어"라고 하면 그 메시지에 답한다:
    `orca orchestration reply --id msg_9112e940dfe1 --body "..."`
- **남은 순서**
  1. 사용자 로그인 → profiles 행 확인 → **실행 전에 사용자에게 묻고** `npm run change-user-type -- azlsh@ajou.ac.kr admin`
  2. `supabase/pending/20261112010000_admin_writes.sql`(관리자만 쓰기)을 migrations로 옮겨 올린다
  3. D1 브랜치를 main에 병합(Lead가 한다)
  4. 사용자에게 **Render 가입·Blueprint(render.yaml)·키 입력**, **Vercel 환경변수**(`VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=<Render 주소>`)를 단계별로 안내 → 배포
  5. 라이브에서 로그인·읽기 확인 뒤
     - `supabase/pending/20261112030000_browser_lockdown.sql`을 올린다
     - 사용자에게 Supabase **Anonymous sign-ins 끄기**를 부탁한다(먼저 끄면 지금 사이트가 멈춤)
- 기존 DB의 과목 4개(🧪 체험·오픈소스·빈 생명과학·알고리즘, 모두 익명 계정 소유)는 **옮기지도 지우지도 않는다**. 사용자는 새로 만든다.
- 8주차 과제와 충돌 주의
  - 과제는 별도 Supabase(FoodMap)·구글 프로젝트·Render 서비스다.
  - Supabase 무료는 활성 프로젝트 2개까지다.
  - 로컬 포트(5173/3000)가 같으니 동시에 띄우지 않는다.

## 3. 생명과학 만들기 (7·8장 끝, 2026-11-13 — 절차는 docs/WORKFLOW.md)

데이터 구조 확정안 — **schema v2로 반영됨(6절)**. `concept` 블록 하나가 항목 하나다:
- 개념은 **항목(▸) 하나 = 블록 하나**.
  - 리비전에 `sources`(출처: 자료·쪽)
  - 블록에 `anchorBlockId`(펫쌤 설명·포스트잇이 어느 항목에 붙는지)
- 펫쌤 설명은 덮어쓰기가 아니라 **따로 붙는 블록**(설명/강조 + 수업 날짜).
- 장 노드에 원본 범위(교재 쪽·강의노트 주차). 전사본→장은 날짜→그 주 강의노트→장으로 계산하고 고칠 수 있다.
- Quiz에 `blockIds`(묻는 항목), 선지에 `reviewBlockId`(다시 볼 항목). "개념 N개 중 M개 문제 있음"을 계산한다.
- `Material.appliedThrough`는 안 쓴다. 단계 진행은 계산한다. 시험 범위 자동 = 시험 전에 **수업한** 장.

할 일:
1. 워크플로 모델 문서와 도구를 만든다(예: `docs/WORKFLOW.md`, `tools/workflow/`).
   - 단계: 0 자료 배치 규칙 → 1 1차 가공(파일 종류별) → 2 뼈대 → 3 펫쌤 설명 → 4 문제. 단계마다 zip 지시서, 결과 형식, 검사기, 반영, **실행 기록**(시간·크기·오류·고친 점)을 둔다.
2. 스키마를 바꾼 뒤(마이그레이션) 생명과학 1장으로 절차를 다듬고, 나머지 장에 그대로 돌린다.
3. 생명과학을 관리자 계정으로 만들고 **published 켜기** → 친구가 열람 신청 → 승인.
4. 학습 화면을 2열 필기 / 3열 포스트잇으로 바꾼다.

## 4. 오늘 앞부분에 고친 것 (main에 배포됨)

- 커밋 `49a38ac`
  - 과목 만들기 전 수업도 전사본 넣기·재촉
  - 🪄에 🎙 수업 전사본 칸(날짜별 넣기, 여러 파일은 파일 이름 날짜로)
  - 45MB 넘는 PDF는 쪽 범위 조각으로 저장(`materials.file_parts`, pdf-lib)하고, zip에는 이번 쪽만 잘라 담기
- 그 전 커밋 `cfe132f`, `4d1806f`: 1단계(학기·달력·과목 카드·DayPanel·듣기 속도·문제집)

## 5. 기억(memory) 위치

이전 계정의 기억 파일(같은 내용을 더 자세히):
`C:\Users\azlsh\AppData\Roaming\orca\claude-profiles\77552540-0462-48e6-94a4-66f539793042\home\projects\C--Dev-Web-WingWing-web\memory\`
— `MEMORY.md`부터 읽는다. 특히 다음 파일들:
- `exam-sprint-plan.md`
- `design-review-decisions.md`
- `todo-as-ui-not-text.md`
- `plain-words.md`
- `ask-with-question-tool.md`
- `board-first-review.md`
- `supabase-project.md`
- `deployment.md`

## 6. 리팩토링 (L3, 2026-11-13, 끝)

사용자 결정: 생명과학보다 먼저 파일을 정리해 아키텍처를 다시 잡는다. 범위는 보드의 1~5 전부, Lead가 직접, 옛 문서는 archive로.
- 보드: https://claude.ai/artifact/MFTXTBvgUN6CkZhmDqWcVk · 지도 문서: `docs/ARCHITECTURE.md`
- 예전 계정의 보드(8peNg…, AdkSJ…, GAThy…)는 이 계정에서 안 열릴 수 있다 → 결정은 5절 기억 파일 기록을 따른다.
- **한 일**
  - 옛 문서(WORKPLAN·ARCHITECTURE_REVIEW·USER_FLOW·PROMPTS·DATA_DESIGN, gemini 기획, DATA_DESIGN.pdf) → `docs/archive/`
  - 지움: 브라우저가 DB에 직접 붙던 `src/data/supabase`(잠금 뒤 죽은 길), 옛 iframe 보드 도구(`board.html`, `src/board`). 데이터 소스는 `api | mock` 둘뿐(`VITE_DATA_SOURCE=supabase`면 mock으로 뜬다)
  - 과목 화면 `features/study` → `features/subject/{notes,quiz,magic}`, 사이트 AI 왕복 `core/textFormat·prompt` → `core/roundtrip/`
  - schema v2 + `supabase/migrations/20261113000000_content_v2.sql`(칸 추가만, `apply_plan`이 새 칸도 넣음, 고친 리비전은 출처 이어받음)
  - `core/content.ts`(항목·펫쌤 설명 묶기, 개념 N개 중 M개), 학습 화면이 v2 단원을 [항목 → 🐾 펫쌤 설명 → 출처 쪽 버튼]으로 그림, 🎧는 펫쌤 설명을 읽음. v1 옛 단원은 그대로
  - mock 시드에 v2 샘플 "9장 오픈소스 라이선스", 서버 `tests/migrations.postgres.ts`(모든 마이그레이션을 PGlite에 올려 v2 왕복 확인)
- DB: 사용자가 `npx supabase db push --remote --yes`로 올림 — `migration list --remote`에서 20261113000000 확인
- 문서: 보드들을 지도 하나로 합침(위 링크). `PROJECT_SPEC.md`를 v2로 새로 쓰고 v1은 `docs/archive/`, `docs/AUTH.md` 마이그레이션 상태 갱신
- **다음(3절)**: `tools/workflow/` + `docs/WORKFLOW.md`(지시서 zip·결과 형식·검사기·실행 기록), 결과를 `apply_plan` 모양(ApplyPlan v2)으로 만들어 관리자 API로 반영하는 스크립트(`server/scripts/`), 생명과학 1장부터
- **남은 정리 후보**: 사이트 🪄 왕복(`core/roundtrip`)은 아직 v1 블록(bridge·concept·speech)을 만든다 — 친구들이 자기 과목을 만드는 단계에서 v2로. `docs/ORCA_SETUP.md`·`prompts/`는 손대지 않음
