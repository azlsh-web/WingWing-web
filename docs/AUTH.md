# 로그인 · 권한 · Express API (D1)

강의 8주차 "웹 서비스 인증과 운영", 7주차 DB·RLS 구조를 그대로 따른다 (사용자 결정 2026-11-12).

## 한눈에

```
브라우저 (Vercel)                      Express API (Render, server/)                         Supabase
─────────────────                      ──────────────────────────────                        ────────
publishable 키로 로그인만               isAuthenticated  getUser(토큰) → profiles → req.auth   Auth
  구글 / 이메일          ─Bearer 토큰─▶  requireApproved  status = approved
  /auth/callback                        requireAdmin     role = admin
  → exchangeCodeForSession              컨트롤러          과목 읽기·고치기 권한 (access.ts)  ──secret 키──▶ DB · Storage
                                                         user_id = req.auth.id
서명 URL로 파일 받기·올리기  ◀────────  서버가 secret 키로 만든 서명 URL
```

- **브라우저는 DB에 직접 접근하지 않는다.** publishable 키는 로그인(Auth SDK)에만. 업무 데이터는 모두 Express API로 간다.
- **Express는 모든 DB 요청을 secret 키로** 한다. secret 키는 RLS를 건너뛰므로 권한은 서버가 전부 책임진다.
  - 미들웨어: `isAuthenticated` → `requireApproved` → `requireAdmin`. 토큰 없음·무효 **401**, 권한 없음 **403**.
  - 컨트롤러(`server/src/access.ts`): 과목 읽기 = 주인이거나 published + 승인됨. 과목 고치기 = 관리자이고 주인. 못 읽는 과목은 404(있는지조차 알리지 않음).
  - 자기 기록: `user_id = req.auth.id`로만 쓰고 읽는다. 요청 본문의 `user_id`·`owner_id`·`subject_id`는 버리고 서버가 채운다.
- **브라우저 직접 접근은 권한으로 막는다**: `supabase/pending/20261112030000_browser_lockdown.sql` (anon·authenticated의 표·함수 권한을 모두 거두고 Storage 정책을 없앤다). Render·Vercel 배포 뒤에 올린다.
- 그림·원본: 서버가 secret 키로 서명 URL(받기 1시간)·서명 업로드 URL(올리기)을 만든다. 45MB 원본이 서버를 거치지 않는다. 경로는 서버가 정한다(`<subject_id>/<asset_id>`, `<subject_id>/materials/<id>[.n]`).

### DB 함수를 "그 사람으로" — `run_as_user`

`get_snapshot`(내 풀이·메모만), `apply_plan`·`save_revision`…(내 과목인지)은 함수 안에서 `auth.uid()`를 본다. secret 키 요청에는 `auth.uid()`가 없으므로,
서버가 확인한 `req.auth.id`를 그 트랜잭션 동안만 `auth.uid()`로 넣고 원래 함수를 부른다 (`supabase/migrations/20261112020000_server_run_as.sql`, service_role만).
함수 본문(콘텐츠 모양)은 건드리지 않는다. 부를 수 있는 함수: get_snapshot · apply_plan · undo_apply_job · delete_node · save_revision · create_postit.

## 데이터 (supabase/migrations/20261112000000_auth_profiles.sql)

| 표·함수 | 내용 |
|---|---|
| `profiles` | id(= auth.users.id) · email · display_name · role `admin\|user`(기본 user) · status `pending\|approved\|rejected`(기본 pending) · reviewed_by · reviewed_at · created_at. 가입하면 트리거 `on_auth_user_created`가 만든다 |
| `subjects.published` | 관리자가 과목마다 켠다. 켠 과목만 승인된 사용자가 읽는다 |
| `user_notes` | 열람자의 포스트잇(사용자 기록): user_id · subject_id · node_id · block_id · markdown · created_at · updated_at |
| `review_access_request(reviewer, user, decision)` | 한 트랜잭션: 관리자 확인 → 대상 행 잠금(`for update`) → **이미 그 상태면 바꾸지 않고 그대로 돌려줌**(`changed: false`) → 아니면 status·reviewed_by·reviewed_at. service_role만 |

