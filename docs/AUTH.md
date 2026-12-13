# 로그인 · 권한

> 수업 8주차 "인증과 운영"에 맞춘 문서다. 2026-12-11에 지금 흐름으로 다시 썼다(옛 "열람 신청 · 이메일 로그인" 기준을 걷어 냄).
> 항목마다의 근거 줄은 대조표 [`course-audit/08.md`](course-audit/08.md), 주소 표는 [`API.md`](API.md), 서버 폴더 · 명령은 [`server/README.md`](../server/README.md).

## 한눈에

- **로그인은 구글만.** 이메일 · 비밀번호 로그인은 2026-11-23에 없앴다 — 운영 계정 중 비밀번호 계정이 0개였고, 비밀번호가 없으면 무차별 대입도 비밀번호 저장도 없다(`DECISIONS.md` 11-23). 되살리면 `server/tests/security-rules.test.ts`가 실패한다.
- **역할은 다섯 층**(2026-12-12, 12-08의 셋에서): 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생. 만들기 신청 · 승인은 없고, 아주대 전체 **공개만** 주인 신청 → 관리자 승인이다. 그룹 안에서만 보이는 건 승인이 없다.
- **브라우저는 DB에 직접 닿지 않는다.** 브라우저의 Supabase SDK는 로그인과 파일 올리기 · 받기(서버가 준 잠깐 쓰는 주소)만 한다. 나머지는 모두 Express API다.
- **Express는 secret 키로 DB에 간다.** 그래서 권한은 미들웨어와 서비스가 책임지고, DB의 RLS는 두 번째 겹이다.

```
브라우저 (Vercel)                      Express API (Render, server/)                     Supabase
─────────────────                      ─────────────────────────────                     ────────
src/config/supabase.ts                 middleware/auth.middleware.ts                     Auth (구글)
  publishable 키 — 로그인만              isAuthenticated  토큰 → getUser → profiles → req.auth
src/contexts/AuthContext.tsx  ─Bearer─▶  requireApproved  아주대 계정 또는 관리자
src/components/AuthCallbackHandler.tsx   requireMaker     (지금은 requireApproved와 같은 사람)
  /auth/callback → 코드를 세션으로         requireAdmin     profiles.user_type = 'admin'
src/services/api.ts · authApi.ts       services/access.service.ts                        DB · Storage
                                         requireRead · requireOwn (이 과목이 내 것인가)  ─secret 키─▶
```

## 역할

| 역할 | 누구 | 할 수 있는 일 | 정하는 곳 |
|---|---|---|---|
| 학생 | 아주대 구글 계정(`@ajou.ac.kr`) 누구나 | 공개 과목 담기 · 읽기, 내 기록(풀이 · 펜 · 포스트잇 · 내 화면 글), 내 과목 만들기(한 사람 1개) | `canView` = 관리자이거나 아주대 계정 (`auth.middleware.ts`) |
| 그룹 담당 | 자유 그룹을 만든 사람(`study_groups.leader_id`) | 그룹에 사람 넣기 · 빼기(이메일), 그룹에서 과목 빼기, 그룹 지우기. 그룹에 든 과목 내용은 못 고친다 | `people.service`의 `requireLeader` |
| 과목 주인 | 그 과목의 `subjects.owner_id` | 내 과목의 🪄 반영 · 정보 · 자료 · 문제 숨기기 · 🚩 신고 처리 · 공개 신청 · 지우기 · **함께 만드는 사람 넣고 빼기 · 내 그룹에 넣기** | 서비스의 `requireOwn` (`server/src/services/access.service.ts`) |
| 함께 만드는 사람 | 주인이 넣은 사람(`subject_members`) | 🪄 반영 · 목차 · 글 · 자료 · 시험 · 문제 숨기기 · 🚩 신고 처리 — 정보 · 공개 신청 · 지우기 · 사람 관리는 못 함. 스스로 나갈 수 있다 | 서비스의 `requireEdit`, DB 함수의 `is_subject_owner`(뜻은 "고칠 수 있나") |
| 그룹 사람 | `study_group_members` | 그룹에 든 과목 읽기(공개 승인 없이) · 내 기록 | 서비스의 `requireRead`(역할 `group`) |
| 관리자 | `profiles.user_type = 'admin'` | 공개 승인 · 거절, 공개 내리기 · 잠금, 주인 바꾸기, 용량 한도, 사람 목록 · 역할 | `requireAdmin` |

