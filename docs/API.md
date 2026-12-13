# API 표와 응답 · 오류 약속

> 수업 6주차 "REST API 설계"(주소 = 자원, 메서드 = 행위, 상태 코드, 응답 틀 한 곳)에 맞춘 문서다.
> `server/src/routes/*.ts`와 `server/src/app.ts`를 직접 읽고 썼다(2026-12-11). 주소가 늘면 이 표도 고친다 — 대조 절차는 `.claude/skills/ww-route-check/SKILL.md`.
> 표 관계는 [`ERD.md`](ERD.md), 로그인 흐름은 [`AUTH.md`](AUTH.md).

서버 주소: 운영 `https://wingwing-api.onrender.com`(`render.yaml`), 로컬 `http://localhost:3000`. `/health` · `/health/db`만 빼고 모두 `/api` 아래다.
주소는 모두 119개다(로그인 없이 3 · 로그인 뒤 96 · 관리자만 20 — `node .claude/skills/ww-route-check/scripts/check-routes.mjs`, 2026-12-12 함께 만드는 사람 · 자유 그룹을 더한 뒤). 아래 표는 같은 자원의 주소를 한 줄로 묶었다.

## 1. 권한 낱말

| 표의 낱말 | 뜻 | 검사하는 곳 |
|---|---|---|
| 없음 | 로그인 없이 된다 | — |
| 로그인 | 토큰이 맞고 활성 계정 | `isAuthenticated` (`server/src/middleware/auth.middleware.ts`) |
| 열람 | 로그인 + 아주대 계정(`@ajou.ac.kr`) 또는 관리자 | `requireApproved` |
| 만들기 | 열람과 같은 사람(2026-12-08부터 신청 · 승인 없음) | `requireMaker` |
| 주인 | 만들기 + 그 과목의 `owner_id`가 나 — 아니면 **404** | 서비스의 `requireOwn` (`server/src/services/access.service.ts`) |
| 고치기 | 주인이거나 함께 만드는 사람(`subject_members`) — 아니면 **404** (2026-12-12 역할 층) | 서비스의 `requireEdit` |
| 읽을 수 있는 과목 | 내 과목 · 함께 만드는 과목 · 내 그룹에 든 과목 · 공개된 과목 — 아니면 **404** | 서비스의 `requireRead` |
| 그룹 담당 · 그룹 사람 | `study_groups.leader_id`가 나 · `study_group_members`에 내가 있다 — 아니면 **404** | `people.service`의 `requireLeader` · `requireGroupMember` |
| 관리자 | `profiles.user_type = 'admin'` | `requireAdmin` |

## 2. 주소 표

성공 코드: 표에 따로 없으면 **200**. 만들면 **201**, 돌려줄 내용이 없으면 **204**.

### 2-1. 상태 · 로그인 (`/health`, `/api/auth`)

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| GET | `/health` | 서버가 살아 있는지 (`{ status: "ok" }`). Render 상태 확인과 10분마다 깨우기가 부른다 | 없음 | 200 |
| GET | `/health/db` | DB까지 닿는지(하루 한 번 예약 작업이 불러 DB가 잠들지 않게). 1분 안에 다시 오면 DB에 묻지 않는다 | 없음 | 200 |
| GET | `/api/auth/providers` | 로그인 공급자가 켜져 있는지 | 없음 | 200 |
| GET | `/api/auth/me` | 토큰의 주인(나)과 역할 · 권한 | 로그인 | 200 |
| POST | `/api/auth/logout` | 이 토큰 하나를 만료 시각까지 거부한다(로그아웃 뒤 훔친 토큰이 통하지 않게) | 로그인 | 204 |

### 2-2. 사용자 (`/api/users`)

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| GET | `/api/users/profile` | 내 프로필 | 로그인 | 200 |
| PUT | `/api/users/profile` | 닉네임 · 보기 설정 고치기 | 로그인 | 200 |
| DELETE | `/api/users/account` | 내 계정 비활성화(지우지 않는다) | 로그인 | 200 |
| POST | `/api/users/presence` | 접속 상태 알리기(내 것만) | 로그인 | 204 |
| GET | `/api/users/presence` | 접속 현황: 2분 30초 안에 접속한 사람의 닉네임 · 과목 · 단원(못 보는 과목은 이름을 숨김, 실명 · 이메일 · id 없음) | 아주대 계정 | 200 |
| GET | `/api/users/all` | 사용자 목록 | 관리자 | 200 |
| PUT | `/api/users/:userId/type` | 역할 바꾸기(학생 ↔ 관리자) | 관리자 | 200 |
| GET · POST | `/api/users/invites` | 미리 등록한 명단 보기 · 더하기(지금은 첫 닉네임에만 쓴다) | 관리자 | 200 |
| DELETE | `/api/users/invites/:email` | 명단에서 빼기 | 관리자 | 200 |