같은 파일의 RLS 변경(`can_read_subject`에 published, `profiles_read` 등)은 브라우저 직접 접근 시절의 2중 장치다. 잠금 뒤에는 브라우저가 표에 닿지 않으므로 서버 검사만 남는다.

## API (server/)

열람·자기 기록 (승인된 사람):

| 메서드 · 경로 | 내용 |
|---|---|
| `GET /health` | `{ ok: true }` (로그인 없음) |
| `GET /api/auth/me` | 내 프로필 (승인 대기여도 됨) |
| `GET /api/subjects` | 관리자: 내 과목 전부 · 열람자: 공개 과목 |
| `GET /api/subjects/:id/snapshot` | `get_snapshot`을 나로 부른 결과. 주인이 아니면 `lectures`(전사본)는 비운다 |
| `POST /api/subjects/:id/signed-url` | `{ path, download? }` → 그림·원본 서명 URL |
| `GET·POST /api/subjects/:id/marks`, `DELETE /api/marks` | 펜 표시 |
| `POST /api/attempts` | 풀이 (시도마다 한 줄) |
| `PUT /api/quiz-states/:quizId` | 북마크·메모 |
| `GET·POST /api/subjects/:id/notes`, `PATCH·DELETE /api/notes/:id` | 내 포스트잇 |

관리자 (requireAdmin + 내 과목):

| 기능 | 메서드 · 경로 |
|---|---|
| 가입 요청 · 승인 · 거절 | `GET /api/admin/access-requests?status=pending`, `POST /api/admin/users/:id/approve` · `/reject` |
| 과목 만들기(+시험) · 고치기(공개 포함) · 지우기 · 순서 | `POST /api/admin/subjects`, `PATCH·DELETE /api/admin/subjects/:id`, `PUT /api/admin/subjects/order` |
| 시험 · 달력(휴강·보강·시간 변경) | `POST /api/admin/subjects/:id/exams` · `/class-events` (id 있으면 고치기), `DELETE /api/admin/exams/:id` · `/class-events/:id` |
| 목차 이름 · 지우기 | `PATCH·DELETE /api/admin/nodes/:id` |
| 블록 고치기·되돌리기 · 버전 기록 · 포스트잇 · 지우기 | `POST·GET /api/admin/blocks/:id/revisions`, `POST /api/admin/nodes/:id/postits`, `DELETE /api/admin/blocks/:id` |
| 문제 지우기(retired) | `POST /api/admin/quizzes/:id/retire` |
| 수업 기록 | `POST /api/admin/subjects/:id/lectures`, `DELETE /api/admin/lectures/:id` |
| 🪄 반영 · 되돌리기 · 기록 | `POST /api/admin/subjects/:id/apply`, `POST /api/admin/apply-jobs/:id/undo`, `GET /api/admin/subjects/:id/apply-jobs` |
| 자료 | `POST /api/admin/subjects/:id/materials/upload-urls` → 올리기 → `POST /api/admin/subjects/:id/materials`, `GET /api/admin/materials/:id/pages`, `DELETE /api/admin/materials/:id` |
| 그림 | `POST /api/admin/subjects/:id/assets/upload-url` → 올리기 → `POST /api/admin/subjects/:id/assets`, 빈 자리 채우기 `POST /api/admin/assets/:id/fill-url` → `/filled` |
| 실패한 업로드 치우기 | `POST /api/admin/subjects/:id/files/remove` |

오류 모양: `{ "error": { "code": "pending", "message": "관리자 승인을 기다리고 있어요." } }`

### 왜 칸을 하나하나 묶지 않는가

