# WingWing 구조 지도

> 2026-11-30 기준(UI 재설계 1~6단계 · 빛 펜 · 셀로판지 · ▶ 이어서 뒤, Codex 세션들의 시험지 · 왼쪽 줄 · 📒 · 펜툴 개편 뒤, 커밋 `d899575`). 그림으로 본 기준 지도(와이어프레임·장면 판 포함): https://claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b
> 데이터의 기준은 [`src/types/schema.ts`](../src/types/schema.ts) v2. 로그인·권한은 [`AUTH.md`](AUTH.md), 서버는 [`server/README.md`](../server/README.md), 결정은 [`DECISIONS.md`](../DECISIONS.md).
> 옛 문서(Wave 1 분업표, 아키텍처 검토, 사용자 흐름 v1, 프롬프트 설계, 데이터 설계)는 [`archive/`](archive/)에 있다. 지금 구조와 다르다.

## 1. 폴더

```
src/
  app/                 셸·라우팅(App.tsx), 화면 props 계약(contracts.ts), 과목 밖 화면 틀(AppFrame: 왼쪽 줄 🏠 · ⚙)  — Lead
  components/ pages/ contexts/ services/ config/ utils/ types/auth.ts
                       로그인·관리자 화면(#/admin: 공개 신청 · 공개 과목 · 신고 · 사람). 8주차 실습 client 구조 그대로
  core/                순수 계산. UI는 core/index.ts에서만 가져온다
    tree · position · hash · mastery · insights · term · clock
    content.ts         v2 묶기: 단원 블록 → 항목 + 펫쌤 설명 + 포스트잇
    solve.ts           풀이 묶기(solve_id) · O△X · 묶음(안 푼·X·★)
    workflow/          zip 규칙·검사기 (사이트 🪄와 tools/workflow가 같이 씀)
    roundtrip/         옛 사이트 왕복 v1 — 시험 뒤 걷어낸다
  data/
    port.ts            DataPort — 과목 데이터가 UI에 닿는 유일한 길                     — Lead
    DataProvider.tsx   useData() 훅. VITE_DATA_SOURCE = api | mock
    http/              api: Express로 (httpPort), 행 변환, 스냅숏 변환, viewAs(👁 이 사람으로 보기)
    mock/              mock: 브라우저 IndexedDB, 로그인 없음. 장면 판 캡처용 · 로그인 전 둘러보기의 샘플 과목(메모리)
  features/
    home/              학기 ‹ ›(맨 위 작은 흐린 글자) · 과목 카드(PC 가로 한 줄, 폰 세로 목록)
                       SubjectCard = 내 과목 ✎ → 관리 판 팝업(🪄 · 정보 · 공개 신청 · 펜툴 · 순서 · 🗑 + 달력 · DayPanel)
                       AddSubject = ＋ 과목 추가 → 새 과목 만들기 · 🔍 공개 과목 담기
    subject/           과목 화면 조립(index.tsx), Rail(PC 왼쪽 줄 ⌂ | 개념 · 문제집 · 🎮 | ☰ · ⚙ / 폰 아래 막대 ☰ · 개념 · 문제집 · 🎮, 과목 밖 줄 ShellRail ⌂ · ⚙), 그림(images.tsx), subject.css · phone.css
      notes/           Toc(☰ 목차 판) · Reading(개념 박스 · 펫쌤 설명) · NoteBoard · Postits · noteTap(포스트잇 누르기 판정)
                       PenTool(펜툴 도구줄 · 끌어 칠하기, 계산은 pen.ts) · Listen(🎧 개념 칸 오른쪽 아래) · Edit(✏️ 고치기)
                       readingScroll(지금 보는 단원 · 순간이동 자리 계산)
                       scrollKeeper(스크롤 자리 지킴이) · PetMenu(⚙ 설정 판)
      quiz/            Workbook(문제집: 개념과 같은 목차 순서 · 맨 위 유형 · 문제집 · 상태 거르기, workbookOrder) · QuizCard(목록 안 문항 카드)
                       OneByOne(⚙ 문제 풀기 = 한 문제씩: 진행률 · 펫쌤 진행도 · 간식 · 단원 넘김, oneByOne)
                       books(문제집 = 작성자 + quizzes.book, "WingWing I · II")
                       MyQuizMaker(＋ 내 문제) · useSaveQuizAttempt(카드에서 고른 답 저장)
      cello/           빈칸 = 셀로판지 판: Cello(판 · 판 위 색 고르기), 숨길 핵심어 계산 celloFilm
      sound/           효과음 고르기 · 재생
      make/            🪄 마술봉 v2 #/make — ① 원본 판정 ② 가공 zip ③ 생성 zip ④ 검사·반영
      magic/           옛 🪄 패널 (개발자 화면 안)
  ui/                  공용 부품(TreeCheck 등), tokens.css
server/                Express(TypeScript). 모든 DB 요청을 secret 키로
                       ▶ 이어서: GET /api/subjects/:id/resume · PUT …/resume/:format(limits.save) → resume.service → quiz_resume
supabase/migrations/   DB 표·함수, 마지막 20261208110000_open_make_shelf
tools/workflow/        make_zip · take · 검사 · 평가 (Lead 컴퓨터용 과목 만들기)
tools/scene-capture.mjs 장면 판 캡처
prompts/               옛 사이트 🪄 왕복 프롬프트 (v1, 시험 뒤 걷어냄)
docs/                  이 지도, AUTH.md, WORKFLOW.md, MAGIC_V3.md(검토 중), ORCA_SETUP.md, archive/
```

