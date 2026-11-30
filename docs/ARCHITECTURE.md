# WingWing 구조 지도

> 2026-11-30 기준(UI 재설계 1~6단계 · 빛 펜 · 셀로판지 · ▶ 이어서 뒤, Codex 세션들의 시험지 · 왼쪽 줄 · 📒 · 펜툴 개편 뒤, 커밋 `d899575`). 그림으로 본 기준 지도(와이어프레임·장면 판 포함): https://claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b
> 데이터의 기준은 [`src/types/schema.ts`](../src/types/schema.ts) v2. 로그인·권한은 [`AUTH.md`](AUTH.md), 서버는 [`server/README.md`](../server/README.md), 결정은 [`DECISIONS.md`](../DECISIONS.md).
> 옛 문서(Wave 1 분업표, 아키텍처 검토, 사용자 흐름 v1, 프롬프트 설계, 데이터 설계)는 [`archive/`](archive/)에 있다. 지금 구조와 다르다.

## 1. 폴더

```
src/
  app/                 셸·라우팅(App.tsx), 화면 props 계약(contracts.ts)            — Lead
                       FRIENDS_MAKE = 친구에게 내 과목 만들기를 여는 스위치 하나(지금 false)
  components/ pages/ contexts/ services/ config/ utils/ types/auth.ts
                       로그인·열람 신청·개발자 화면(#/admin). 8주차 실습 client 구조 그대로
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
    mock/              mock: 브라우저 IndexedDB, 로그인 없음. 장면 판 캡처용
  features/
    home/              학기 ‹ ›(맨 위 작은 흐린 글자) · 과목 카드(PC 가로 한 줄, 폰 세로 목록)
                       SubjectCard = 내 과목 ✎ → 관리 판 팝업(🪄 · 정보 · 순서 · 🗑 + 달력 · DayPanel)
    subject/           과목 화면 조립(index.tsx), Rail(PC 왼쪽 줄 ⌂ · ☰ · 펜툴 · ⚙ / 폰 아래 막대 ☰ · 책 버튼), 그림(images.tsx), subject.css · phone.css
      notes/           Toc(☰ 목차 판) · Reading(개념 박스 · 펫쌤 설명) · NoteBoard · Postits · noteTap(포스트잇 누르기 판정)
                       PenTool(펜툴 도구줄 · 끌어 칠하기, 계산은 pen.ts) · LightPen(컨닝 10초 빛 펜) · Listen(🎧 개념 칸 오른쪽 아래) · Edit(✏️ 고치기)
                       readingScroll(지금 보는 단원 · 순간이동 자리 계산)
                       scrollKeeper(스크롤 자리 지킴이) · PetMenu(⚙ 설정 판)
      quiz/            Workbook(📒 목록 · 결과/유형 거르기, workbookOrder) · NotesPick(📒 [풀기] 범위 판 · [문제집 선택])
                       QuizPick(문제집 선택 뒤 ① 범위 → ② 문제집 → ③ 도전 → 펫쌤 "도전!" 팝업)
                       QuizPanel(카드 풀이 · 컨닝 · 끝) · QuizPaper(시험지, 기본) · quizOrder(개념 순 · 무작위) · MyQuizMaker(＋ 내 문제)
                       resume.ts(풀던 자리 · 계정 저장) · ResumeFloat(떠 있는 ▶ 이어서) · pickMemory(고른 값 · 📒 범위 · 카드/시험지 기억)
      cello/           빈칸 = 셀로판지 판: Cello(판 · 판 위 색 고르기), 숨길 핵심어 계산 celloFilm
      sound/           효과음 고르기 · 재생
      make/            🪄 마술봉 v2 #/make — ① 원본 판정 ② 가공 zip ③ 생성 zip ④ 검사·반영
      magic/           옛 🪄 패널 (개발자 화면 안)
  ui/                  공용 부품(TreeCheck 등), tokens.css
server/                Express(TypeScript). 모든 DB 요청을 secret 키로
                       ▶ 이어서: GET /api/subjects/:id/resume · PUT …/resume/:format(limits.save) → resume.service → quiz_resume
supabase/migrations/   DB 표·함수 32개, 마지막 20261127010000_quiz_resume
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
로그인·가입 → 열람 신청(승인 전이면 멈춤, 미리 승인 명단이면 건너뜀) → 홈 → 과목(지난번 보던 단원부터)
홈 내 과목 ✎ → 관리 판 → 🪄 #/make?subject= → [공부 화면 보기]
과목 안 ⚙ → 계정 칸(닉네임 · 로그아웃) · 📋 개발자 화면 #/admin(🛠 개발자) → 👁 이 사람으로 보기
```

