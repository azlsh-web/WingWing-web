# 로그인 · 권한 · Express API (D1)

8주차 실습 저장소([server](https://github.com/ajou-hyunseok-oh/pwd-week8-server) · [client](https://github.com/ajou-hyunseok-oh/pwd-week8-client) · [week7](https://github.com/ajou-hyunseok-oh/pwd-week7))와 같은 구조로 만들었다 (사용자 결정 2026-11-12).
서버 자세한 내용(폴더·API·명령·배포): **`server/README.md`**

## 한눈에

```
브라우저 (Vercel, 127.0.0.1:5173)            Express API (Render, server/, :3000)                        Supabase
──────────────────────────────              ─────────────────────────────────────                        ────────
config/supabase  publishable 키로 로그인만    middleware/auth.middleware                                    Auth
contexts/AuthContext  ─Bearer 토큰─▶          isAuthenticated  getUser(토큰) → profiles → 열람 권한 → req.auth
components/AuthCallbackHandler                requireApproved  req.auth.canView
  /auth/callback → exchangeCodeForSession     requireAdmin     req.auth.userType === 'admin'
services/api · authApi                        services/*  과목 권한(access.service) · user_id = req.auth.id  ─secret 키─▶ DB · Storage
```

- **브라우저는 DB에 직접 접근하지 않는다.** publishable 키는 로그인(Auth SDK)에만. 업무 데이터는 모두 Express API로.
- **Express는 모든 DB 요청을 secret 키로.** 권한은 미들웨어와 서비스가 전부 책임진다.
  - 과목 읽기 = 주인이거나 published + 열람 권한(canView). 과목 고치기 = 관리자이고 주인. 남의 과목·못 읽는 과목은 404.
  - 자기 기록은 `user_id = req.auth.id`로만. 본문의 `user_id`·`owner_id`·`subject_id`·`storage_path`는 버리고 서버가 채운다.
- **가입 → 열람 신청 → 관리자 승인 → 열람**: 실습의 제보(submissions → restaurants) 구조를 그대로 본떴다. `access_requests`(신청) 승인 = `access_grants`(열람 권한) 생성 + 신청 상태 변경을 한 트랜잭션으로(`approve_wingwing_access_request`). 행 잠금, 이미 승인이면 기존 결과를 그대로 돌려줌.
- **권한(grant)**: 계정 표(profiles·access_requests·access_grants)는 실습 schema.sql처럼 anon·authenticated `revoke all`, service_role만. 콘텐츠 표 잠금은 `supabase/migrations/20261112060000_browser_lockdown.sql` — 2026-11-13 올림(공개 키로 표를 직접 읽으면 401).

## 데이터

| 파일 | 상태 | 내용 |
|---|---|---|
| `server/supabase/schema.sql` | 원본 | 실습 schema.sql 구조: profiles(email·name·avatar·provider·user_type·is_active·created_at·updated_at), access_requests, access_grants, 가입 트리거(`wingwing_handle_new_user`, 역할은 늘 user), `set_wingwing_user_type`(마지막 관리자 강등 금지), `deactivate_wingwing_account`, `approve_wingwing_access_request`, `subjects.published`, 권한 |
| `supabase/migrations/20261112040000_lab_accounts.sql` | **올림** | 위 schema.sql 내용 + `is_admin()`·`is_approved()`를 새 칸으로 |
| `supabase/migrations/20261112000000_auth_profiles.sql` | 올림(이전 D1) | 처음 profiles·user_notes·published. 그때의 role·status·display_name 칸은 지우지 않고 남겼다(쓰지 않음) |
| `supabase/migrations/20261112020000_server_run_as.sql` | 올림 | `run_as_user(user, fn, args)`: secret 키 요청에서 auth.uid()를 확인된 사용자로 두고 원래 함수(get_snapshot·apply_plan·undo_apply_job·delete_node·save_revision·create_postit) 호출 |
| `supabase/migrations/20261112050000_admin_writes.sql` | 올림 | 콘텐츠 쓰기는 관리자만 |
| `supabase/migrations/20261112060000_browser_lockdown.sql` | 올림 (11-13) | 모든 public 표·함수에서 anon·authenticated 권한 회수, Storage 정책 삭제 |
| `supabase/migrations/20261113000000_content_v2.sql` | 올림 (11-13) | 콘텐츠 v2 칸 (docs/ARCHITECTURE.md §3) |

## 브라우저 (실습 client 구성)

| 실습 client | WingWing | 비고 |
|---|---|---|
| `config/environment.js` · `config/supabase.js` | `src/config/environment.ts` · `src/config/supabase.ts` | 같음 (TS) |
| `contexts/AuthContext.jsx` | `src/contexts/AuthContext.tsx` | 같음: 세션 → `/api/auth/me`로 사용자 확정, 사람이 바뀌면 캐시 비움 |
| `components/ProtectedRoute` · `AdminRoute` · `AuthCallbackHandler` · `SocialLoginButtons` · `Header` | `src/components/…tsx` | 같은 역할 |
| `pages/LoginPage` · `RegisterPage` · `AdminPage` | `src/pages/…tsx` + **`AccessRequestPage`** | 관리 화면 = 열람 신청 · 과목 공개 · 사용자 역할 |
| `pages/SubmitPage`·`SubmissionsPage`(제보) | `AccessRequestPage`(신청) · `AdminPage`의 열람 신청 칸(관리) | |
| `services/api.jsx` · `authApi.js` | `src/services/api.ts` · `authApi.ts` | axios 대신 fetch. `accessRequestAPI`·`subjectAPI`·`adminAPI` |
| `utils/oauthCallback.js` (+ 테스트) | `src/utils/oauthCallback.ts` (+ vitest) | 성공 시 `/#/` |
| `HashRouter` (react-router-dom) | `src/utils/hashRoute.ts` | 같은 주소(`#/login` `#/register` `#/admin`), 의존성 없이 |
| `vercel.json` rewrites `/(.*)` | 같음 | |

데이터 포트(`src/data/http/httpPort.ts`)가 `subjectAPI`·`adminAPI`를 써서 기존 화면(`useData()`)을 그대로 돌린다. `VITE_DATA_SOURCE=mock`(기본)이면 로그인 없이 IndexedDB.

## 실습과 다른 점

| 항목 | 실습 | WingWing |
|---|---|---|
| 저장소 | 서버·클라이언트 둘 | **하나** (서버는 `server/`, Render Root Directory = server) |
| 승인 흐름 | 제보 → 맛집 | 열람 신청 → 열람 권한 (같은 트랜잭션 구조) |
| 권한 단계 | isAuthenticated → requireAdmin | isAuthenticated → **requireApproved** → requireAdmin |
| 네이버 | 연결 | 이번엔 뺌. 공급자 상태에 `naver.enabled:false`, 버튼은 켜지면 저절로 보임 |
| 라우터·HTTP | react-router-dom · axios | 작은 해시 라우터 · fetch (의존성 추가 없이) |
| UI | emotion · react-toastify | 기존 `src/ui` (토큰 CSS · Toast) |
| DB 함수 | 새로 만든 함수만 | 기존 콘텐츠 함수는 `run_as_user`로 "요청한 사람으로" |
| 콘텐츠 칸 검사 | 칸마다 | 열 이름 형식만, 값은 DB 제약 (Lead 콘텐츠 구조 변경 중) |
| 파일 | 없음 | 서버가 서명 URL·서명 업로드 URL |
| 본문 크기·요청 시간 | 100kb · 10초 | 25mb · 30초 (🪄 반영·Render 깨우기) |
| 로컬 주소 | 서버 3000 · 앱 127.0.0.1:5173 | 같음 (`npm run dev -- --host 127.0.0.1`) |

## 사용자가 할 일 (비밀값은 직접 입력)

1. **Google OAuth**: 웹 클라이언트, 승인된 리디렉션 URI `https://uusizoqdyauqsupmcjkx.supabase.co/auth/v1/callback`, JavaScript 원본 `http://127.0.0.1:5173`·`https://wingwing-web.vercel.app`
2. **Supabase Auth**: Google 켜고 ID·시크릿. Email 켬. URL Configuration → Site URL `https://wingwing-web.vercel.app`, Redirect URLs `https://wingwing-web.vercel.app/auth/callback`, `http://127.0.0.1:5173/auth/callback`
3. **server/.env**: `SUPABASE_SECRET_KEY` (선택: `SUPABASE_PUBLISHABLE_KEY` — `npm run test:live`용)
4. 첫 관리자: 그 계정으로 한 번 로그인 → `cd server && npm run change-user-type -- <이메일> admin` (실행 전 Lead 확인)
5. **Render**: Blueprint(`render.yaml`) 또는 Web Service(Root Directory `server`), `SUPABASE_SECRET_KEY` 입력
6. **Vercel**: `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=<Render 주소>` → 재배포
7. 라이브 확인 뒤 (Lead 신호): browser_lockdown 올리기, Anonymous sign-ins 끄기

## 로컬에서

```bash
cd server && npm install && cp .env.example .env    # 키는 직접
npm run dev                                         # :3000
# 루트 .env.local: VITE_DATA_SOURCE=api, VITE_API_BASE_URL=http://localhost:3000, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev -- --host 127.0.0.1                     # http://127.0.0.1:5173
```