규칙
- feature끼리 import하지 않는다. `subject/` 안의 하위 폴더끼리는 가져다 써도 된다(한 화면이라서).
- 브라우저는 로그인과 파일 올리기(서버가 준 서명 URL)만 Supabase에 직접 한다. 나머지는 Express.
- 과목 데이터는 `useData()`로, 계정·개발자 화면은 실습 구조대로 `services/`로 부른다(점검 C2 논의 전).

## 2. 화면 흐름

```
(로그인 전: 샘플 과목이 든 홈을 둘러본다. ＋ 과목 추가처럼 실제 과목으로 가려 할 때 로그인 팝업 — [`AUTH.md`](AUTH.md)) → 아주대 구글 로그인(아니면 다시 로그인 안내에서 멈춤) → 홈(내 과목 + 담은 공개 과목) → 과목(지난번 보던 단원부터)
홈 ＋ → 새 과목 만들기(한 사람 1개) · 🔍 공개 과목 담기/빼기
홈 내 과목 ✎ → 관리 판 → 🪄 #/make?subject= → [공부 화면 보기] · 공개 신청 → 관리자 승인
과목 안 ⚙ → 계정 칸(닉네임 · 로그아웃) · 🛠 관리자 화면 #/admin(관리자만) → 👁 이 사람으로 보기
```

**홈** — 맨 위 학기 ‹ › + 그 학기 과목만(내 과목 + 🔍로 담은 공개 과목, 공개 과목이 저절로 뜨지 않는다). 빨간 점 = 수업 중. 왼쪽 줄(폰은 아래 막대) ⌂ · ⚙ — ⚙는 과목 안과 같은 설정 판(계정 칸 · 로그아웃 · 관리자 화면 포함). 할 일은 ✎ 위 주황 점 + 달력 칸 색. ＋ 과목 추가는 줄 맨 끝.

**어느 화면이든 1열**(2026-12-12) — 홈 · 🪄 만들기 · 요금제 · 결제 결과 · 관리자는 `app/AppFrame`이 과목 화면과 같은 자리에 줄을 둔다: PC 왼쪽 줄 맨 위 ⌂ · 맨 아래 ⚙(설정 판은 줄 옆, 화면이 비켜 줌), 폰 아래 막대 ⌂ · ⚙(설정은 막대 위를 덮음). 과목 화면은 자기 줄(`Rail`). 로그인 · 계정 안내는 줄 없음. 🪄가 일하는 중이면 어느 길로 나가든 한 번 묻는다(`utils/hashRoute` useLeaveGuard).