### 2-3. 과목 보기와 내 기록 (`/api/subjects` 등)

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| GET | `/api/subjects` | 내 과목 + 함께 만드는 과목 + 내 그룹 과목 + 내가 담은 공개 과목. 줄마다 `my_role` | 열람 | 200 |
| GET | `/api/subjects/public` | 🔍 지금 공개된 남의 과목 + 담았는지 | 열람 | 200 |
| PUT · DELETE | `/api/subjects/:id/shelf` | 과목 담기 · 빼기(내 홈에만) | 열람 | 204 |
| GET | `/api/subjects/calendars` | 홈 카드 · 달력에 쓸 것만 | 열람 | 200 |
| GET | `/api/subjects/home-stats` | 홈 요약: 내 풀이 줄 · 지금 쓰는 문제 · 지난 단원 이름(본인 기록만) | 열람 | 200 |
| GET | `/api/subjects/:id/snapshot` | 과목 하나 전체(목차 · 글 · 문제 · 내 풀이) | 열람 + 읽을 수 있는 과목 | 200 |
| GET | `/api/subjects/:id/snapshot?view=study` | 과목 화면 1차: 위에서 문제 본문(지문 · 선지 · 해설)과 수업 기록을 뺀 것 | 열람 + 읽을 수 있는 과목 | 200 |
| GET | `/api/subjects/:id/quizzes` | 과목 화면 2차: 보이는 문제의 본문(id로 맞춰 붙인다) | 열람 + 읽을 수 있는 과목 | 200 |
| POST | `/api/subjects/:id/signed-url` · `/signed-urls` | 그림 · 파일을 받을 잠깐 쓰는 주소(여러 장 한 번에) | 열람 + 읽을 수 있는 과목 | 200 |
| GET · POST | `/api/subjects/:id/marks` | 내 펜(형광펜 · 밑줄) 보기 · 긋기 | 열람 | 200 · 201 |
| DELETE | `/api/marks` | 내 펜 지우기 | 열람 | 204 |
| GET · PUT · DELETE | `/api/subjects/:id/text-edits` | ✏️ 내 화면 글 보기 · 저장 · 원래대로 | 열람 | 200 · 200 · 204 |
| GET | `/api/subjects/:id/text-edits/versions` | 🕘 내 버전 목록 | 열람 | 200 |
| GET · POST | `/api/subjects/:id/notes` | 내 포스트잇 보기 · 붙이기 | 열람 | 200 · 201 |
| POST | `/api/subjects/:id/notes/upload-url` | 포스트잇 그림을 올릴 주소 | 열람 | 200 |
| PATCH · DELETE | `/api/notes/:id` | 내 포스트잇 고치기 · 지우기 | 열람 | 200 · 204 |
| POST | `/api/attempts` | 풀이 한 줄 쌓기(선지를 고를 때마다) | 열람 | 201 |
| PUT | `/api/quiz-states/:quizId` | 별표 | 열람 | 200 |
| PUT · DELETE | `/api/quiz-memos/:id` | 연습장 한 장 저장 · 지우기 | 열람 | 200 · 204 |
| GET | `/api/subjects/:id/resume` | ▶ 이어서(유형마다 고른 값 · 풀던 자리) | 열람 | 200 |
| PUT | `/api/subjects/:id/resume/:format` | ▶ 이어서 저장 | 열람 | 200 |
| POST | `/api/subjects/:id/my-quizzes` | 내가 만든 문제 저장(나만 보임) | 열람 | 201 |
| PUT | `/api/my-quizzes/:quizId/share` | 내 문제 공유 신청 · 취소 | 열람(만든 사람) | 204 |
| POST | `/api/my-quizzes/:quizId/retire` | 내 문제 빼기(지우지 않고 숨김) | 열람(만든 사람) | 204 |
| POST | `/api/my-quizzes/:quizId/report` | 🚩 문제 신고 | 열람 | 204 |

### 2-3-1. 요금제 · 테스트 결제 · AI에게 물어보기 (`/api/billing`, `/api/quizzes`)

