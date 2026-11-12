# 로그인 · 권한 · Express API (D1)

강의 8주차 "웹 서비스 인증과 운영", 7주차 DB·RLS 구조를 그대로 따른다.

## 한눈에

```
브라우저 (Vercel)                          Express API (Render, server/)                Supabase
───────────────────                        ─────────────────────────────                ─────────────
publishable 키로 로그인만  ──Bearer 토큰──▶  isAuthenticated  getUser(토큰) → profiles ──▶ Auth · profiles (secret 키)
  구글 / 이메일                              requireApproved  status = approved
  /auth/callback                             requireAdmin     role = admin
  → exchangeCodeForSession                   라우트 ─ 열람·자기 기록 ──────────────────────▶ 사용자 토큰으로 → RLS 한 번 더
                                                   ─ 승인·거절 ─────────────────────────────▶ review_access_request RPC (한 트랜잭션)
```

- 토큰 없음·무효 → **401**, 로그인했지만 권한 없음 → **403** (`code`: `pending` · `rejected` · `not_admin` · `forbidden`).
- 사용자 id는 `req.auth.id`로만 정한다. 요청 본문의 `user_id`는 버린다.
- 열람·자기 기록은 **사용자 토큰으로** DB를 부른다 → 서버가 실수해도 RLS가 "공개 과목만 · 내 기록만"을 막는다(2중 방어).
- secret 키는 서버에서만: 토큰 확인, profiles 조회, 승인 함수, 과목 공개.

## 데이터 (supabase/migrations/20261112000000_auth_profiles.sql)

| 표·함수 | 내용 |
|---|---|
| `profiles` | id(= auth.users.id) · email · display_name · role `admin\|user`(기본 user) · status `pending\|approved\|rejected`(기본 pending) · reviewed_by · reviewed_at · created_at. 가입하면 트리거 `on_auth_user_created`가 만든다. 브라우저는 **읽기만**(본인 행, 관리자는 전부) — 스스로 admin이 되지 못하게 쓰기 권한이 없다 |
| `subjects.published` | 관리자가 과목마다 켠다. 켠 과목만 승인된 사용자가 읽는다 |
| `can_read_subject` | 주인 · public · **published + 승인됨**. 콘텐츠 표·Storage 읽기 정책이 모두 이걸 쓴다 |
| `user_notes` | 열람자의 포스트잇(사용자 기록): user_id · subject_id · node_id · block_id · markdown · created_at · updated_at. 본인 것만 |
| `review_access_request(reviewer, user, decision)` | 관리자 확인 → 대상 행 잠금(`for update`) → **이미 그 상태면 바꾸지 않고 그대로 돌려줌**(`changed: false`) → 아니면 status·reviewed_by·reviewed_at. service_role만 실행 |
| `is_admin()` · `is_approved()` | RLS 도우미 (definer) |

열람자가 할 수 있는 것: 공개 과목 보기 + 자기 기록(quiz_attempts · quiz_user_state · text_marks · user_notes). 수업 기록(lecture_sessions)·적용 기록은 주인만.

### 쓰기를 관리자만으로 (아직 안 올림)

`supabase/pending/20261112010000_admin_writes.sql` — `is_subject_owner()`에 `is_admin()`을 더해, 콘텐츠 쓰기·apply_plan·Storage 쓰기를 **승인된 관리자만** 하게 한다.
지금 과목 주인이 익명 계정이라 먼저 올리면 고칠 수 없게 된다 → **과목을 옮긴 뒤** `supabase/migrations/`로 옮겨 `db push`.

## API (server/)

| 메서드 · 경로 | 문 | 내용 |
|---|---|---|
| `GET /health` | 없음 | `{ ok: true }` |
| `GET /api/auth/me` | 로그인 | 내 프로필 (승인 대기여도 됨) |
| `GET /api/subjects` | 승인 | 관리자: 내 과목 전부 · 열람자: 공개 과목 |
| `GET /api/subjects/:id/snapshot` | 승인 | `get_snapshot` RPC 결과 그대로 |
| `POST /api/subjects/:id/signed-url` | 승인 | `{ path, download? }` → 그림·원본 서명 URL (경로 첫 폴더 = 과목) |
| `GET·POST /api/subjects/:id/marks`, `DELETE /api/marks` | 승인 | 펜 표시 |
| `POST /api/attempts` | 승인 | 풀이 (시도마다 한 줄) |
| `PUT /api/quiz-states/:quizId` | 승인 | 북마크·메모 |
| `GET·POST /api/subjects/:id/notes`, `PATCH·DELETE /api/notes/:id` | 승인 | 내 포스트잇 |
| `GET /api/admin/access-requests?status=pending` | 관리자 | 가입 요청 (익명 계정은 빼고) |
| `POST /api/admin/users/:id/approve` · `/reject` | 관리자 | 승인·거절 (중복 요청이면 `changed: false`) |
| `PATCH /api/admin/subjects/:id` | 관리자 | `{ published }` |

### 2단계: 관리자 쓰기 (얇게 감싸기)

콘텐츠 구조(schema.ts)가 바뀌어도 서버를 고치지 않게, 서버는 **허락 목록 + 사용자 토큰**만 본다. 병합 규칙·검사는 DB 함수와 `src/core`에 있다.

