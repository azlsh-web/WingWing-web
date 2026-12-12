# 표 관계(ERD)와 정규화 점검

> 수업 7주차 "데이터베이스 설계와 PostgreSQL · Supabase"의 ERD · 관계(1:1 · 1:N · N:M) · 키 · 정규화 항목에 맞춘 문서다.
> `supabase/migrations/`의 SQL 49개를 직접 읽고 썼다(2026-12-11, 마지막 파일 `20261211150000_payment_orders.sql`). 화면 쪽 타입의 기준은 `src/types/schema.ts`.
> **이유**는 migration 주석과 `DECISIONS.md`에서 확인되는 것만 적었다. 확인이 안 되면 **이유 기록 없음**이라고 적었다(맨 아래에 모음).
> **2026-12-11 추가(L-course-server)**: 공개 검토 기록 표 `subject_publish_reviews`(검토마다 한 줄 — 과목 칸이 아니라 표인 이유: 과목 줄은 열람자 모두에게 가서 검토자 id가 새고, 칸은 마지막 한 번만 남는다), 빈 이름 막는 CHECK 3개(`subjects.name` · `nodes.label` · `exams.name`), 함께 저장되는 것을 한 번에 넣는 DB 함수(`create_subject_with_exams` · `add_my_quizzes` · `review_publish`). 2절 그림에는 아직 `subject_publish_reviews`(→ `subjects.id` cascade, → `auth.users.id` set null)를 그려 넣지 않았다.

## 1. 한눈에 — 표 35개를 여섯 묶음으로

| 묶음 | 표 | 한 줄 뜻 |
|---|---|---|
| **콘텐츠** (과목 주인이 만든 것) | `subjects` `exams` `class_events` `lecture_sessions` `nodes` `content_blocks` `block_revisions` `materials` `assets` `quizzes` `quiz_nodes` | 과목 · 목차 · 글 · 문제 |
| **AI 반영** | `ai_apply_jobs` `magic_workbench` `prompt_requests` | 🪄 반영 기록 · 작업대 · 옛 요청 |
| **내 기록** (사람마다) | `quiz_attempts` `quiz_user_state` `quiz_memos` `quiz_resume` `text_marks` `user_notes` `user_text_edits` `user_text_edit_versions` `subject_shelf` `quiz_reports` | 풀이 · 별표 · 연습장 · 이어서 · 펜 · 포스트잇 · 내 화면 글 · 담은 과목 · 신고 |
| **계정** | `profiles` `access_requests` `access_grants` `access_invites` `subject_publish_reviews` | 프로필 · 역할, 옛 신청 · 권한 · 명단, 공개 검토 기록 |
| **함께 만들기 · 그룹** (2026-12-12 역할 층) | `subject_members` `study_groups` `study_group_members` (+ `subjects.group_id`) | 함께 만드는 사람 · 자유 그룹 · 그룹 사람. 서버만 읽고 쓴다(브라우저 역할 권한 없음) |
| **요금제 · 결제** (2026-12-11, 2-3절) | `subscriptions` `ai_usage` `payment_orders` | 이용권 · 하루 AI 횟수 · 결제 주문 |

가장 큰 설계 원칙은 **"콘텐츠와 사용자 기록을 섞지 않는다"**(`src/types/schema.ts` 원칙 3)이다. 그래서 과목 글(`content_blocks`)과 내 펜 · 포스트잇 · 풀이는 표가 다르다. 이유: 과목을 다시 만들어도 내 기록이 남아야 하고, 기록은 본인만 봐야 한다.

## 2. 관계 그림

실선 = 외래 키가 걸린 관계, **점선 = 외래 키를 일부러 걸지 않은 관계**(4절).

### 2-1. 콘텐츠