설계와 이유는 [`MONETIZATION.md`](MONETIZATION.md) · [`AI_FEATURE.md`](AI_FEATURE.md).

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| GET | `/api/billing` | 요금제 표(값 · 한도) + 내 요금제와 끝나는 날 + 오늘 쓴 AI 횟수 + AI · 결제가 준비됐는지 | 열람 | 200 |
| POST | `/api/billing/orders` | 주문 만들기. 본문은 `{ plan }`뿐 — **금액은 서버가 요금제 표에서 정해 저장한다** | 열람 | 201 |
| POST | `/api/billing/confirm` | 결제창에서 돌아온 `{ paymentKey, orderId, amount }`를 주문과 대조한 뒤 결제사에 승인 요청 → 이용권 30일. 두 번 보내도 결과는 하나 | 열람(내 주문 — 아니면 404) | 200 |
| POST | `/api/billing/webhook` | 결제사가 부르는 주소. 본문을 믿지 않고 `paymentKey`로 결제사에 다시 조회한 결과로만 이용권을 켜고 끈다. 모르는 내용도 200(다시 보내지 않게) | **없음**(결제사는 로그인하지 않는다 — 대신 재조회 · 서명 검사 · IP당 1분 120번) | 200 |
| POST | `/api/quizzes/:quizId/ask` | 답을 확인한 문제에 대해 AI에게 묻기. 본문은 `{ question }`(300자). 응답은 JSON이 아니라 **`text/event-stream`**: `event: delta`(글 조각) … `event: done`(남은 횟수 · 근거 블록) 또는 `event: error` | 열람 + 읽을 수 있는 과목 + 내 풀이 기록이 있는 문제 | 200 |

이 묶음에서 쓰는 코드: 금액이 주문과 다름 **400**, 답을 확인하기 전 · 앞 답을 받는 중 **409**, 하루 횟수를 다 씀 **429**, 키가 없거나 테스트 키가 아님 **503**("준비 중"), 결제사 · AI가 답하지 않음 **502 · 504**, AI가 답할 수 없는 질문 **422**.

### 2-4. 과목 만들기 · 고치기 (`/api/admin`)

