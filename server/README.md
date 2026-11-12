# WingWing API 서버

8주차 서버 실습([pwd-week8-server](https://github.com/ajou-hyunseok-oh/pwd-week8-server))과 같은 구조로 만든 Express + TypeScript API입니다.
Supabase Auth로 로그인한 사용자의 Bearer 토큰을 검증하고, **열람 신청 → 관리자 승인 → 과목 열람**과 관리자 쓰기를 처리합니다.

| 구성 요소 | 담당 |
| --- | --- |
| 브라우저의 Supabase SDK | 가입·로그인 요청, 액세스 토큰 보관·갱신 (publishable 키) |
| Supabase Auth | 계정 인증·비밀번호 검증·토큰 발급 |
| Express 서버 (여기) | 요청 토큰 검증, 프로필·역할·열람 권한 검사, 업무 API (secret 키) |
| PostgreSQL | 프로필·열람 신청·과목, 승인 트랜잭션 |

**요청 흐름:** 브라우저 로그인 → Supabase Auth → 토큰 → Express 요청의 `Authorization: Bearer` → `isAuthenticated`(Auth 검증 → profiles → 열람 권한) → `requireApproved` / `requireAdmin` → 서비스 → DB.

## 실습과 다른 점

| 항목 | 실습 | WingWing | 이유 |
| --- | --- | --- | --- |
| 저장소 | 서버·클라이언트 저장소 둘 | 저장소 하나, 서버는 `server/` 폴더 | 앱과 같은 저장소에서 함께 바꾼다. Render Root Directory = `server` |
| 업무 데이터 | 맛집(restaurants) | 과목·목차·문제(콘텐츠 표는 루트 `supabase/migrations`) | — |
| 제보 → 승인 결과 | submissions → restaurants 생성 | **access_requests(열람 신청) → access_grants(열람 권한) 생성** | 같은 구조: 행 잠금, 이미 승인이면 기존 결과 반환, 한 트랜잭션 |
| 권한 단계 | isAuthenticated → requireAdmin | isAuthenticated → **requireApproved** → requireAdmin | 승인된 사람만 과목을 본다. `req.auth.canView` |
| 함수 이름 | `*_foodmap_*` | `*_wingwing_*` | — |
| DB 타입 | `SupabaseClient<Database>` | 타입 없는 클라이언트 + 계정 표 타입만 | 콘텐츠 표 구조를 Lead가 바꾸는 중 |
| 콘텐츠 칸 검사 | 칸마다 `textField` | 과목·시험·수업 기록·🪄 계획의 세부 칸은 열 이름 형식만 보고 DB 제약에 맡김 (`utils/input.ts`의 `columns`) | 위와 같음. 주인·과목·사용자·파일 경로 칸은 서버가 채운다 |
| `auth.uid()`를 쓰는 DB 함수 | 없음 | `run_as_user`로 "요청한 사람으로" 부름 (get_snapshot·apply_plan 등) | 기존 콘텐츠 함수가 auth.uid()로 주인·내 기록을 본다 |
| 파일 | 없음 | 서명 URL(받기)·서명 업로드 URL(올리기)을 서버가 secret 키로 만든다 | 45MB 원본이 서버를 거치지 않게 |
| 본문 크기 | 100kb | 25mb | 🪄 반영 계획·교재 쪽 글자 |
| 네이버 | 연결 | 이번엔 뺌. `/api/auth/providers`는 네이버를 `enabled:false`로 돌려주고, Custom Provider를 등록하면 켜진다 | 나중에 붙일 수 있게 |
| 공급자 상태 | Custom Provider 조회 실패도 503 | Custom Provider 조회 실패는 네이버만 꺼짐 (Auth 설정 실패는 똑같이 503) | 네이버 미등록 |
| 테스트 | jest + PGlite SQL | 같음 (`tests/api.test.ts`·`services.test.ts`·`auth-providers.test.ts`·`schema.postgres.ts`) | — |
| 7주차 이전 데이터 | preflight·seed | 이전 D1 profiles(role·status·display_name)를 실습 칸으로 옮기는 부분이 schema.sql 안에 | 예전 칸은 지우지 않는다 |

## 폴더

```
server/
  server.ts                 진입점 (dotenv, PORT 3000)
  src/app.ts                CORS(CLIENT_URL) · JSON · 경로 연결 · notFound · errorHandler
  src/config/supabase.ts    getSupabase(secret 키) · throwDatabaseError(오류 → 400/403/404/409/503)
  src/middleware/           auth(isAuthenticated·requireApproved·requireAdmin) · error · notFound
  src/routes/               auth · users · access-requests · subjects · records · admin
  src/controllers/          users · access-requests · subjects · admin
  src/services/             auth-providers · users · access-requests · access(과목 권한) · subjects · records · content · files
  src/types/                auth.types(profileResponse, req.auth) · database.types
  src/utils/                asyncHandler · httpError · input
  scripts/                  change-user-type · check-db · check-auth · verify-live
  supabase/schema.sql       계정·열람 신청·권한 (다시 실행해도 됨)
  tests/                    jest + PGlite
```

## 명령

```bash
npm install
cp .env.example .env            # SUPABASE_SECRET_KEY 등은 직접 입력
npm run dev                     # http://localhost:3000
npm run typecheck
npm test                        # jest + SQL(PGlite)
npm run build && npm start      # dist/server.js
npm run db:check                # 서버 키로 표 연결 확인
npm run auth:check              # 이메일·구글 공급자 켜짐 확인 (읽기 전용)
npm run change-user-type -- <이메일> admin   # 첫 관리자 지정 (먼저 그 이메일로 가입)
npm run test:live               # 실제 Supabase로 끝까지 (SUPABASE_PUBLISHABLE_KEY 필요, 만든 계정·과목은 지운다)
```

앱(클라이언트)은 `http://127.0.0.1:5173`으로 엽니다(`npm run dev -- --host 127.0.0.1`). 로그인 시작과 복귀에서 127.0.0.1과 localhost를 섞지 않습니다.

## API

| 경로 | 권한 | 내용 |
| --- | --- | --- |
| `GET /health` | 없음 | `{ status: "ok" }` |
| `GET /api/auth/providers` | 없음 | 이메일·구글·네이버 켜짐 여부 (60초 캐시, `Cache-Control: no-store`, 실패 503) |
| `GET /api/auth/me` | 로그인 | `{ success, data: { user } }` — user = id·email·name·avatar·provider·userType·isActive·**canView** |
| `GET·PUT /api/users/profile`, `DELETE /api/users/account` | 로그인 | 내 이름·이미지, 계정 비활성화(마지막 관리자는 409) |
| `GET /api/users/all`, `PUT /api/users/:userId/type` | 관리자 | 사용자 목록, 역할 변경(마지막 관리자 강등 409) |
| `POST /api/access-requests`, `GET /api/access-requests/mine` | 로그인 | 열람 신청(대기 중 중복 409, 이미 볼 수 있으면 409), 내 신청 |
| `GET /api/access-requests[?status=]`, `GET /:id`, `POST /:id/approve`, `PUT /:id`(status=rejected), `DELETE /:id` | 관리자 | 신청 목록·승인(한 트랜잭션, 두 번 보내도 같은 결과)·거절(대기만, 아니면 409)·삭제 |
| `GET /api/subjects`, `GET /api/subjects/:id/snapshot`, `POST /api/subjects/:id/signed-url` | 열람 권한 | 공개 과목(관리자는 내 과목) · 스냅숏(주인 아니면 전사본 비움) · 파일 받기 |
| `GET·POST /api/subjects/:id/marks`, `DELETE /api/marks`, `POST /api/attempts`, `PUT /api/quiz-states/:quizId`, `GET·POST /api/subjects/:id/notes`, `PATCH·DELETE /api/notes/:id` | 열람 권한 | 내 기록 (user_id = req.auth.id) |
| `/api/admin/…` | 관리자 + 내 과목 | 과목(+시험)·공개·순서, 시험·달력·수업 기록, 목차·블록·리비전·포스트잇, 문제 retire, 🪄 반영·되돌리기, 자료·그림 업로드 — 목록은 `src/routes/admin.routes.ts` |

오류 응답: `{ "success": false, "message": "…", "error": { "message": "…" } }` · 없는 경로 `{ "error": { "message": "Resource not found" } }`
상태 코드: 401 로그인 필요·토큰 무효 · 403 권한 없음·비활성·승인 전 · 404 없음(남의 과목 포함) · 409 중복·이미 처리 · 400 입력 오류 · 503 Supabase·인증 서버 장애

## 배포 (Render, 실습 10-2와 같음)

| 항목 | 값 |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Environment | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLIENT_URL`(Vercel 주소), `NODE_ENV=production` |

루트의 `render.yaml`(Blueprint)에 같은 값이 있습니다. 비밀값은 Render 화면에서 직접 넣습니다.