```mermaid
erDiagram
  auth_users ||--|| profiles : "같은 id"
  auth_users ||--o{ subjects : "owner_id (만든다)"
  subjects ||--o{ exams : "subject_id"
  subjects ||--o{ class_events : "subject_id"
  subjects ||--o{ lecture_sessions : "subject_id"
  subjects ||--o{ materials : "subject_id"
  subjects ||--o{ assets : "subject_id"
  materials |o--o{ assets : "material_id"
  subjects ||--o{ nodes : "subject_id"
  nodes |o--o{ nodes : "parent_id (트리)"
  nodes ||--o{ content_blocks : "node_id"
  content_blocks ||--o{ block_revisions : "block_id (버전)"
  block_revisions ||--o| content_blocks : "current_revision_id (지금 버전)"
  content_blocks |o--o{ content_blocks : "anchor_block_id (설명이 붙는 항목)"
  subjects ||--o{ quizzes : "subject_id"
  profiles |o--o{ quizzes : "author_id (친구가 만든 문제)"
  quizzes ||--o{ quiz_nodes : "quiz_id"
  nodes ||..o{ quiz_nodes : "node_id (외래 키 없음)"
  nodes ||..o{ quizzes : "node_id (외래 키 없음)"
  subjects ||--o| magic_workbench : "subject_id = 기본 키"
  subjects ||--o{ ai_apply_jobs : "subject_id"

  subjects {
    uuid id PK
    uuid owner_id FK
    text name
    boolean published
    timestamptz publish_requested_at
    boolean publish_locked
    boolean pen_enabled
    integer storage_limit_mb
    jsonb schedule
  }
  nodes {
    uuid id PK
    uuid subject_id FK
    uuid parent_id FK
    text position
    text kind
    text label
  }
  content_blocks {
    uuid id PK
    uuid node_id FK
    text kind
    uuid current_revision_id FK
    uuid anchor_block_id FK
    text item_key
    jsonb note
  }
  block_revisions {
    uuid id PK
    uuid block_id FK
    text markdown
    jsonb sources
  }
  quizzes {
    uuid id PK
    uuid subject_id FK
    uuid node_id
    uuid author_id FK
    text format
    jsonb choices
    uuid_array block_ids
    boolean retired
  }
```

### 2-2. 내 기록 · 계정

```mermaid
erDiagram
  auth_users ||--o{ quiz_attempts : "user_id"
  quizzes ||--o{ quiz_attempts : "quiz_id (풀이마다 한 줄)"
  auth_users ||--o{ quiz_user_state : "user_id"
  quizzes ||--o{ quiz_user_state : "quiz_id (별표)"
  auth_users ||--o{ quiz_memos : "user_id"
  quizzes ||--o{ quiz_memos : "quiz_id (연습장)"
  auth_users ||--o{ quiz_resume : "user_id"
  subjects ||--o{ quiz_resume : "subject_id (이어서)"
  auth_users ||--o{ text_marks : "user_id"
  content_blocks |o--o{ text_marks : "block_id (개념 글의 펜)"
  quizzes |o--o{ text_marks : "quiz_id (문제 글의 펜)"
  auth_users ||--o{ user_notes : "user_id"
  content_blocks |o--o{ user_notes : "block_id (포스트잇)"
  auth_users ||--o{ user_text_edits : "user_id"
  content_blocks |o--o{ user_text_edits : "block_id (내 화면 글)"
  nodes |o--o{ user_text_edits : "node_id (내 화면 목차 이름)"
  auth_users ||--o{ subject_shelf : "user_id"
  subjects ||--o{ subject_shelf : "subject_id (담은 과목)"
  subjects ||--o{ subject_members : "subject_id (함께 만드는 사람)"
  auth_users ||--o{ subject_members : "user_id"
  auth_users ||--o{ study_groups : "leader_id (담당)"
  study_groups ||--o{ study_group_members : "group_id"
  auth_users ||--o{ study_group_members : "user_id"
  study_groups |o--o{ subjects : "group_id (그룹에 든 과목, 지우면 null)"
  profiles ||--o{ quiz_reports : "user_id"
  quizzes ||--o{ quiz_reports : "quiz_id (신고)"
  profiles ||--o{ access_requests : "requester_id"
  access_requests ||--o| access_grants : "source_request_id"

  profiles {
    uuid id PK
    text email
    text nickname
    text user_type
    boolean is_active
    jsonb prefs
  }
  quiz_attempts {
    uuid id PK
    uuid user_id FK
    uuid quiz_id FK
    uuid solve_id
    integer selected_choice
    boolean is_correct
    boolean peeked
  }
  subject_shelf {
    uuid user_id PK
    uuid subject_id PK
  }
```

(`user_text_edit_versions`는 `user_text_edits`와 같은 외래 키를 갖는다. `text_marks` · `user_notes` · `user_text_edits`는 `subject_id → subjects`도 갖는다 — 3절 3NF.)

