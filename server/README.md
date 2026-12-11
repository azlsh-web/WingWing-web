# WingWing API 서버

8주차 서버 실습([pwd-week8-server](https://github.com/ajou-hyunseok-oh/pwd-week8-server))과 같은 구조로 만든 Express + TypeScript API입니다.
Supabase Auth(구글 로그인만)로 로그인한 사용자의 Bearer 토큰을 검증하고, 과목 읽기 · 내 기록 · 과목 만들기 · **공개 신청 → 관리자 승인**을 처리합니다. (2026-12-11에 지금 흐름으로 고침. 주소 전체 표는 [`docs/API.md`](../docs/API.md), 로그인 흐름은 [`docs/AUTH.md`](../docs/AUTH.md))

| 구성 요소 | 담당 |
| --- | --- |
| 브라우저의 Supabase SDK | 구글 로그인 요청, 액세스 토큰 보관·갱신 (publishable 키) |
| Supabase Auth | 구글 계정 확인·토큰 발급 (이메일·비밀번호 로그인은 2026-11-23에 끔) |
| Express 서버 (여기) | 요청 토큰 검증, 프로필·역할 검사, "이 과목이 내 것인가" 검사, 업무 API (secret 키) |
| PostgreSQL | 프로필·과목·기록, 🪄 반영 트랜잭션 |

**요청 흐름:** 브라우저 로그인 → Supabase Auth → 토큰 → Express 요청의 `Authorization: Bearer` → `isAuthenticated`(Auth 검증 → profiles → 권한 계산) → `requireApproved`(아주대 계정 또는 관리자) → `requireMaker` / `requireAdmin` → 서비스(`requireRead` · `requireOwn`) → DB.

**역할 셋**(2026-12-08): 학생(아주대 구글 계정 누구나 — 읽기 · 내 기록 · 내 과목 만들기 1개) · 과목 주인(`subjects.owner_id`) · 관리자(`profiles.user_type = 'admin'` — 공개 승인 · 사람 관리. 남의 과목 내용은 못 고침).

## 실습과 다른 점

| 항목 | 실습 | WingWing | 이유 |
| --- | --- | --- | --- |
| 저장소 | 서버·클라이언트 저장소 둘 | 저장소 하나, 서버는 `server/` 폴더 | 앱과 같은 저장소에서 함께 바꾼다. Render Root Directory = `server` |
| 업무 데이터 | 맛집(restaurants) | 과목·목차·문제(콘텐츠 표는 루트 `supabase/migrations`) | — |
| 제보 → 승인 결과 | submissions → restaurants 생성 | **과목 공개 신청 → 관리자 승인**(`subjects.publish_requested_at` → `published`). 옛 `access_requests → access_grants`(열람 신청)는 표·주소만 남기고 2026-12-08부터 쓰지 않는다 | 누구나 만들면 같은 과목이 여럿 생겨, 모두에게 보이는 것만 관리자가 본다 |
| 권한 단계 | isAuthenticated → requireAdmin | isAuthenticated → **requireApproved** → requireMaker / requireAdmin, 그리고 서비스의 `requireOwn` | 아주대 계정만 과목을 본다(`req.auth.canView`). 과목 내용은 그 과목 주인만 고친다 |
| 함수 이름 | `*_foodmap_*` | `*_wingwing_*` | — |
| DB 타입 | `SupabaseClient<Database>` | 타입 없는 클라이언트 + 계정 표 타입만 | 콘텐츠 표 구조를 Lead가 바꾸는 중 |
| 콘텐츠 칸 검사 | 칸마다 `textField` | 과목·시험·수업 기록·🪄 계획의 세부 칸은 열 이름 형식만 보고 DB 제약에 맡김 (`utils/input.ts`의 `columns`) | 위와 같음. 주인·과목·사용자·파일 경로 칸은 서버가 채운다 |
| `auth.uid()`를 쓰는 DB 함수 | 없음 | `run_as_user`로 "요청한 사람으로" 부름 (get_snapshot·apply_plan 등) | 기존 콘텐츠 함수가 auth.uid()로 주인·내 기록을 본다 |
| 파일 | 없음 | 서명 URL(받기)·서명 업로드 URL(올리기)을 서버가 secret 키로 만든다 | 45MB 원본이 서버를 거치지 않게 |
| 본문 크기 | 100kb | 25mb | 🪄 반영 계획·교재 쪽 글자 |
| 로그인 공급자 | 이메일 + 구글 + 네이버 | **구글만.** `/api/auth/providers`는 이메일·네이버 칸도 돌려주지만 화면은 구글 버튼만 그린다 | 비밀번호 계정이 0개였고, 비밀번호가 없으면 무차별 대입도 없다(`DECISIONS.md` 11-23) |
| 테스트 | jest + PGlite SQL | 같음 (`tests/api.test.ts`·`services.test.ts`·`security*.test.ts`·`upload-policy.test.ts`·`schema.postgres.ts`·`migrations.postgres.ts` 등) | — |
| 7주차 이전 데이터 | preflight·seed | 이전 D1 profiles(role·status·display_name)를 실습 칸으로 옮기는 부분이 schema.sql 안에 | 예전 칸은 지우지 않는다 |

## 폴더

```
server/
  server.ts                 진입점 (dotenv, PORT 3000)
  src/app.ts                보안 헤더 · CORS(CLIENT_URL) · 요청 제한 · JSON(크기 제한) · 경로 연결 · notFound · errorHandler
  src/config/supabase.ts    getSupabase(secret 키) · throwDatabaseError(오류 → 400/403/404/409/503)
  src/middleware/           auth(isAuthenticated·requireApproved·requireMaker·requireAdmin) · auth-cache(로그인 기억 · 로그아웃 토큰 거부) · security(헤더·요청 제한) · requestLog(요청 한 줄 로그) · error · notFound
  src/routes/               auth · users · access-requests(옛 흐름) · subjects · records · admin(과목 주인의 쓰기)
  src/controllers/          users · access-requests · subjects · resume · admin
  src/services/             access(과목 권한) · subjects · records · resume · my-quizzes · content · files · workbench · presence · users · auth-providers · access-requests
  src/types/                auth.types(profileResponse, req.auth) · database.types
  src/utils/                asyncHandler · httpError · input(입력 검사) · filters(orEq) · uploadPolicy · storageQuota · signedUrls 등
  scripts/                  change-user-type · check-db · check-auth · verify-live · workflow · access · magic-inspect
  supabase/schema.sql       계정 표(프로필·옛 신청·권한) — 다시 실행해도 됨. 콘텐츠 표는 루트 `supabase/migrations/`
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
npm run auth:check              # 로그인 공급자 켜짐 확인 (읽기 전용)
npm run change-user-type -- <이메일> admin   # 첫 관리자 지정 (먼저 그 계정으로 한 번 로그인)
npm run test:live               # 실제 Supabase로 끝까지 (SUPABASE_PUBLISHABLE_KEY 필요, 만든 계정·과목은 지운다)
```

앱(클라이언트)은 `http://127.0.0.1:5173`으로 엽니다(`npm run dev -- --host 127.0.0.1`). 로그인 시작과 복귀에서 127.0.0.1과 localhost를 섞지 않습니다.

## API

주소 전체(메서드 · 경로 · 하는 일 · 권한 · 상태 코드)는 **[`docs/API.md`](../docs/API.md)** 에 있습니다. 여기는 묶음만 적습니다.

| 묶음 | 권한 | 내용 |
| --- | --- | --- |
| `GET /health` | 없음 | `{ status: "ok" }` — Render 상태 확인, 10분마다 깨우기 |
| `GET /health/db` | 없음 | DB까지 닿는지 — 하루 한 번(DB가 멈추지 않게) |
| `/api/auth` | 없음 · 로그인 | 공급자 상태(`/providers`), 나(`/me`), 로그아웃(`POST /logout` — 그 토큰을 만료까지 거부) |
| `/api/users` | 로그인 · 관리자 | 내 프로필 · 계정 비활성화 · 접속 상태, 관리자는 사용자 목록 · 역할 변경 · 명단 |
| `/api/subjects` | 아주대 계정 또는 관리자 | 내 과목 + 담은 공개 과목, 🔍 공개 과목 · 담기, 스냅숏, 파일 받기, 그 과목의 내 기록(펜 · 포스트잇 · 내 화면 글 · 이어서 · 내 문제) |
| `/api/attempts` · `/api/quiz-states` · `/api/quiz-memos` · `/api/marks` · `/api/notes` · `/api/my-quizzes` | 아주대 계정 또는 관리자 | 내 기록 (`user_id = req.auth.id`) |
| `/api/admin` | 과목 주인(일부는 관리자만) | 과목 만들기 · 고치기 · **공개 신청** · 지우기, 목차 · 블록 · 문제, 🪄 작업대 · 반영 · 되돌리기, 자료 · 그림 올리기. 관리자만: 공개 승인 · 거절, 주인 바꾸기, 용량 한도, 전체 과목, 👁 이 사람으로 보기 |
| `/api/access-requests` | 로그인 · 관리자 | 옛 열람 신청(화면은 쓰지 않음) |

오류 응답: `{ "success": false, "message": "…", "error": { "message": "…" } }` (`src/middleware/error.middleware.ts` 한 곳에서 만든다)
상태 코드: 400 입력 오류 · 401 로그인 필요·토큰 무효 · 403 권한 없음·비활성·아주대 아님 · 404 없음(남의 과목 포함) · 409 지금 상태와 안 맞음 · 413 너무 큼 · 429 너무 잦음(`Retry-After`) · 500 서버 오류(내부 글 숨김) · 503 Supabase·인증 서버 장애

## 배포 (Render, 실습 10-2와 같음)

| 항목 | 값 |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Environment | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLIENT_URL`(Vercel 주소), `NODE_ENV=production` |

루트의 `render.yaml`(Blueprint)에 같은 값이 있습니다. 비밀값은 Render 화면에서 직접 넣습니다.