**홈** — 맨 위 학기 ‹ › + 그 학기 과목만. 빨간 점 = 수업 중. ⌂ · ⚙ · 계정 칸은 없다(과목 안 ⚙에서). 할 일은 ✎ 위 주황 점 + 달력 칸 색. ＋ 과목 추가는 만들기 권한이 있을 때 줄 맨 끝.

**과목** — 맨 윗줄 없이 개념이 늘 전부 펼친 채 넓게. 주소는 바뀌지 않고, 무엇을 띄우느냐로 바뀐다.
- 버튼 줄(`Rail`): PC = 왼쪽 세로 줄 ⌂ · ☰ · 펜툴(기본 개념 화면일 때) … 맨 아래 ⚙. ☰ 목차 · 📒 범위 판 · ⚙는 줄 바로 옆에 뜨고 개념은 화면 가운데 그대로(☰는 열린 동안 ×). 폰 = 아래 막대 ☰ · 책 버튼 두 칸, ⌂ · ⚙는 ☰ 판 맨 위 줄.
- 오른쪽 아래(폰은 막대 바로 위): 개념 = 🎧 · 셀로판지 · 책 버튼(PC), 📒 = 유형 거르기 OX · 3지 · 5지. ⚙를 열어도 그 자리. 오른쪽 위 = ▶ 이어서 알림.
- ☰ 목차 = 그 자리로 이동만(범위 고르기 아님), 누르면 닫힘. 클로즈북 풀이 중엔 잠김, 오픈북 풀이 중엔 풀이를 둔 채 개념만 옮긴다.
- 🎧 듣기 = 개념을 읽을 때만(펫쌤을 끄면 눌리지 않음). 누르면 보던 단원부터 바로. 듣는 동안 그 자리에 조작 묶음.
- ▶ 이어서 = 그 과목에서 가장 최근에 풀던 것. 계정(`quiz_resume`)에 저장해 폰 ↔ PC로 이어 간다. × 로 닫으면 풀던 자리가 바뀔 때 다시 뜬다. 누르면 풀던 문항 카드로 바로.
- 📒 = 책 버튼 → 개념 칸 자리에 과목 전체 목록(`Workbook`). 결과 거르기 [안 푼] [X] [별표](체크, 처음 셋 다, 합집합) · 유형 거르기 OX · 3지 · 5지(체크, 처음 셋 다, 먼저 적용). 기록은 색 글자 O · △ · X.
- 풀기 = 📒 목록 [▷ 풀기] → 범위 판(`NotesPick`: 범위 · 클로즈북 | 오픈북 · 개념 순 | 무작위 → [시작 · 문제 N개] = 지금 거르기에 맞는 문제). 유형을 하나만 켰으면 [문제집 선택] → `QuizPick` 단계 화면(① 범위 → ② 문제집 [공식] [친구] [내 것] [＋] → ③ 안 푼 · X · ★ · 모두 → 펫쌤 "도전!" 팝업). 목록의 문제 하나를 누르면 그 문제만.
- 시험지(`QuizPaper`, ⚙ 문제 보기 [카드 | 시험지], 처음 시험지 · 이 기기): 도전을 시작하면 범위 문제 전부가 한 장에. 선지를 누르면 그 자리 채점 · 틀리면 그 문항 아래 해설. 문항 [풀기] = 카드 풀이, 카드 × = 시험지로 돌아가기(같은 문항, 고른 답 유지). 순서는 개념 순(무작위 고를 수 있음).
- 카드 풀이: PC는 개념 옆 반반, 폰은 문제만 → 오픈북 · 채점 뒤 · 컨닝엔 [개념] ↔ [문제로] 카드 뒤집기. 클로즈북은 개념을 가리고, 고르면 바로 채점 뒤 개념이 다시 보인다. 오픈북은 문제가 바뀌면 개념이 그 항목으로 간다. PC 끝 화면은 가운데 한 칸.
- 컨닝 = 펫쌤 누르기(PC는 가린 개념을 눌러도), 10초 · 문제마다 3번. 개념은 전체가 보이고 그 항목만 비춘다. 그 10초 동안 개념은 읽기만 — 그으면 빛 펜(빨강, 손 떼면 옅어져 사라짐, 저장 없음).
- 나가기(× · [개념으로] · 다른 버튼) = 팝업 없이 패널을 열기 전 읽던 자리로. 풀던 자리는 ▶ 이어서로 남는다.
- 빈칸 = 셀로판지 버튼 → 읽던 자리에 바로 판(`cello/`): 시험 범위 단원의 핵심어 중 판 아래 든 것만 안 보인다. 판 색은 판 위에서(과목마다 기억). 판은 꾹 눌러 위아래로, 개념은 휠 · 스크롤. × · 다른 버튼 · Esc = 나가기.
- 펜툴(`notes/PenTool.tsx`): 기본 개념 화면에서만 뜨는 도구줄(PC 왼쪽 줄 안 세로, 폰 막대 위 가로) [펜 색] 밑줄 · 형광펜 · 포스트잇 · 지우개. 도구를 고르고 글자를 끌어 칠하고 지운다(표시는 블록 · 문구 · 몇 번째로 저장, 화면엔 CSS Highlight). 📒 · 풀이 · ⚙ · 폰 ☰ 중엔 숨고, 달아 둔 표시는 보인다.
- 포스트잇: 본문 위에 겹친 층(`notes/NoteBoard.tsx`). 펜툴 [포스트잇] → 박스 안 누른 점에 새 종이(박스 기준 자리). 접으면 그 자리 아이콘 ↔ 펼치면 종이(끌어 옮기기). 저장 = 바깥 누르기 · − · Ctrl+Enter. 누르기는 `noteTap` 한 길. 펼침 · 자리는 `noteStore.ts`가 브라우저에 기억.
- 펫쌤은 ⚙ 스위치 하나(기본 끔). 켜야 설명과 🎧.