### 2-3. 요금제 · 결제 (2026-12-11)

migration 3개: `20261211130000_subscriptions.sql` · `20261211140000_ai_usage.sql` · `20261211150000_payment_orders.sql`. 설계 이유는 [`MONETIZATION.md`](MONETIZATION.md) · [`AI_FEATURE.md`](AI_FEATURE.md).

```mermaid
erDiagram
  auth_users ||--o{ payment_orders : "user_id (주문마다 한 줄)"
  auth_users ||--o{ subscriptions : "user_id (이용권마다 한 줄)"
  payment_orders ||..o| subscriptions : "order_id (이 주문으로 켠 이용권, 외래 키 없음)"
  auth_users ||--o{ ai_usage : "user_id (하루에 한 줄)"

  payment_orders {
    text order_id PK
    uuid user_id FK
    text plan
    integer amount
    text status
    text payment_key UK
    timestamptz paid_at
  }
  subscriptions {
    uuid id PK
    uuid user_id FK
    text plan
    timestamptz starts_at
    timestamptz ends_at
    text order_id UK
  }
  ai_usage {
    uuid user_id PK
    date day PK
    integer count
  }
```

| 정한 것 | 이유 |
|---|---|
| **"지금 내 요금제"를 저장하지 않는다.** 이용권 줄(`subscriptions`)에서 "지금 살아 있는 것 중 가장 높은 것"을 읽어 계산한다 | 원칙 "통계 · 상태는 저장하지 않고 계산한다"(`AGENTS.md`). `profiles`에 요금제 칸을 두면 이용권이 끝난 순간 그 칸을 내려 줄 작업이 따로 필요하고, 빠뜨리면 끝난 이용권이 계속 켜져 있다 |
| 요금제의 값 · 한도는 표가 아니라 서버 상수(`server/src/config/plans.ts`) | 세 줄짜리 고정 값이고 코드(한도 검사)와 같이 바뀐다. 표로 두면 DB와 코드가 어긋날 수 있다 |
| `payment_orders.amount` — 요금제에서 알 수 있는 값을 주문에 또 적는다(3NF로 보면 겹침) | **주문한 순간의 금액**이라서다. 나중에 요금제 값을 바꿔도 이미 만든 주문과 결제창에서 돌아온 금액을 대조할 수 있어야 한다 |
| `subscriptions.order_id` unique · `payment_orders.payment_key` unique | 같은 주문 · 같은 결제로 이용권이 두 번 켜지지 않게 DB가 마지막으로 막는다(서버는 주문 줄을 잠그고 먼저 본다 — DB 함수 `grant_pass`) |
| `subscriptions.order_id`에 외래 키가 없다(그림의 점선) | 이용권 표를 먼저 만들었고(요금제 단계), 주문 표는 그 뒤 migration에서 생겼다. 값은 DB 함수 `grant_pass`만 넣는다. **걸지 않을 이유가 따로 있는 것은 아니다** — 주문을 지우지 않으니 걸어도 된다(후속으로 할 수 있는 일) |
| `ai_usage`는 (사람, 날짜)가 기본 키 — 물음마다 한 줄이 아니라 하루에 한 줄 | 필요한 것은 "오늘 몇 번"뿐이다. 질문 · 답의 글은 저장하지 않는다. 날짜는 한국 시간 기준(`take_ai_use`) |
| 셋 다 브라우저 역할은 권한이 없고 서버(service_role)만 쓴다. 본인 줄 읽기 정책을 두 번째 겹으로 둔다 | 다른 사용자 기록 표와 같은 규칙([`SECURITY.md`](SECURITY.md)) |

## 3. 수업 개념별 실제 예