**과목** — 맨 윗줄 없이 개념이 늘 전부 펼친 채 넓게. 주소는 바뀌지 않고, 무엇을 띄우느냐로 바뀐다.
- 버튼 줄(`Rail`): PC = 왼쪽 세로 줄 ⌂ · ☰ · 펜툴(기본 개념 화면일 때) … 맨 아래 ⚙. ☰ 목차 · 📒 범위 판 · ⚙는 줄 바로 옆에 뜨고 개념은 화면 가운데 그대로(☰는 열린 동안 ×). 폰 = 아래 막대 ☰ · 책 버튼 두 칸, ⌂ · ⚙는 ☰ 판 맨 위 줄.
- 오른쪽 아래(폰은 막대 바로 위): 개념 = 🎧 · 셀로판지 · 책 버튼(PC), 문제집 = 책 버튼만(거르기는 목록 맨 위). ⚙를 열어도 그 자리.
- ☰ 목차 = 그 자리로 이동만(범위 고르기 아님), 누르면 닫힘. 문제집을 보는 중이면 문제집 안에서 옮긴다.
- 🎧 듣기 = 개념을 읽을 때만(펫쌤을 끄면 눌리지 않음). 누르면 보던 단원부터 바로. 듣는 동안 그 자리에 조작 묶음.
- 📒 = 책 버튼 → 개념 칸 자리에 과목 전체 목록(`Workbook`). 맨 위 세 줄: 유형 OX · 3지 · 5지 / 문제집(있는 것 + 맨 뒤 ＋ 내 문제 만들기) / 상태 안 푼 · ★ · X — 모두 여러 개(하나는 늘 켜짐), 버튼마다 나머지 두 줄을 적용한 문제 수. 기록은 색 글자 O · △ · X.
- 풀기 = 문제집 목록의 문항 카드에서 바로 푼다(목차 순서로 주루룩, C2 11-30). 예전 단계 화면(`QuizPick`)과 📒 범위 판(`NotesPick`)은 11-30에 지웠다.
- ⚙ 문제 풀기 [한 문제씩](이 기기, 12-13): 같은 문항 카드를 하나씩 — 위 진행률 막대 · 아래 단원 진행도 점 위 펫쌤 · 간식 · 이전 · 다음. 기본은 목록.
- 예전 풀이 판(카드 풀이 반반 · 시험지 · 컨닝 · 빛 펜 · 클로즈북 | 오픈북)과 ▶ 이어서 버튼은 11-30에 지웠다. 🔍 = 카드에서 그 개념으로 가 비추고 [문제집으로]로 돌아온다.
- 빈칸 = 셀로판지 버튼 → 읽던 자리에 바로 판(`cello/`): 시험 범위 단원의 핵심어 중 판 아래 든 것만 안 보인다. 판 색은 판 위에서(과목마다 기억). 판은 꾹 눌러 위아래로, 개념은 휠 · 스크롤. × · 다른 버튼 · Esc = 나가기.
- 펜툴(`notes/PenTool.tsx`): 기본 개념 화면에서만 뜨는 도구줄(PC 왼쪽 줄 안 세로, 폰 막대 위 가로) [펜 색] 밑줄 · 형광펜 · 포스트잇 · 지우개. 도구를 고르고 글자를 끌어 칠하고 지운다(표시는 블록 · 문구 · 몇 번째로 저장, 화면엔 CSS Highlight). 문제집 · ⚙ · 폰 ☰ 중엔 숨고, 달아 둔 표시는 보인다.
- 포스트잇: 본문 위에 겹친 층(`notes/NoteBoard.tsx`). 펜툴 [포스트잇] → 박스 안 누른 점에 새 종이(박스 기준 자리). 접으면 그 자리 아이콘 ↔ 펼치면 종이(끌어 옮기기). 저장 = 바깥 누르기 · − · Ctrl+Enter. 누르기는 `noteTap` 한 길. 펼침 · 자리는 `noteStore.ts`가 브라우저에 기억.
- 펫쌤은 ⚙ 스위치 하나(기본 끔). 켜야 설명과 🎧.

