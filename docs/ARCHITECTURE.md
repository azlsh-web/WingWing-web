# WingWing 구조 지도

> 2026-11-16 기준(커밋 `33fc9cf` 뒤). 그림으로 본 기준 지도(와이어프레임·장면 판 포함): https://claude.ai/artifact/SXuvRuPoNHDceQS4Wcik3b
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
    home/              학기·과목 카드·달력·DayPanel
    subject/           과목 화면 조립(index.tsx), 그림(images.tsx), subject.css
      notes/           목차 · 개념 박스 · 펫쌤 설명 · 포스트잇 · 펜툴 · 🎧 · 고치기
      quiz/            FormatPick(⚔️ 4단계) · QuizPanel(풀이·컨닝·끝) · LeaveSolve(나가기 팝업)
                       Workbook(📒 오답노트) · MyQuizMaker(➕ 내 문제)
      make/            🪄 마술봉 v2 #/make — ① 원본 판정 ② 가공 zip ③ 생성 zip ④ 검사·반영
      magic/           옛 🪄 패널 (개발자 화면 안)
  ui/                  공용 부품(TreeCheck 등), tokens.css
server/                Express(TypeScript). 모든 DB 요청을 secret 키로
supabase/migrations/   DB 표·함수 28개, 마지막 20261116020000_note_image_only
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
로그인·가입 → 열람 신청(승인 전이면 멈춤, 미리 승인 명단이면 건너뜀) → 홈 → 과목
홈 과목 카드 🪄(만든 사람) → #/make?subject= → [공부 화면 보기]
⚙️ → 📋 개발자 화면 #/admin(🛠 개발자) → 👁 이 사람으로 보기
```

과목 안에서는 주소가 바뀌지 않는다. 문제 칸(PC는 2열과 반반, 폰은 아래 시트)에 무엇을 띄우느냐로 바뀐다: ⚔️ 고르기 · 풀이 · 📒에서 누른 문제. 비어 있으면 2열만 가운데. 포스트잇은 본문 위에 겹친 층(`notes/NoteBoard.tsx`): 문구 첫 글자 왼쪽 위 아이콘(접힘) ↔ 문구 아래 종이(펼침, 끌어 옮기기). 펼침·자리는 `noteStore.ts`가 브라우저에 기억.
- 머리줄 PC: 🏠 📒 … (🎧) ⚔️ ⚙️. 폰: 위 🏠 ⚙️, 아래 막대 ☰ 📒 ⚔️, 🎧는 떠 있는 버튼.
- 펫쌤은 ⚙️ 스위치 하나(기본 끔). 켜야 설명과 🎧.
- ⚔️ = ① 범위 → ② 유형 → ③ 문제집(＋ 내 문제) → ④ 도전(안 푼·X·★·모두) → 펫쌤 시작 팝업.
- 풀이 중 2열은 가림. 컨닝 = PC 가린 2열 / 폰·📒 펫쌤, 10초·문제마다 3번. 어디를 눌러 나가도 같은 "문제 풀이를 나갈까요?" 팝업.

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
| v1 옛 블록 `speech`는 읽기만 | |

서버 테스트 `server/tests/migrations.postgres.ts`가 모든 마이그레이션을 PGlite에 올려 `apply_plan → get_snapshot`으로 오가는지 본다. 원격 DB 적용(`db push`)은 Claude가 worktree에서 하고 `migration list`로 확인한다.

## 6. 명령

```bash
npm test && npm run lint && npm run build   # 화면
cd server && npm test                       # 서버 + SQL
```