| 개념 | WingWing의 예 | 정의한 곳 |
|---|---|---|
| 기본 키 | 거의 모든 표가 `id uuid`. 사람이 정한 값은 `access_invites.email` 하나 | `20261109120000_init.sql`, `20261113020000_access_invites.sql:4` |
| 복합 기본 키 | `quiz_nodes (quiz_id, node_id)` · `quiz_user_state (user_id, quiz_id)` · `quiz_resume (user_id, subject_id, format)` · `subject_shelf (user_id, subject_id)` · `prompt_requests (owner_id, request_id)` | `init.sql:166,193,211`, `20261127010000_quiz_resume.sql:16`, `20261208110000_open_make_shelf.sql:28` |
| 후보 키가 둘 | `assets`: `id`와 `unique (subject_id, key)` | `init.sql:82` |
| 1:1 | `auth.users` ↔ `profiles`(같은 id), `subjects` ↔ `magic_workbench`(과목 id가 기본 키) | `20261112040000_lab_accounts.sql:9`, `20261115010000_owner_writes.sql:32` |
| 1:N | 과목 → 목차 → 블록 → 버전, 문제 → 풀이 | `init.sql:44,90,100,174` |
| N:M | 사람 ↔ 과목(`subject_shelf` 담기), 문제 ↔ 단원(`quiz_nodes`), 사람 ↔ 문제(`quiz_user_state`) | 위와 같음 |
| 자기 참조 | `nodes.parent_id`(장 → 절 → 단원 트리), `content_blocks.anchor_block_id`, `subjects.forked_from_subject_id` | `init.sql:47,22`, `20261113000000_content_v2.sql:9` |
| 필수 / 선택 참여 | `nodes.subject_id`는 not null(필수), `nodes.parent_id`는 비울 수 있음(맨 위 장) | `init.sql:46-47` |
| CHECK | `exams.exam_type` 3가지, `nodes.kind` 4가지, `subjects.storage_limit_mb` 50~2000, "단답이면 정답 번호가 없다" | `init.sql:34,49,155`, `20261208090000_subject_storage_limit.sql:8` |
| 둘 중 하나만 | 펜은 개념 글(`block_id`) **또는** 문제 글(`quiz_id`), 내 화면 글은 블록 **또는** 목차 이름 | `20261130200000_quiz_marks.sql:7-8`, `20261130210000_user_text_edits.sql:12` |
| 조건부 UNIQUE | 대기 중 신청은 한 사람 하나, 되돌리지 않은 같은 반영은 하나 | `lab_accounts.sql:63`, `init.sql:227` |
| ON DELETE | 과목을 지우면 목차 · 블록 · 문제 · 기록이 함께(`cascade`), 자료를 지워도 그림은 남김(`set null`) | `init.sql:30,46,78` |
| 지연 검사 외래 키 | 블록 ↔ 지금 버전은 서로를 가리켜서, 같은 트랜잭션 끝에 확인(`deferrable initially deferred`) | `init.sql:113-117` |
| 트리거 | 단원(unit) 아래에는 목차를 못 붙임 · 내용은 단원에만, 내 화면 글을 고치면 버전이 쌓임 | `init.sql:258,271`, `20261202090000_text_edit_versions.sql` |
| 트랜잭션 | 🪄 반영 `apply_plan`, 되돌리기, 만들기 승인 | `init.sql`, `20261208100000_reapply_keep_ids.sql`, `lab_accounts.sql` |
| RLS | 표 32개 모두 켬. 브라우저 역할(anon · authenticated)은 표 · 함수 권한을 통째로 회수 — 정책은 두 번째 겹 | `20261112060000_browser_lockdown.sql` |

## 4. 정규화 점검 — 지킨 곳과 일부러 어긴 곳

### 1NF (한 칸에 값 하나)

**지킨 곳**: 풀이는 고를 때마다 한 줄(`quiz_attempts`), 버전은 고칠 때마다 한 줄(`block_revisions`), 문제 ↔ 단원은 연결 표(`quiz_nodes`), 연습장은 한 장에 한 줄(`quiz_memos` — 예전엔 문제마다 한 칸이라 다시 쓰면 덮어썼다, `20261203090000_quiz_memos.sql:1`).

**일부러 어긴 곳(배열 · JSON 칸)**:

| 칸 | 모양 | 이유 | 근거 |
|---|---|---|---|
| `quizzes.choices` | jsonb (선지 목록) | 선지는 늘 문제와 함께 읽는다 | 주석 `init.sql:148` "QuizChoice[] 항상 함께 읽는다" |
| `exams.scope_node_ids` | uuid[] | 단원이 지워져도 시험은 남아야 해서 외래 키를 걸 수 없다 | 주석 `init.sql:35` |
| `quiz_resume.pick` · `run` | jsonb | 화면이 쓰는 모양 그대로 저장하고 모양 · 길이는 서버가 검사 | 주석 `20261127010000_quiz_resume.sql:9` |
| `content_blocks.note` | jsonb (설명 종류 · 수업 날짜 · ⭐) | 종류가 늘어도 migration 없이 넣는다 | `DECISIONS.md` 11-16 "DB jsonb라 마이그레이션 없음" |
| `magic_workbench.data` | jsonb (과목마다 하나) | 다른 날 · 다른 기기에서 이어 하도록 중간 결과를 통째로 둔다 | 주석 `20261115010000_owner_writes.sql:28-30`, `DECISIONS.md` 11-15 |
| `ai_apply_jobs.payload` · `created_ids` | jsonb | 반영한 원문과 만든 id들을 그대로 남겨 되돌리기에 쓴다 | 주석 `init.sql:220-221` |
| `block_revisions.sources` · `nodes.sources` | jsonb (출처 쪽 목록) | 모양만 주석에 있다 | **이유 기록 없음** (`content_v2.sql:13`) |
| `quizzes.block_ids` | uuid[] (묻는 항목들) | — | **이유 기록 없음** (`content_v2.sql:17-18`) |
| `subjects.schedule` | jsonb (수업 요일 · 시간) | — | **이유 기록 없음** (주석은 모양만, `init.sql:20`) |
| `block_revisions.media_keys` · `user_notes.media_paths` · `quizzes.accepted_answers` | text[] | — | **이유 기록 없음** |
| `materials.pages` · `page_chars` · `file_parts` | jsonb | — | **이유 기록 없음** |

어긴 대가도 있었다: 배열 · 외래 키 없는 칸은 DB가 "가리키는 것이 아직 있는지"를 지켜 주지 않는다. 그래서 장을 다시 반영했을 때 문제 405개가 사라진 단원을 가리킨 일이 있었고(`BACKLOG.md` 11-23), 12-08에 반영 끝에 끊긴 문제를 다시 잇거나 숨기는 `mend_quizzes` 함수를 넣어 막았다(`20261208100000_reapply_keep_ids.sql`).

### 2NF (복합 키의 일부에만 딸린 칸이 없다)

복합 기본 키 표 5개를 봤다. `quiz_nodes.ord`(순서) · `quiz_user_state.bookmarked` · `quiz_resume.pick/run` · `subject_shelf.created_at`은 모두 키 **전체**에 딸려 있다. `prompt_requests`의 `subject_id` 등도 요청 하나(주인 + 요청 id)에 딸린 값이다. → 어긴 곳을 찾지 못했다.

### 3NF (키가 아닌 칸에 딸린 칸이 없다)

**지킨 곳**: 계산할 수 있는 값(O · △ · X, 숙련도, 오답노트, 통계, 시험 범위)은 저장하지 않고 풀이 기록에서 계산한다(`src/types/schema.ts` 원칙 4, `20261115000000_solve_records.sql:2`). 블록에는 `subject_id`가 없다 — 목차(`nodes`)를 거쳐 과목을 찾는다.

**일부러 어긴 곳(같은 정보가 두 군데)**:

| 칸 | 무엇이 겹치나 | 이유 | 근거 |
|---|---|---|---|
| `text_marks` · `user_notes` · `user_text_edits` · `user_text_edit_versions`의 `subject_id` | 블록 · 단원을 따라가면 과목이 이미 정해진다 | **이유를 적은 주석 · 결정은 없음.** 코드로 확인되는 쓰임: 본인 줄 정책이 `can_read_subject(subject_id)`로 읽기 권한을 보고, 인덱스가 `(user_id, subject_id)`이고, API가 과목 단위로 읽는다(`GET /api/subjects/:id/marks`) | `20261110060000_text_marks.sql:13,19` |
| `quizzes.subject_id` | `node_id`를 따라가면 과목이 나온다 | `node_id`에 외래 키가 없어서(단원이 지워져도 문제는 남는다) 과목을 따로 붙들어야 한다 | 주석 `init.sql:141` |
| `access_requests.requester_name` · `requester_email` | `profiles`에 같은 값이 있다 | **이유 기록 없음** (수업 실습의 제보 표 구조를 본뜬 표라는 주석만 있다, `lab_accounts.sql:43`) | |
| `subjects.visibility`와 `published` | 공개 여부를 뜻하는 칸이 둘 | 처음 칸(`visibility`)을 지우지 않고 `published`를 더했다. 서버 · 화면 코드에서 `visibility`를 읽는 곳은 찾지 못했다 | **이유 기록 없음** |