엔드포인트는 기능별로 나눴지만(강의의 "화면 → 등록 요청(API) → DB"), 과목 정보·시험·수업 기록·🪄 계획(ApplyPlan)의 **세부 칸**은 서버가 일일이 검사하지 않는다.
열 이름 형식만 보고 DB에 넘기고, 값은 DB 제약·`apply_plan`·`src/core`(planApply·zod 검증)가 검사한다. 이유: Lead가 콘텐츠 구조(개념 항목 블록·출처·펫쌤 설명·문제 연결)를 바꾸는 중이라,
서버가 칸을 묶으면 구조가 바뀔 때마다 서버도 고쳐야 한다. 대신 **누가·어느 과목에** 쓰는지는 서버가 전부 정한다(주인·과목·사용자 칸은 서버가 채우고, 경로도 서버가 정한다).
범용 통로("아무 표에 아무 행")는 두지 않는다.

## 브라우저

| `VITE_DATA_SOURCE` | 로그인 | 데이터 |
|---|---|---|
| `mock` (기본) | 없음 | IndexedDB (개발·보드) |
| `api` | 있음 | 모두 Express API (`VITE_API_BASE_URL`). Supabase에는 로그인과 서명 업로드만 |
| `supabase` | 있음 | 옛 방식(브라우저가 DB에 직접). 잠금 마이그레이션 뒤에는 동작하지 않는다 |

- 화면 `src/features/auth`: 로그인(구글 + 이메일 로그인/가입), 승인 대기·거절, 관리자 "가입 승인 · 과목 공개", 왼쪽 아래 계정 표시줄(로그아웃).
- `useViewer()` (`src/data/DataProvider.tsx`) → `{ profile, canEdit }`. 열람자는 `canEdit = false`.
- 열람자가 고치기를 부르면 HTTP 포트가 서버에 보내기 전에 막는다. 서버도 403.

## 사용자가 할 일 (비밀값은 직접 입력)

1. **구글 OAuth 클라이언트**: Google Cloud Console → API 및 서비스 → OAuth 동의 화면(외부) → 사용자 인증 정보 → OAuth 클라이언트 ID(웹)
   - 승인된 리디렉션 URI: `https://uusizoqdyauqsupmcjkx.supabase.co/auth/v1/callback`
2. **Supabase Auth**: Providers → Google 켜고 ID·시크릿. Email은 켠 채로(Confirm email 권장). URL Configuration → Site URL `https://wingwing-web.vercel.app`, Redirect URLs `https://wingwing-web.vercel.app/auth/callback`, `http://localhost:5173/auth/callback`. Anonymous sign-ins 끄기
3. **server/.env** (`server/.env.example` 복사): `SUPABASE_SECRET_KEY` (Project Settings → API Keys → Secret key)
4. **Render**: New → Blueprint → 이 저장소(`render.yaml`) → `SUPABASE_SECRET_KEY` 입력 → 주소 확인(예: `https://wingwing-api.onrender.com`)
5. **Vercel 환경변수**: `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=<Render 주소>` → 다시 배포
6. 배포 확인 뒤 `supabase/pending/20261112030000_browser_lockdown.sql`을 migrations로 옮겨 올리기

## 첫 관리자 · 기존 과목

1. 관리자 구글 계정으로 사이트에 한 번 로그인 → 승인 대기 화면 = profiles 행이 생김
2. `supabase/scripts/01_first_admin.sql` (이메일을 넣어) → role=admin, status=approved
3. `supabase/pending/20261112010000_admin_writes.sql` → migrations로 옮겨 올리기 (잠금 전까지 브라우저 직접 쓰기도 관리자만)
4. 기존 과목 4개(익명 계정 소유)는 **옮기지 않고 그대로 둔다** (사용자 결정 2026-11-12). 필요하면 `supabase/scripts/02_transfer_subjects.sql`(한 트랜잭션, 지우지 않음)
5. 새 생명과학이 생기면 관리자 화면에서 "공개" 켜기

## 로컬에서 띄우기

```bash
cd server && npm install && cp .env.example .env   # SUPABASE_SECRET_KEY는 직접
npm run dev                                        # http://localhost:4000
npm test                                           # 미들웨어 401/403 · 승인 중복 · 내 과목만 · user_id
# 루트 .env.local: VITE_DATA_SOURCE=api, VITE_API_BASE_URL=http://localhost:4000
npm run dev
```