## 3. 역할 (2026-12-08 셋 → 2026-12-12 다섯 층)

관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생. 서버 검사는 셋으로 나뉜다: 읽기 `requireRead`(역할 owner · editor · group · public) · 고치기 `requireEdit`(주인 · 함께 만드는 사람) · 주인 일 `requireOwn`. 화면은 목록 · 스냅숏에 실려 오는 `subject.myRole`로 ✎ · 🪄를 보인다. 자세히는 `docs/AUTH.md`.

| 역할 | 할 수 있는 것 |
|---|---|
| 학생 (아주대 계정 누구나) | 공부 · 풀이 · 펜(허용된 과목) · 포스트잇 · 내 문제 · 🚩 신고. 과목 만들기(한 사람 1개) · 🪄 — 만든 과목은 처음엔 나만 본다(과목 만들기 · 🪄는 화면에서 숨김, P3, `src/app/features.ts`). 공개 과목은 홈에 저절로 뜬다(2026-12-13 — 🔍 담기 `subject_shelf`는 남기고 ＋ 과목 추가는 숨김) |
| 과목 주인 (`subjects.owner_id`) | 내 과목 전부: 🪄 · 정보 · **공개 신청**(`publish_requested_at`) · 친구 펜 허용(`pen_enabled`) · 🚩 신고 처리 · 순서 · 지우기. 공개된 내 과목은 내릴 수 있고, 다시 공개하려면 다시 신청 |
| 함께 만드는 사람 (`subject_members`) — 화면에서 숨김(V2, `src/app/features.ts`) | 주인이 ✎ 판에서 이메일로 넣는다. 고치기(🪄 · 목차 · 글 · 자료 · 시험 · 🚩)는 주인과 같고, 정보 · 공개 · 지우기 · 사람 관리는 못 한다. 홈에 담지 않아도 뜬다 |
| 그룹 담당 · 그룹 사람 (`study_groups` · `study_group_members`) — 화면에서 숨김(V2, `src/app/features.ts`) | 홈 학기 줄 [👥 그룹]. 누구나 만들고 만든 사람이 담당(사람 넣고 빼기 · 과목 빼기 · 지우기). 주인이 내 과목을 내 그룹에 넣으면(`subjects.group_id`) 그룹 사람은 공개 승인 없이 읽는다 |
| 🛠 관리자 (`profiles.user_type = admin`) | 공개 신청 승인 · 거절, 공개 과목 내리기(`publish_locked`, 주인이 다시 신청 못 함) · 잠금 풀기 · 주인 바꾸기 · 용량 한도, 사람 관리 · 👁 이 사람으로 보기. 남의 과목 내용은 못 고침. 본인 과목은 신청 = 바로 공개 |

미들웨어 `isAuthenticated → requireApproved(아주대·관리자) → requireMaker(= 같은 사람) / requireAdmin`, "내 과목인가"는 서비스의 `requireOwn`. DB의 `is_approved()`도 같은 규칙(관리자 또는 활성 아주대 계정). 만들기 신청(`access_requests`) · 만들기 권한(`access_grants`) 표는 남겨 두고 읽지 않는다. 미리 승인 명단(`access_invites`)은 첫 닉네임에만 쓴다.

## 4. 데이터 흐름

**볼 때 (모두)**
로그인 → `httpPort.getSnapshot` → Express `GET /api/subjects/:id/snapshot`(열람 권한 확인) → DB 함수 `get_snapshot`(그 사용자로, 문제는 공식 + 친구 + 내 것)
→ `snapshotFromRaw` → `SubjectSnapshot` → `core/content.unitBlocks` → `subject/notes/Reading`.