주소는 `/api/admin`이지만 **관리자 전용이 아니다.** 과목 주인이 쓰는 통로다(주소를 바꾸면 화면 통로가 다 바뀌어 예전 이름을 그대로 뒀다 — `server/src/routes/admin.routes.ts:5-6`). 관리자만 되는 줄은 권한 칸에 "관리자"라고 적었다.

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| POST | `/api/admin/subjects` | 과목 만들기(한 사람 1개, 넘으면 409) | 만들기 | 201 |
| PATCH | `/api/admin/subjects/:id` | 과목 정보 고치기 · 내 과목 공개 내리기(공개 켜기는 403 — 신청으로) | 주인 | 200 |
| PUT | `/api/admin/subjects/order` | 홈의 과목 순서 | 만들기 | 204 |
| DELETE | `/api/admin/subjects/:id` | 과목 지우기 | 주인 | 204 |
| POST | `/api/admin/subjects/:id/publish-request` | 공개 신청 | 주인 | 200 |
| DELETE | `/api/admin/subjects/:id/publish-request` | 공개 신청 취소 | 주인 | 200 |
| GET | `/api/admin/publish-requests` | 기다리는 공개 신청 목록 | 관리자 | 200 |
| GET | `/api/admin/subjects/:id/members` | 주인 + 함께 만드는 사람(닉네임만) | 고치기 | 200 |
| POST | `/api/admin/subjects/:id/members` | 함께 만드는 사람 넣기 `{ email }` — 로그인한 적 있는 아주대 계정만(없으면 404), 10명까지(넘으면 409). `limits.invite` | 주인 | 201 |
| DELETE | `/api/admin/subjects/:id/members/:userId` | 빼기 — 주인은 누구든, 함께 만드는 사람은 자기만(나가기) | 주인 · 본인 | 204 |
| PUT | `/api/admin/subjects/:id/group` | 내 과목을 내가 든 그룹에 넣기 `{ group_id }` · 빼기 `{ group_id: null }` | 주인 | 200 |
| POST | `/api/admin/subjects/:id/publish/approve` · `/publish/reject` | 공개 승인 · 거절(기다리는 신청이 아니면 409) | 관리자 | 200 |
| GET | `/api/admin/subjects/all` | 🛠 누가 어떤 과목을 갖고 있나(비공개 포함) | 관리자 | 200 |
| PUT | `/api/admin/subjects/:id/owner` | 🛠 과목 주인 바꾸기 | 관리자 | 200 |
| GET | `/api/admin/subjects/:id/storage` | 과목 저장 공간 사용량 | 고치기 · 관리자 | 200 |
| PUT | `/api/admin/subjects/:id/storage-limit` | 🛠 과목 용량 한도(50~2000MB) | 관리자 | 200 |
| POST | `/api/admin/subjects/:id/exams` · `/class-events` · `/lectures` | 시험 · 달력 일정 · 수업 기록 저장(새로 만들면 201, 고치면 200) | 고치기 | 201 · 200 |
| DELETE | `/api/admin/exams/:id` · `/class-events/:id` · `/lectures/:id` | 위 셋 지우기 | 고치기 | 204 |
| PUT | `/api/admin/subjects/:id/nodes/order` | 목차 순서(같은 부모 아래 형제 전부) | 고치기 | 204 |
| PATCH · DELETE | `/api/admin/nodes/:id` | 목차 이름 고치기 · 지우기 | 고치기 | 204 |
| POST | `/api/admin/nodes/:id/postits` | 공식 포스트잇 블록 만들기 | 고치기 | 201 |
| GET · POST | `/api/admin/blocks/:id/revisions` | 블록 버전 목록 · 새 버전 저장 | 고치기 | 200 · 201 |
| DELETE | `/api/admin/blocks/:id` | 블록 지우기 | 고치기 | 204 |
| POST | `/api/admin/quizzes/:id/retire` | 문제 숨기기(기록이 달려 지우지 않는다) | 고치기 | 204 |
| GET | `/api/admin/quiz-requests` | 내 과목에 온 문제 공유 신청 | 고치기 | 200 |
| POST | `/api/admin/quizzes/:id/review` | 공유 신청 받기 · 돌려보내기 | 고치기 | 204 |
| GET | `/api/admin/quiz-reports` | 🚩 신고된 문제 | 고치기 | 200 |
| POST | `/api/admin/quiz-reports/:id/resolve` | 신고 처리 | 고치기 | 204 |
| GET | `/api/admin/users/:userId/subjects/:subjectId/snapshot` · `/marks` · `/notes` · `/edits` | 👁 이 사람으로 보기(읽기만) | 관리자 | 200 |
| GET · PUT | `/api/admin/subjects/:id/workbench` | 🪄 작업대 읽기 · 저장(마지막으로 읽은 뒤 바뀌었으면 409) | 고치기 | 200 |
| POST | `/api/admin/subjects/:id/apply` | 🪄 반영(DB 함수 하나 = 트랜잭션 하나) | 고치기 | 200 |
| POST | `/api/admin/subjects/:id/kept` | 다시 반영하면 남을 블록 · 단원 미리보기 | 고치기 | 200 |
| GET | `/api/admin/subjects/:id/apply-jobs` | 반영 기록 | 고치기 | 200 |
| POST | `/api/admin/apply-jobs/:id/undo` | 반영 되돌리기 | 고치기 | 204 |
| POST | `/api/admin/subjects/:id/materials/upload-urls` | 원본 자료를 올릴 주소(조각 수만큼) | 고치기 | 200 |
| POST | `/api/admin/subjects/:id/materials` | 올린 자료 등록(먼저 파일을 검사한다) | 고치기 | 201 |
| GET · PUT | `/api/admin/materials/:id/pages` | 자료의 쪽 글 읽기 · 저장(글자 인식 결과) | 고치기 | 200 |
| PATCH · DELETE | `/api/admin/materials/:id` | 자료 정보 고치기 · 지우기 | 고치기 | 204 |
| POST | `/api/admin/subjects/:id/assets/upload-url` | 그림을 올릴 주소 | 고치기 | 200 |
| POST | `/api/admin/subjects/:id/assets` | 올린 그림 등록 | 고치기 | 201 |
| POST | `/api/admin/assets/:id/fill-url` · `/filled` | 자리만 있던 그림에 파일 채우기(주소 받기 → 채웠다고 알리기) | 고치기 | 200 |
| POST | `/api/admin/subjects/:id/files/remove` | 과목 폴더의 파일 지우기 | 고치기 | 204 |

### 2-4-1. 자유 그룹 (`/api/groups`, 2026-12-12 역할 층)