- 관리자도 **남의 과목 내용은 못 고친다**(공개 내리기 · 잠금 풀기만). 남의 과목을 고치려 하면 404다.
- 계정 나누기: 개인 Gmail = 관리자, 아주대 계정 = 학생(`DECISIONS.md` 12-08). 서버는 관리자면 아주대가 아니어도 볼 수 있게 한다.
- 가입할 때 역할은 늘 `user`다. 요청에 "나는 관리자"라고 적어도 서버는 DB에서 읽은 역할만 본다. 관리자 지정은 `PUT /api/users/:userId/type`(관리자만) 또는 `cd server && npm run change-user-type -- <이메일> admin`. 마지막 관리자는 내릴 수 없다(DB 함수 `set_wingwing_user_type`).

## 로그인 흐름

0. **앱이 열림** — 브라우저 → 서버 `GET /health`(잠든 무료 서버 깨우기). 로그인 안 한 사람은 로그인 화면이 아니라 **샘플 과목 둘러보기**를 본다(아래 "로그인 전 둘러보기").
1. **로그인 화면 · 로그인 팝업** — 브라우저 → 서버 `GET /api/auth/providers`(토큰 없이). 구글이 켜져 있으면 "아주대 구글 계정으로 계속하기" 버튼이 보인다.
2. **버튼** — 브라우저 SDK `signInWithOAuth({ provider: 'google', redirectTo: <사이트>/auth/callback })` → 구글 로그인 화면으로 이동(PKCE).
3. **구글에서 로그인** — 구글 → Supabase Auth(`https://<프로젝트>.supabase.co/auth/v1/callback`). 처음 온 사람이면 `auth.users`에 계정이 생기고 DB 트리거가 `profiles` 줄을 만든다.
4. **복귀** — Supabase Auth → `<사이트>/auth/callback?code=…`. Vercel이 이 주소에도 앱을 열어 준다(`vercel.json`).
5. **코드 → 세션** — 브라우저 SDK `exchangeCodeForSession(code)` → 액세스 토큰(1시간, `supabase/config.toml`의 `jwt_expiry`) + 리프레시 토큰. 새 세션을 받았을 때만 `/#/`로 간다(`src/utils/oauthCallback.ts`).
6. **"나 누구야?"** — 브라우저 → 서버 `GET /api/auth/me` + `Authorization: Bearer <토큰>`.
7. **서버가 확인** (`server/src/middleware/auth.middleware.ts`)
   - 토큰이 없으면 401. 같은 토큰을 이미 확인했으면 기억한 결과를 쓴다(최대 1시간 · 토큰 만료까지, `auth-cache.ts`).
   - 아니면 Supabase Auth에 `getUser(토큰)`으로 묻는다. 틀리면 401, 인증 서버에 못 닿으면 503. 틀린 토큰이 한 IP에서 30번 오면 15분 막는다.
   - 확인된 사용자 id로 `profiles`를 읽는다(본문의 id는 믿지 않는다). 없으면 403, 비활성이면 403.
   - `canView` · `canMake`를 계산해 `req.auth`에 붙인다.
8. **응답** — `{ success, data: { user } }`. 아주대 계정이면 홈, 아니면 "아주대 계정으로 들어와 주세요" 안내(`src/pages/AccessRequestPage.tsx`).
9. **그 뒤 모든 요청** — 브라우저가 세션에서 토큰을 꺼내 붙인다(만료가 가까우면 SDK가 새 토큰을 받는다). 서버는 `isAuthenticated → requireApproved → (requireMaker · requireAdmin)` → 서비스의 `requireRead` · `requireOwn` 순으로 본다. 내 기록은 늘 `user_id = req.auth.id`로만 읽고 쓴다.
10. **로그아웃** — ⚙ 계정 칸 → 브라우저 SDK `signOut({ scope: 'local' })` → 화면 캐시 비움 → `#/login`.
    - 서버에도 알린다: `POST /api/auth/logout`이 그 토큰 하나를 만료(최대 1시간)까지 거부 목록에 올린다(`server/src/middleware/auth-cache.ts`).
    - 한계: 거부 목록은 서버 메모리에 있어 서버가 다시 켜지면 비고, 서버가 잠든 때는 로그아웃 요청이 3초 안에 닿지 못할 수 있다(그때는 토큰 만료가 막는다).

## 로그인 전 둘러보기 (2026-12-11)

로그인 안 한 사람이 사이트를 열면 로그인 화면으로 보내지 않고, **샘플 과목 하나가 든 홈**을 보여 준다(`src/app/App.tsx`의 `GuestRoutes`, 무엇을 보여 줄지는 `src/app/entry.ts`).