## 3. 역할 (2026-11-16)

| 역할 | 할 수 있는 것 |
|---|---|
| 🛠 개발자 (`profiles.user_type = admin`) | 열람 승인·미리 승인 명단·사용자·👁 이 사람으로 보기·남의 공개 과목 내리기(`publish_locked`). 남의 과목 내용은 못 고침 |
| 과목을 만든 사람 (`subjects.owner_id`) | 🪄 만들기·✏️ 고치기·공개·친구 펜 허용(`pen_enabled`)·내 과목 문제 신고 처리 |
| 학생 | 읽기·풀이·펜(허용된 과목)·포스트잇·내 문제·🚩 신고 |

미들웨어 `isAuthenticated → requireApproved → (과목 주인 is_subject_owner | requireAdmin)`. 화면에서 "관리자"라는 말은 쓰지 않는다.

## 4. 데이터 흐름

**볼 때 (모두)**
로그인 → `httpPort.getSnapshot` → Express `GET /api/subjects/:id/snapshot`(열람 권한 확인) → DB 함수 `get_snapshot`(그 사용자로, 문제는 공식 + 친구 + 내 것)
→ `snapshotFromRaw` → `SubjectSnapshot` → `core/content.unitBlocks` → `subject/notes/Reading`.

**만들 때 — 사이트 🪄 마술봉 v2 (과목을 만든 사람)**
① 원본 5칸(교재·강의노트·기출·전사본·기타, 파일마다 판정) → ② 가공 zip(ChatGPT Work, 차례·쪽 읽기 30쪽씩, pageCheck) → ③ 생성 zip(Gemini, 뼈대·세 쌤·강조·문제) → ④ 검사기 → `apply_plan`(내 과목에만, 한 트랜잭션, `ai_apply_jobs`로 되돌리기).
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
| 닉네임·접속·보기 설정 `prefs` (11-13~14) | `profiles` |
| 미리 승인 명단, 🚩 신고 | `access_invites`, `quiz_reports` |
| ▶ 이어서: 사람 · 과목 · 유형마다 한 줄, 고른 값 `pick` · 풀던 자리 `run`, 마지막 저장이 이김 (11-27, 본인 행만) | `quiz_resume` |
| v1 옛 블록 `speech`는 읽기만 | |

서버 테스트 `server/tests/migrations.postgres.ts`가 모든 마이그레이션을 PGlite에 올려 `apply_plan → get_snapshot`으로 오가는지 본다. 원격 DB 적용(`db push`)은 Claude가 worktree에서 하고 `migration list`로 확인한다.

## 6. 명령

```bash
npm test && npm run lint && npm run build   # 화면
cd server && npm test                       # 서버 + SQL
```