**만들 때 — 사이트 🪄 마술봉 v2 (과목을 만든 사람)**
① 원본 5칸(교재·강의노트·기출·전사본·기타, 파일마다 판정) → ② 가공 zip(ChatGPT Work, 차례·쪽 읽기 30쪽씩, pageCheck) → ③ 생성 zip(Gemini, 뼈대·세 쌤·강조·문제) → ④ 검사기 → `apply_plan`(내 과목에만, 한 트랜잭션, `ai_apply_jobs`에 기록).
**다시 반영**(12-08): 이미 있는 장은 되돌리지 않고 겹친다(`core/workflow/merge.ts` buildMergePlan — 사이트·CLI·수업 블록이 같은 함수). 같은 항목 키(`content_blocks.item_key`) = 같은 블록, 항목이 모인 단원 = 같은 단원 → 펜·포스트잇·내 화면 글·문제·풀이가 이어진다. 빠진 블록·단원 중 누군가의 기록이 달린 것은 DB가 남기고, 반영 끝에 `mend_quizzes`가 옮겨진 항목의 문제를 새 단원으로 다시 잇고 끊긴 문제는 숨긴다(살아 있는 문제 중 끊긴 것 0). 다시 반영한 기록과 기록이 달린 반영은 되돌리지 않는다.
중간 결과는 `magic_workbench`(과목마다 JSON 하나). AI엔 zip + 고정 한 줄을 Work 모드·유료 모델·추론 Medium 이상으로.
같은 규칙을 Lead 컴퓨터에서는 `tools/workflow`의 `make_zip`으로 돌린다(절차는 [`WORKFLOW.md`](WORKFLOW.md)). 다음 구조는 [`MAGIC_V3.md`](MAGIC_V3.md)(검토 중).

## 5. 데이터 v2와 그 뒤에 더한 칸

| 무엇 | 어디 |
|---|---|
| 항목(▸) 하나 = `concept` 블록 하나, 단원 안 `position` 순서 | `ContentBlock` |
| 펫쌤 설명 = 단원 `bridge` + 항목마다 `supplement`(`anchorBlockId`, `note: {style, lectureDate?, voice}`), 세 쌤(딱·다정·야야) | `ContentBlock` |
| 출처 쪽 `sources` — 고쳐도 이어받음(DB 트리거) | `BlockRevision`, 장 노드 |
| 문제가 묻는 항목 `blockIds`, 선지마다 다시 볼 항목 `reviewBlockId`, 친구 문제 `author_id` | `Quiz` |
| 풀이: 고를 때마다 한 줄 + `solve_id` + `peeked` (11-15) | `quiz_attempts` |
| 과목 주인 `owner_id`, `publish_locked`(11-15), 친구 펜 `pen_enabled`(11-14) | `subjects` |
| 🪄 작업대 (11-15) | `magic_workbench` |
| 포스트잇 문구 자리 `block_id·quote·occurrence`, 그림 `media_paths` (11-16) | `user_notes` |
| ✏️ 내 화면 글 `user_text_edits`(11-30)와 🕘 내 버전 `user_text_edit_versions`(12-02, 트리거가 쌓음). 누구 과목이든 같다 | 본인 행만 |
| 연습장: 풀 때마다 한 장 `quiz_memos`(12-03, 본인 행만). 옛 한 칸 `quiz_user_state.feedback_memo`는 남기되 새 화면은 안 씀 | `quiz_memos` |
| 닉네임·접속·보기 설정 `prefs` (11-13~14) | `profiles` |
| 미리 승인 명단(첫 닉네임), 🚩 신고 | `access_invites`, `quiz_reports` |
| 공개 신청 시각 `publish_requested_at`(12-08, 서버 칸) · 🔍 담은 공개 과목(사람 · 과목마다 한 줄, 본인 행만) | `subjects`, `subject_shelf` |
| ▶ 이어서: 사람 · 과목 · 유형마다 한 줄, 고른 값 `pick` · 풀던 자리 `run`, 마지막 저장이 이김 (11-27, 본인 행만) | `quiz_resume` |
| v1 옛 블록 `speech`는 읽기만 | |

서버 테스트 `server/tests/migrations.postgres.ts`가 모든 마이그레이션을 PGlite에 올려 `apply_plan → get_snapshot`으로 오가는지 본다. 원격 DB 적용(`db push`)은 Claude가 worktree에서 하고 `migration list`로 확인한다.

## 6. 명령

```bash
npm test && npm run lint && npm run build   # 화면
cd server && npm test                       # 서버 + SQL
```