- **보이는 것은 샘플뿐이다.** 샘플은 앱에 들어 있는 예시 글(`src/data/mock/seed.ts`, 실제 강의 자료가 아니다)이고, 이 탭 메모리에서만 돈다. 서버에는 과목을 묻지 않는다. 푼 것 · 그은 것은 저장되지 않고 새로 고치면 처음으로 돌아간다.
- **서버 · DB 권한은 그대로다.** 실제 과목과 남의 기록은 여전히 `isAuthenticated → requireApproved`를 지나야 받는다. 로그인 없이 닿는 주소는 전과 같다(`/health`, `GET /api/auth/providers`).
- **로그인은 실제 과목 · 내 계정으로 가려 할 때 받는다**: 홈의 ＋ 과목 추가, 안내 줄과 과목 안 ⚙의 로그인, 누가 보내 준 실제 과목 주소(`#/?subject=…`), ⚙ 요금제 · 🪄 주소. 팝업이 이유 한 줄("과목은 학교 수업 자료로 만든 거라…")과 구글 버튼을 보여 주고, 바깥을 누르면 닫힌다(`src/components/GuestLogin.tsx`).
- 세션은 있는데 `/api/auth/me` 확인이 실패한 사람(서버가 잠듦 · 계정 문제)은 샘플이 아니라 로그인 화면에서 이유를 본다. 샘플을 보여 주면 내 과목이 사라진 줄 안다.
- `#/login` 화면은 그대로 있고(로그아웃 뒤 · 공개 페이지의 로그인 링크), "로그인 없이 둘러보기"로 샘플 홈에 간다. 관리자 주소(`#/admin`)와 결제창에서 돌아온 주소는 전처럼 로그인 화면으로 보낸다.

## 공개 신청 → 승인

수업 실습의 "제보 → 관리자 승인" 자리에 WingWing은 **과목 공개**를 둔다.

| 단계 | 누가 | 주소 | 서버가 하는 일 |
|---|---|---|---|
| 만들기 | 학생 | `POST /api/admin/subjects` | 새 과목은 늘 비공개. 본문에 `published`가 있어도 버린다 |
| 신청 | 주인 | `POST /api/admin/subjects/:id/publish-request` | 주인인지 확인하고 신청 시각(`publish_requested_at`)을 적는다. 10분에 5번까지 |
| 취소 | 주인 | `DELETE …/publish-request` | 신청 시각을 비운다 |
| 목록 | 관리자 | `GET /api/admin/publish-requests` | 기다리는 신청 |
| 승인 · 거절 | 관리자 | `POST …/publish/approve` · `/publish/reject` | 기다리는 신청일 때만 바꾼다(아니면 409) |
| 내리기 | 주인 · 관리자 | `PATCH /api/admin/subjects/:id` | 주인은 내 과목을 내린다. 관리자가 내리면 잠겨서 주인이 다시 신청할 수 없다 |

- 주인이 `PATCH`로 직접 공개를 켜면 403이다 — 공개는 신청 → 승인으로만.
- 관리자 본인 과목은 신청하면 바로 공개된다(`server/tests/services.test.ts` "관리자 본인 과목은 신청 = 바로 공개").
- **누가 언제 승인 · 거절했는지 남긴다**: 검토 기록 표 `subject_publish_reviews`(`supabase/migrations/20261211100000_publish_review_log.sql`), DB 함수 `review_publish`가 상태 변경과 기록을 한 번에 한다.
- 공개된 과목은 아주대 계정 홈에 저절로 뜬다(2026-12-13, `listSubjects`). 예전(12-08~12-13)엔 🔍에서 담아야 보였다 — 담기 표 `subject_shelf` · 주소는 남아 있고 화면의 ＋ 과목 추가는 숨김(`FEATURES.addSubject`).
- 비공개 과목을 몇 사람에게만 보이려면 그룹(`subjects.group_id`)에 넣는다. 옛 '생명과학'은 '생명과학' 그룹 세 사람만 본다(`supabase/migrations/20261213120000_old_bio_group_only.sql`).

## 세 겹

| 겹 | 하는 일 | 근거 |
|---|---|---|
| 화면 | 숨기기만 한다(안내). 버튼을 숨겨도 직접 요청은 갈 수 있다. 로그인 전에는 샘플만 보여 준다 | `src/components/ProtectedRoute.tsx`, `AdminRoute.tsx`, `src/app/entry.ts` |
| 서버 | 진짜 검사. 미들웨어(누구 · 역할) + 서비스(이 과목이 내 것인가) | `server/src/middleware/auth.middleware.ts`, `server/src/services/access.service.ts` |
| DB | 브라우저 역할(anon · authenticated)의 표 · 함수 권한을 통째로 회수 + RLS 정책 + 함수 안에서 다시 확인 | `supabase/migrations/20261112060000_browser_lockdown.sql`, `server/tests/schema.postgres.ts` |

서버는 secret 키라 RLS를 건너뛴다. 그래서 **서버 검사가 주 방어선**이고, 테스트(`server/tests/api.test.ts` · `services.test.ts`)가 주소마다 401 · 403 · 404를 본다.