| 메서드 · 경로 | 내용 |
|---|---|
| `POST /api/admin/rpc/:fn` | 허락한 DB 함수에 본문을 그대로 (`apply_plan`, `undo_apply_job`, `delete_node`, `save_revision`, `create_postit`) |
| `GET /api/admin/rows/:table?col=값&order=col.desc&select=a,b` | 허락한 콘텐츠 표 읽기 (같음 조건만) |
| `POST /api/admin/rows/:table` | `{ rows, upsert?, select? }` 넣기 |
| `PATCH·DELETE /api/admin/rows/:table/:id` | 고치기(id·owner_id는 못 바꿈) · 지우기 |
| `POST /api/admin/storage/upload-url` | `{ path, upsert? }` → 서명 업로드 토큰. 브라우저가 Storage에 직접 올린다(45MB 원본이 서버를 거치지 않게) |
| `POST /api/admin/storage/remove` | `{ paths }` |

- 허락한 표: subjects · exams · class_events · nodes · content_blocks · block_revisions · quizzes · quiz_nodes · materials · assets · lecture_sessions · ai_apply_jobs · prompt_requests. 사용자 기록·profiles는 없다.
- 파일 경로 첫 폴더(과목 id)가 요청자 과목이어야 한다.
- 새 DB 함수를 쓰려면 `server/src/routes/adminWrites.ts`의 `ADMIN_RPCS`에 이름만 더한다.
- 브라우저의 직접 쓰기는 RLS(`admin_writes`: 승인된 관리자 + 주인)로 막는다. API도 사용자 토큰(authenticated)으로 부르므로 테이블 grant를 거두면 API도 막힌다 → grant는 그대로 두고 RLS로 막는다. 관리자 본인은 이론상 브라우저에서 직접 쓸 수 있지만, 앱은 모두 API로 간다.

오류 모양: `{ "error": { "code": "pending", "message": "관리자 승인을 기다리고 있어요." } }`

## 브라우저

| `VITE_DATA_SOURCE` | 로그인 | 데이터 |
|---|---|---|
| `mock` (기본) | 없음 | IndexedDB (개발·보드) |
| `supabase` | 있음 | Supabase에 직접 (관리자 혼자) |
| `api` | 있음 | 업무 데이터는 모두 Express API(`VITE_API_BASE_URL`). Supabase에는 로그인과 서명 URL 파일 올리기만 |

- 화면: `src/features/auth` — 로그인(구글 + 이메일 로그인/가입), 승인 대기·거절, 관리자 "가입 승인 · 과목 공개", 왼쪽 아래 계정 표시줄(로그아웃).
- `useViewer()` (`src/data/DataProvider.tsx`) → `{ profile, canEdit }`. 열람자는 `canEdit = false`.
- 열람자가 고치기를 부르면 HTTP 포트가 서버에 보내기 전에 막는다(`READ_ONLY_MESSAGE`). 서버·RLS도 어차피 막는다.
- 익명 로그인은 더 이상 하지 않는다.

## 사용자가 할 일 (비밀값은 직접 입력)

1. **구글 OAuth 클라이언트**: Google Cloud Console → API 및 서비스 → OAuth 동의 화면(외부, 앱 이름 WingWing) → 사용자 인증 정보 → OAuth 클라이언트 ID(웹 애플리케이션)
   - 승인된 리디렉션 URI: `https://uusizoqdyauqsupmcjkx.supabase.co/auth/v1/callback`
2. **Supabase Auth** (대시보드 → Authentication)
   - Sign In / Providers → Google 켜고 클라이언트 ID·시크릿 붙여넣기. Email은 켜 둔 채로(Confirm email 켬 권장)
   - URL Configuration → Site URL `https://wingwing-web.vercel.app`, Redirect URLs `https://wingwing-web.vercel.app/auth/callback`, `http://localhost:5173/auth/callback`
   - (과목을 옮긴 뒤) Anonymous sign-ins 끄기
3. **server/.env** (`server/.env.example` 복사): `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`(대시보드 → Project Settings → API Keys → Secret key)
4. **Render**: render.com 가입 → New → Blueprint → 이 저장소(`render.yaml`) → `SUPABASE_PUBLISHABLE_KEY`·`SUPABASE_SECRET_KEY` 입력 → 배포 뒤 주소(예: `https://wingwing-api.onrender.com`) 확인
5. **Vercel 환경변수**: `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=<Render 주소>` → 다시 배포
6. 첫 관리자·과목 옮기기 (아래)

## 첫 관리자 · 기존 과목

1. 관리자 구글 계정으로 사이트에 한 번 로그인 → 승인 대기 화면이 나오면 profiles 행이 생긴 것
2. `supabase/scripts/01_first_admin.sql` — 이메일을 넣고 실행 → role=admin, status=approved
3. 기존 과목 4개(익명 계정 소유)는 **옮기지 않고 그대로 둔다** (사용자 결정 2026-11-12: 생명과학·오픈소스는 새로 만든다). 필요하면 `supabase/scripts/02_transfer_subjects.sql`(한 트랜잭션, 지우지 않음)
4. `supabase/pending/20261112010000_admin_writes.sql`을 migrations로 옮겨 올리기 → 익명 계정은 더 이상 과목을 만들거나 고치지 못한다
5. 새 생명과학이 생기면 관리자 화면에서 "공개" 켜기

## 로컬에서 띄우기

```bash
cd server && npm install && cp .env.example .env   # 값은 직접
npm run dev                                        # http://localhost:4000
npm test                                           # 미들웨어 401/403 · 승인 중복 요청
# 루트 .env.local: VITE_DATA_SOURCE=api, VITE_API_BASE_URL=http://localhost:4000
npm run dev
```