누구나 만들고 만든 사람이 담당이다. 그룹에 든 과목은 그룹 사람이 공개 승인 없이 읽는다(고치기는 못 함).

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| GET | `/api/groups` | 내가 든 그룹 · 사람(닉네임) · 든 과목 | 열람 | 200 |
| POST | `/api/groups` | 그룹 만들기 `{ name }` — 한 사람이 담당하는 그룹 3개까지(관리자는 없음, 넘으면 409) | 열람 | 201 |
| DELETE | `/api/groups/:id` | 그룹 지우기(든 과목은 남고 그룹 칸만 빈다) | 담당 · 관리자 | 204 |
| POST | `/api/groups/:id/members` | 사람 넣기 `{ email }` — 100명까지. `limits.invite` | 담당 | 201 |
| DELETE | `/api/groups/:id/members/:userId` | 사람 빼기 · 나가기(담당은 못 나감 — 400). 빠진 사람의 과목은 그룹에서 같이 빠진다 | 담당 · 본인 | 204 |
| DELETE | `/api/groups/:id/subjects/:subjectId` | 그룹에서 과목 빼기 | 담당 | 204 |

### 2-5. 옛 흐름 — 주소는 남아 있고 화면은 쓰지 않는다 (`/api/access-requests`)

2026-12-08에 만들기 신청 · 승인을 없앴다. 표와 주소는 지우지 않았다([`ERD.md`](ERD.md) 6절, [`OPERATIONS.md`](OPERATIONS.md) 방치 자산).

| 메서드 | 경로 | 하는 일 | 권한 | 성공 |
|---|---|---|---|---|
| POST | `/api/access-requests` | 신청 | 로그인 | 201 |
| GET | `/api/access-requests/mine` | 내 신청 | 로그인 | 200 |
| GET | `/api/access-requests` · `/:id` | 목록 · 하나 | 관리자 | 200 |
| POST | `/api/access-requests/:id/approve` | 승인(한 트랜잭션, 두 번 보내도 결과는 하나) | 관리자 | 200 |
| PUT | `/api/access-requests/:id` | 거절 | 관리자 | 200 |
| DELETE | `/api/access-requests/:id` | 지우기 | 관리자 | 204 |

## 3. 응답 · 오류 틀 약속

### 성공

| 어디 | 모양 | 왜 다른가 |
|---|---|---|
| 과목 · 기록 · 만들기(`/api/subjects`, `/api/admin`, `/api/attempts` …) | `{ "data": … }` | — |
| 로그인 · 사용자(`/api/auth/me`, `/api/users/*`) | `{ "success": true, "data": { "user": … } }` | 수업 8주차 실습 서버의 모양을 그대로 따랐다([`AUTH.md`](AUTH.md)) |
| 내용 없음 | 204, 본문 없음 | — |

성공 틀이 둘인 것은 지금 그대로 둔다. 하나로 합치려면 화면의 `src/services/authApi.ts`와 테스트를 함께 바꿔야 한다(지금은 하지 않는다).

### 오류 — 틀 하나

```json
{ "success": false, "message": "사람이 읽는 문구", "error": { "message": "같은 문구" } }
```

만드는 곳은 `server/src/middleware/error.middleware.ts` 한 군데다. 서비스 · 미들웨어는 `HttpError(코드, 문구)`를 던지기만 한다.

| 코드 | 언제 | 예 |
|---|---|---|
| 400 | 입력이 틀림(형식 · 길이 · 모르는 칸 · 깨진 JSON) | `server/src/utils/input.ts` |
| 401 | 토큰이 없거나 만료 · 위조 | "로그인이 필요합니다." |
| 403 | 로그인은 했지만 그 일을 할 수 없음(아주대 아님 · 관리자 아님 · 비활성 · 공개를 직접 켜려 함) | "관리자 권한이 필요합니다." |
| 404 | 없음 — **남의 과목 · 못 읽는 과목도 404**(있다는 것을 알려 주지 않는다) | "Subject not found" |
| 409 | 지금 상태와 맞지 않음(요금제의 과목 수를 넘김, 기다리는 신청이 아님, 작업대가 그사이 바뀜, 마지막 관리자 강등, 답을 확인하기 전에 AI에게 물음) | "답을 확인한 뒤에 물어볼 수 있어요." |
| 413 | 본문이 너무 큼(`/api/admin/`은 25MB, 나머지 5MB) 또는 과목 용량 한도 넘음 | |
| 429 | 너무 자주 부름. `Retry-After` 헤더에 기다릴 초 | 토큰당 600번/분, IP당 1,500번/분, 올리기 120번/10분, 신청 5번/10분, 저장 60번/분, AI에게 물어보기 10번/분(+ 요금제의 하루 횟수), 주문 10번/10분, 웹훅 IP당 120번/분 |
| 500 | 예상 못 한 오류 — 내부 글은 숨기고 "서버 오류가 발생했습니다."만 보낸다(원문은 서버 로그) | |
| 422 | AI가 답할 수 없는 질문(안전 필터) | "이 질문에는 답할 수 없어요. 문제에 대한 질문으로 바꿔 주세요." |
| 502 · 504 | 바깥 서비스(결제사 · AI)가 틀린 답을 주거나 시간 안에 답하지 않음. 원문은 숨긴다 | "AI가 답하는 데 너무 오래 걸려요. 잠시 뒤 다시 물어봐 주세요." |
| 503 | Supabase · 인증 서버에 닿지 못함(로그인 오류와 구별). AI · 결제 키가 없어 기능이 준비 중일 때도 | "인증 서버에 연결할 수 없습니다." |