## 수업에서 가르친 것과 다르게 고른 것

| 수업 | WingWing | 이유 |
|---|---|---|
| 이메일 · 비밀번호 + 소셜 로그인 | 구글만 | 위 "한눈에" |
| HttpOnly 세션 쿠키(10주차) | Supabase SDK 세션 + Bearer 토큰(8주차 실습 흐름) | 쿠키를 자동으로 보내지 않아 CSRF가 구조상 없다. 대신 XSS 때 토큰이 읽힐 수 있어 "HTML을 렌더링하지 않는다"는 규칙으로 막는다([`SECURITY.md`](SECURITY.md)). 쿠키로 바꾸려면 OAuth 복귀 · 갱신 · 로그아웃 · 쿠키 출처를 한 번에 바꿔야 한다([`COURSE_ALIGNMENT.md`](COURSE_ALIGNMENT.md)) |
| 남의 것에 403 | 남의 과목에 404 | 있다는 것을 알려 주지 않는다 |
| 관리자가 본 데이터를 고친다 | 과목 내용은 주인만 고친다(관리자도 못 고침) | 과목은 만든 사람이 책임진다(`DECISIONS.md` 12-08 역할 셋) |
| 제보 → 승인 결과가 새 줄 | 공개 승인은 과목의 칸을 바꾼다 | — |

## 수업 실습과 같은 구조로 둔 것

8주차 실습 저장소([server](https://github.com/ajou-hyunseok-oh/pwd-week8-server) · [client](https://github.com/ajou-hyunseok-oh/pwd-week8-client))의 배치를 따랐다(사용자 결정 2026-11-12).

| 실습 client | WingWing |
|---|---|
| `config/environment.js` · `config/supabase.js` | `src/config/environment.ts` · `src/config/supabase.ts` |
| `contexts/AuthContext.jsx` | `src/contexts/AuthContext.tsx` — 세션 → `/api/auth/me`로 사용자 확정, 사람이 바뀌면 캐시 비움 |
| `components/ProtectedRoute` · `AdminRoute` · `AuthCallbackHandler` · `SocialLoginButtons` | `src/components/`의 같은 이름(`.tsx`) |
| `pages/LoginPage` · `AdminPage` | `src/pages/LoginPage.tsx` · `AdminPage.tsx` (+ 아주대가 아닌 계정 안내 `AccessRequestPage.tsx`) |
| `services/api.jsx` · `authApi.js` | `src/services/api.ts` · `authApi.ts` (axios 대신 fetch) |
| `utils/oauthCallback.js` (+ 테스트) | `src/utils/oauthCallback.ts` (+ vitest) |
| `HashRouter` (react-router-dom) | `src/utils/hashRoute.ts` (의존성 없이) |

옛 열람 신청 표(`access_requests` · `access_grants`)와 주소(`/api/access-requests`)는 실습의 제보 구조를 본뜬 것이다. 2026-12-08부터 화면은 쓰지 않고, 지우지 않고 남겨 뒀다([`ERD.md`](ERD.md) 6절).

## 설정 — 사용자가 직접 넣는 것 (비밀값은 채팅 · 저장소에 넣지 않는다)

1. **Google OAuth**: 웹 클라이언트, 승인된 리디렉션 URI `https://uusizoqdyauqsupmcjkx.supabase.co/auth/v1/callback`, JavaScript 원본 `http://127.0.0.1:5173` · `https://wingwing-web.vercel.app`
2. **Supabase Auth**: Google 켬(ID · 시크릿), **Email 끔**. URL Configuration → Site URL `https://wingwing-web.vercel.app`, Redirect URLs `https://wingwing-web.vercel.app/auth/callback` · `http://127.0.0.1:5173/auth/callback` (대시보드 등록값은 저장소로 확인할 수 없다 — 사용자 확인)
3. **`server/.env`**: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLIENT_URL` (`server/.env.example`)
4. **Render**: `render.yaml`대로. `SUPABASE_SECRET_KEY`는 Render 화면에서 직접 넣는다
5. **Vercel**: `VITE_DATA_SOURCE=api`, `VITE_API_BASE_URL=<Render 주소>`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`

## 로컬에서

```bash
cd server && npm install && cp .env.example .env    # 키는 직접
npm run dev                                         # :3000
# 루트 .env.local: VITE_DATA_SOURCE=api, VITE_API_BASE_URL=http://localhost:3000, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev -- --host 127.0.0.1                     # http://127.0.0.1:5173 (localhost와 섞지 않는다)
```

`VITE_DATA_SOURCE=mock`(기본)이면 로그인 없이 브라우저 안 저장소(IndexedDB)로 돈다 — e2e 테스트가 이 방식이다.