### BCNF

따로 검토한 기록이 없다. 위 3NF의 예외가 그대로 예외다.

## 5. 외래 키를 일부러 걸지 않은 칸

| 칸 | 가리키는 것 | 이유 | 근거 |
|---|---|---|---|
| `quizzes.node_id` | 단원 | 단원을 지워도 풀이 기록이 달린 문제는 숨김(`retired`)으로 남아야 한다 | 주석 `init.sql:141` |
| `quiz_nodes.node_id` | 단원 | 위와 같다 | 주석 `init.sql:164` |
| `exams.scope_node_ids` | 단원들 | 단원이 지워져도 시험은 남는다 | 주석 `init.sql:35` |
| `block_revisions.base_revision_id` | 앞 버전 | 되돌리기로 지워질 수 있다(이력 표시용) | 주석 `init.sql:106` |
| `block_revisions.apply_job_id` | 반영 기록 | 반영 기록이 먼저 지워질 수 있다 | 주석 `init.sql:107` |
| `quizzes.block_ids` | 블록들 | 배열이라 걸 수 없다 | **이유 기록 없음** |
| `block_revisions.created_by` | 사람 | — | **이유 기록 없음** |
| `prompt_requests.lecture_session_id` · `material_id` | 수업 기록 · 자료 | — | **이유 기록 없음** (지금 읽지 않는 옛 흐름의 표) |
| `quiz_attempts.solve_id` | (같은 풀이를 묶는 번호) | 가리키는 표가 없다 — 한 번 푼 줄들을 묶는 값일 뿐이다 | 주석 `20261115000000_solve_records.sql:1` |

DB가 못 지키는 것은 다른 겹이 지킨다: 끊긴 문제는 `mend_quizzes`가 다시 잇거나 숨기고(12-08), 서버 테스트 `server/tests/migrations.postgres.ts`의 "장 다시 반영" 검사가 끊긴 문제가 남지 않는지 본다.

## 6. 쓰지 않지만 남겨 둔 표 · 칸

"쓰지 않는 표 · 칸은 남기는 게 기본"이다(`.claude/skills/ww-migrate/SKILL.md`) — 지우는 SQL은 되돌릴 수 없어서.

| 무엇 | 지금 | 근거 |
|---|---|---|
| `access_requests` · `access_grants` | 12-08부터 읽지 않는다(아주대 계정이면 신청 없이 만든다) | `open_make_shelf.sql:8`, `DECISIONS.md` 12-08 |
| `access_invites` | 첫 닉네임을 정할 때만 읽는다 | `docs/ARCHITECTURE.md` §3 |
| `profiles.role` · `status` · `display_name` | 옛 칸. 값을 새 칸으로 옮기고 남김 | 주석 `lab_accounts.sql:16` |
| `quiz_user_state.feedback_memo` | 옛 한 칸 메모. 새 화면은 `quiz_memos`를 쓴다 | `docs/ARCHITECTURE.md` §5 |
| `prompt_requests` | 서버 · 화면 코드에서 읽는 곳이 없다(옛 왕복 흐름의 요청 표). 옛 왕복 코드는 시험 뒤에 걷어내기로 했다 | `DECISIONS.md` 11-15 |

수업이 끝난 뒤 정리할 목록은 [`OPERATIONS.md`](OPERATIONS.md)의 "방치 자산" 표에 있다.

## 7. 이유 기록이 없어 못 쓴 곳 (모음)

1. `block_revisions.sources` · `nodes.sources`를 JSON 칸으로 둔 이유
2. `quizzes.block_ids`를 연결 표가 아니라 배열로 둔 이유
3. `subjects.schedule`, `materials.pages` · `page_chars` · `file_parts`, `block_revisions.media_keys`, `user_notes.media_paths`, `quizzes.accepted_answers`를 배열 · JSON으로 둔 이유
4. 내 기록 표 4개에 `subject_id`를 겹쳐 둔 이유(쓰임은 확인되지만 "그래서 넣었다"는 기록은 없음)
5. `access_requests`에 이름 · 이메일 사본을 둔 이유
6. `subjects.visibility`를 남겨 둔 이유
7. `block_revisions.created_by`, `prompt_requests.lecture_session_id` · `material_id`에 외래 키가 없는 이유
8. BCNF 검토