### 2026-12-11에 맞춘 것 (L-course-server)

없는 주소(404) · 요청 제한(429)도 위 오류 틀 하나로 답한다(전에는 미들웨어가 저마다 다른 모양으로 답했다). 같은 날 요청 한 줄 로그(메서드 · 경로 · 상태 · 걸린 시간 · 사용자 id만), 풀이 · 포스트잇의 중복 전송 막기(화면이 정한 id), 공개 검토 기록 표가 들어갔다.

## 4. 동작 주소를 명사로 바꾸지 않은 이유

수업은 "주소는 명사, 행위는 메서드"를 가르쳤다. WingWing의 주소는 대부분 그렇다(`subjects`, `notes`, `marks`, `shelf`, `resume`). 하지만 **동작이 든 주소**가 있다: `approve` · `reject` · `publish-request` · `retire` · `review` · `resolve` · `report` · `apply` · `undo` · `kept` · `filled` · `files/remove`.

- **이유를 적은 결정 기록은 없었다**(`DECISIONS.md`에 없음). 아래는 코드에서 확인되는 사실이다.
- 이 주소들이 하는 일은 "칸 하나 고치기"가 아니다. `apply`는 목차 · 블록 · 버전 · 문제를 DB 함수 하나로 한꺼번에 넣고(`apply_plan`), `undo`는 그 반영을 통째로 되돌리고, 옛 `approve`는 권한 만들기 + 신청 상태 바꾸기를 한 트랜잭션으로 한다. `PATCH`로 칸을 고치는 모양으로 바꾸면 "무엇이 함께 바뀌는지"가 주소에서 사라진다.
- `PATCH /api/admin/subjects/:id`로 `published: true`를 보내면 403이다(`content.service.ts`). 공개는 "칸 고치기"가 아니라 신청 → 승인이라는 절차라서, 칸 고치기 통로를 일부러 막고 절차 주소를 따로 뒀다.
- 옛 `approve`는 수업 실습의 제보 승인 구조를 본뜬 것이다(`server/src/routes/access-requests.routes.ts`의 머리 주석 "실습의 submissions.routes와 같은 구조").
- 바꾸는 값(이 문서의 판단): 제출한 화면과 서버가 이 주소로 맞물려 있어, 이름만 바꾸는 일은 화면 통로(`src/services/api.ts` · `src/data/http/httpPort.ts`)와 테스트를 모두 건드린다.
- 굳이 고친다면 후보는 `POST …/files/remove` → `DELETE …/files` 하나다(대조표 `06-07.md`). `POST`로 둔 이유 기록은 없다.

## 5. 새 주소를 더할 때

1. 라우트에 권한 미들웨어를 붙이고, "내 것인가"는 서비스에서 `requireOwn` · `requireRead`로 다시 본다.
2. `server/tests/api.test.ts`의 주소 목록(`adminRoutes` · `ownerRoutes` · `viewerRoutes`)에 더한다 — 401 · 403 검사가 저절로 돈다. 응답이 JSON이 아닌 주소(`…/ask`)는 자기 테스트 파일에서 401 · 403을 본다(`server/tests/ask.test.ts`). 로그인 없이 여는 주소는 `check-routes.mjs`의 `PUBLIC`에 이유와 함께 적는다.
3. 이 문서의 표에 한 줄 더한다.
4. 순서와 검사 명령은 `.claude/skills/ww-route-check/SKILL.md`, 보안 점검은 [`SECURITY.md`](SECURITY.md)의 새 기능 체크리스트.
