# 운영 문서

> 수업 8주차 "환경 분리와 서비스 운영", 9주차 "되돌릴 버전", 10주차 "방치 자산 · 바깥 서비스 · 키 관리"에 맞춘 문서다.
> 배포된 WingWing을 어떻게 확인하고, 문제가 생기면 어디부터 보고, 어떻게 되돌리는지 적는다. 값은 이 저장소에서 확인한 것만 쓴다. 대시보드에서만 보이는 것은 **(사용자 확인)** 이라고 적었다.

## 구성

| 부분 | 어디서 도는가 | 배포 | 확인 |
|---|---|---|---|
| 화면 | Vercel — `https://wingwing-web.vercel.app` | `main`에 올리면 자동 배포 | 사이트를 열어 홈이 보이는지 |
| 서버 | Render 무료 한 대(`render.yaml`, 싱가포르) — `https://wingwing-api.onrender.com` | `main`에 올리면 다시 배포(자동 재배포 설정은 사용자 확인) | `GET /health` → `{"status":"ok"}` |
| DB · 로그인 · 파일 | Supabase 프로젝트 **하나** | `supabase/migrations/`를 `db push`로 적용(`.claude/skills/ww-migrate`) | `supabase migration list` |
| 검사 | GitHub Actions(`.github/workflows/ci.yml` · `security.yml`) | PR · `main` | 최신 실행이 초록인지 |
| 깨우기 | GitHub Actions(`keep-warm.yml`) | 10분마다 `/health` | 무료 서버는 15분 쉬면 잠든다 |

**주의 — 개발과 운영이 같은 DB를 쓴다.** Supabase 프로젝트가 하나라서, 로컬에서 `VITE_DATA_SOURCE=api`로 띄우거나 `server/`의 스크립트(`npm run workflow` · `change-user-type` · `test:live`)를 돌리면 **운영 데이터가 바뀐다.** 평소 개발은 `VITE_DATA_SOURCE=mock`(브라우저 안 가짜 데이터)과 테스트용 가짜 DB(PGlite)로 해서 운영에 닿지 않는다. 운영 DB에 닿는 명령을 돌리기 전에는 무엇이 바뀌는지 먼저 말한다.

## 배포 뒤 점검표 (10분)

화면만 새로고침하는 것과 서버가 꺼졌다 켜지는 것은 다른 시험이다. 둘 다 본다.

| # | 무엇을 | 기대 |
|---|---|---|
| 1 | 서버 `GET /health` | `{"status":"ok"}` (잠들어 있었으면 첫 응답이 느리다) |
| 2 | 사이트 열기 → 구글(아주대 계정)로 로그인 | 홈이 보인다 |
| 3 | 과목 열기 → 단원 보기 | 개념 본문과 목차가 보인다 |
| 4 | 문제 하나 풀기 → 새로고침 | 풀이 기록이 남아 있다 |
| 5 | 펜으로 한 줄 긋기 → 새로고침 | 표시가 남아 있다 |
| 6 | **로그아웃 → 다시 로그인** | 로그아웃하면 로그인 화면으로 가고 과목이 안 보인다. 다시 로그인하면 4 · 5의 기록이 그대로다 |
| 7 | **공개 신청 → 승인** (학생 계정 + 관리자 계정) | 학생이 내 과목 ✎ → 공개 신청 → 관리자 화면에 신청이 뜬다 → 승인 → 다른 계정의 🔍에 그 과목이 보인다. 끝나면 시험 과목은 공개를 내린다 |
| 8 | **서버 재시작 뒤에도 데이터가 남는지** | Render에서 서버를 다시 시작(또는 다시 배포)한 뒤 4 · 5의 기록을 다시 본다 — 그대로여야 한다(데이터는 서버가 아니라 DB에 있다) |
| 9 | GitHub Actions 최신 `main` 실행 | 초록 |

### 키를 넣은 뒤 한 번씩 — AI에게 물어보기 · 테스트 결제

둘 다 키가 없으면 화면에 "준비 중"으로만 보인다(기능이 꺼져 있을 뿐 오류가 아니다). 키를 넣은 뒤 **사람이 직접** 한 번씩 본다 — 자동 테스트는 바깥 서비스의 응답을 흉내 낸 것이라 진짜 호출은 확인하지 못했다.

| # | 무엇을 | 기대 |
|---|---|---|
| A1 | Render 환경 변수에 `GEMINI_API_KEY`를 넣고 서버 다시 시작 (키는 [AI Studio](https://aistudio.google.com/apikey)에서) | `GET /api/billing`의 `ai.ready`가 `true` |
| A2 | 문제집에서 문제 하나를 풀고 → "AI에게 물어보기" → "왜 이 답이 틀렸나요?" | 답이 조금씩 흘러나오고 "오늘 N번 남음"이 하나 준다. 답 아래 🔍가 그 개념으로 간다 |
| A3 | 답이 안 오면 | Render 로그의 `[AI]` 줄을 본다(키 · 모델 이름 · 한도). 모델을 바꾸려면 `GEMINI_MODEL` |
| P1 | [토스페이먼츠 개발자센터](https://developers.tosspayments.com/my/api-keys)에서 **API 개별 연동 키**의 테스트 키 두 개를 받는다: 클라이언트 키(`test_ck_…`) → Vercel `VITE_TOSS_CLIENT_KEY`(넣고 다시 배포), 시크릿 키(`test_sk_…`) → Render `TOSS_SECRET_KEY` | 요금제 화면의 버튼이 "결제 준비 중"에서 "30일 이용권 사기"로 바뀐다 |
| P2 | 설정(⚙) → 요금제 → 프로 "30일 이용권 사기" → 결제창에서 테스트 결제 | `/pay/success`로 돌아와 "프로 이용권이 켜졌어요"와 끝나는 날. **테스트 키라 실제로 돈이 나가지 않는다** |
| P3 | 성공 화면을 새로 고침 · 요금제 화면 다시 열기 | 이용권은 한 번만 켜져 있다(끝나는 날이 그대로) |
| P4 | 결제창을 닫아 본다 | "결제가 끝나지 않았어요" 또는 요금제 화면 그대로. 이용권은 안 켜진다 |
| P5 | (선택) [웹훅 등록](https://developers.tosspayments.com/my/webhooks): 주소 `https://wingwing-api.onrender.com/api/billing/webhook`, 이벤트 `PAYMENT_STATUS_CHANGED`. 보안 키를 Render `TOSS_WEBHOOK_SECRET`에 | 개발자센터에서 결제를 취소하면 이용권이 끝난다 |

P2에서 결제창이 안 뜨면 브라우저 콘솔의 CSP 경고(`js.tosspayments.com` · `*.tosspayments.com`)와 `vercel.json`의 CSP를 본다. 웹훅 서명이 안 맞아 401이 나면 `TOSS_WEBHOOK_SECRET`을 비우면 된다(재조회만으로도 지어낸 웹훅은 걸러진다).

7번은 운영 데이터를 바꾸는 시험이다. 시험용 과목으로만 하고, 끝나면 원래대로 돌린다.
자동으로 보는 것(401 · 403 · 404, 요청 제한 등)은 [`ACCEPTANCE.md`](ACCEPTANCE.md)에 있다.

## 배포 되돌리기

원칙: **고쳐서 다시 올리기보다 먼저 되돌린다.** 되돌린 뒤 천천히 원인을 찾는다.

| 무엇이 잘못됐나 | 되돌리는 방법 | 주의 |
|---|---|---|
| 화면 · 서버 코드 | `git revert <잘못된 커밋>` → `main`에 올림 → Vercel · Render가 다시 배포한다. 병합 커밋이면 `git revert -m 1 <병합 커밋>` | `git reset` · 강제 push로 기록을 지우지 않는다(이미 제출한 저장소다). 되돌린 뒤 위 점검표 1~5 |
| 화면만 급할 때 | Vercel 대시보드에서 앞 배포를 다시 올린다(사용자 확인 — 대시보드 기능) | 다음 `main` push가 다시 덮는다. 코드도 `git revert`로 맞춘다 |
| DB 구조(migration) | **되돌리는 SQL을 새 migration으로 더한다.** 적용한 migration 파일을 지우거나 고치지 않는다 | 칸 · 표를 지우는 SQL은 데이터가 사라진다 → 사용자 허락 뒤에만(`.claude/skills/ww-migrate/SKILL.md`). 그래서 migration은 "칸을 더하기만" 하게 쓴다 — 코드만 되돌려도 옛 코드가 새 구조에서 돈다 |
| 🪄 반영(과목 내용) | 반영 기록(`GET /api/admin/subjects/:id/apply-jobs`)에서 되돌리기(`POST /api/admin/apply-jobs/:id/undo`) | 되돌리면 그 반영이 만든 블록이 지워지고, 블록에 달린 것도 함께 지워진다(`on delete cascade`). 내용을 고치려는 것이면 되돌리지 말고 **다시 반영**한다 — 같은 항목은 같은 블록으로 이어져 기록이 남는다(`DECISIONS.md` 12-08 겹치기) |
| 개념 글 한 블록 | 블록 버전 목록에서 앞 버전으로(`block_revisions`) | — |
| 비밀 키가 샜다 | 아래 "비밀값" | 되돌리기가 아니라 **교체**다 |

배포 순서: DB(migration) 먼저 → 코드. 되돌릴 때는 거꾸로 코드 먼저.

## 문제가 생기면

| 증상 | 먼저 볼 곳 |
|---|---|
| 화면이 안 열림 | Vercel 배포 상태(최근 배포가 실패했는지) |
| "저장하는 중…"이 계속 뜸 | 서버 `/health`, Render 로그. 서버가 잠들었으면 잠시 뒤 다시 |
| 429 "요청이 너무 많습니다" | 요청 제한(`server/src/middleware/security.middleware.ts`): 토큰당 1분 600번, IP당 1분 1,500번. `Retry-After` 헤더만큼 기다린다 |
| 로그인 실패 | [`AUTH.md`](AUTH.md), Supabase Auth 설정의 허용 주소(사용자 확인) |
| 서버 오류(500) | Render 로그의 `[Server]` · `[Supabase]` · `[Storage]` 줄. 응답에는 내부 글을 싣지 않는다(`error.middleware.ts`) |
| 방금 올린 과목 내용이 안 보임 | 반영이 끝났는지(반영 기록), 브라우저 새로고침 |

## 로그

- 서버는 `console.error`로 예상 못 한 오류와 Supabase · Storage 오류를 남긴다(Render 로그에서 본다).
- 요청마다 한 줄 로그가 남는다(메서드 · 경로 · 상태 · 걸린 시간 · 사용자 id — `server/src/middleware/requestLog.middleware.ts`). 본문 · 토큰 · 쿼리 문자열은 찍지 않는다.
- 로그에 비밀 키 · 토큰 · 요청 본문을 쓰지 않는다(`server/tests/security-rules.test.ts`가 지킨다).

## 비밀값

| 값 | 어디에 두나 | 수명 | 교체 |
|---|---|---|---|
| `SUPABASE_SECRET_KEY` (서버 → DB) | Render 환경 변수, 로컬 `server/.env` (`.env*`는 git에서 제외) | **만료 없음** — 그래서 주기를 정해 바꾼다 | **학기마다 한 번 + 노출되면 바로** (주기는 제안 — 사용자 확인) |
| publishable 키 (브라우저 → 로그인) | Vercel 환경 변수 `VITE_SUPABASE_PUBLISHABLE_KEY` | 공개돼도 되는 키. 브라우저 역할은 표 · 함수 권한이 없다 | secret 키를 바꿀 때 함께 확인 |
| 구글 OAuth 클라이언트 시크릿 | Supabase Auth 설정 | 만료 없음 | 노출되면 구글 콘솔에서 새로 발급 |
| `GEMINI_API_KEY` (서버 → AI) | Render 환경 변수, 로컬 `server/.env`. 없으면 "AI에게 물어보기"가 준비 중 | 만료 없음 | 노출되면 AI Studio에서 지우고 새로 발급. 학기마다 한 번 |
| `GEMINI_MODEL` (비밀 아님) | `render.yaml`에 값이 적혀 있다 | — | 모델을 바꿀 때 |
| `TOSS_SECRET_KEY` (서버 → 결제 승인) | Render 환경 변수, 로컬 `server/.env`. **`test_sk_` 키만** — 다른 키면 서버가 결제를 거절한다 | 만료 없음 | 노출되면 개발자센터에서 다시 발급 |
| `TOSS_WEBHOOK_SECRET` (웹훅 서명 검사, 선택) | Render 환경 변수 | 만료 없음 | 웹훅을 다시 등록하면 함께 |
| `VITE_TOSS_CLIENT_KEY` (화면 → 결제창) | Vercel 환경 변수, 로컬 `.env.local`. **비밀이 아니다**(화면 코드에 그대로 보인다). `test_ck_` 키만 쓴다 | — | 시크릿 키를 바꿀 때 함께 |
| 사용자 액세스 토큰 | 브라우저(Supabase SDK) | 1시간(`supabase/config.toml`의 `jwt_expiry`) | 저절로 |
| 파일 주소(서명 URL) | 응답 안 | 올린 파일 확인용 60초, 그림 받기 24시간(`server/src/utils/signedUrls.ts`) | 저절로 |

교체 절차: Supabase → API Keys에서 새 키 발급 → Render 환경 변수와 `server/.env`를 새 값으로 → 서버 다시 시작 → `/health`와 점검표 2~4 → 옛 키 폐기. 키는 코드 · 문서 · 대화에 붙이지 않는다.
예전에 노출됐던 secret 키를 실제로 바꿨는지는 저장소로 알 수 없다 **(사용자 확인)**.

## 바깥 서비스 — 무엇을 주고, 끝나면 무엇을 거두나

| 서비스 | 무엇에 쓰나 | 넘어가는 데이터 | 우리가 가진 키 · 권한 | 수업이 끝나면 |
|---|---|---|---|---|
| Supabase | DB · 로그인 · 파일 | 전부: 프로필(이메일 · 이름 · 닉네임), 과목 글, 올린 원본 자료, 풀이 · 펜 · 포스트잇 | secret 키(서버), publishable 키(화면), 대시보드 계정 | 계속 쓸지 정한다. 안 쓰면 원본 자료(Storage)부터 지우고 키 폐기 |
| Vercel | 화면 배포 | 화면 코드, 환경 변수(공개 키 · 서버 주소) | GitHub 저장소 연결 | 미리보기 배포 정리(아래 방치 자산). 주소는 제출물이라 남긴다 |
| Render | 서버 배포 | 서버 코드, 환경 변수(**secret 키**), 요청 로그 | GitHub 저장소 연결 | 서비스를 내리면 환경 변수의 secret 키도 함께 폐기 |
| GitHub | 코드 · 검사 | 코드, 과목 결과물(`과목/<이름>/Work`의 글). **강의 원본은 올리지 않는다**(`.gitignore`의 `BaseData` · `samples`) | 저장소 권한, Actions | 제출한 저장소 2개는 남긴다 |
| 구글 로그인 | 계정 확인 | 구글 → 우리: 이메일 · 이름 · 프로필 그림 | OAuth 클라이언트(ID · 시크릿) | 안 쓰면 구글 콘솔에서 클라이언트 삭제 |
| Google Gemini API | "AI에게 물어보기" — 서버가 부른다([`AI_FEATURE.md`](AI_FEATURE.md)) | 물을 때마다: 그 문제(지문 · 선지 · 정답 · 해설) · 이어진 수업 글 일부 · 학생이 쓴 질문. **계정 정보(이메일 · 이름 · id)는 보내지 않는다.** 무료 등급은 보낸 글이 Google의 제품 개선에 쓰일 수 있다 | `GEMINI_API_KEY`(서버) | AI Studio에서 키 삭제 |
| 토스페이먼츠 | 테스트 결제([`MONETIZATION.md`](MONETIZATION.md)) | 주문 번호 · 상품 이름 · 금액 · 사람마다 다른 구매자 번호(무작위 값). 결제창에 넣는 값은 토스가 직접 받는다 | 테스트 클라이언트 키(화면) · 테스트 시크릿 키(서버) | 개발자센터에서 키 다시 발급 · 웹훅 삭제 |
| ChatGPT · Gemini | 과목 만들기(사람이 zip을 올리고 결과를 받는다) | **주인이 올리는 zip**: 교재 · 노트 · 전사본 쪽 글과 그림, 지시문. 학생 기록 · 계정 정보는 들어가지 않는다 | 없음(각자 자기 AI 계정) | 각자 그 대화 · 올린 파일을 지운다 |

바깥 서비스를 더 붙이면 이 표에 줄을 더하고 [`SECURITY.md`](SECURITY.md)의 새 기능 체크리스트를 따른다.
대시보드 계정 넷(Supabase · Vercel · Render · GitHub)의 2단계 인증과 DB 백업 여부는 저장소로 알 수 없다 **(사용자 확인)**.

## 방치 자산 — 안 쓰는데 남아 있는 것

안 쓰는 것이 남아 있으면 관리 밖에서 뚫린다. 지금 남아 있는 것과 언제 치울지다.

| 무엇 | 지금 | 왜 남겼나 | 언제 · 어떻게 |
|---|---|---|---|
| Vercel 미리보기 주소 | PR마다 생길 수 있다(설정은 사용자 확인) | 병합 전에 화면을 보려고 | 수업 뒤 옛 미리보기 배포 정리. 미리보기가 어느 서버 · DB를 보는지도 Vercel 환경 변수에 달렸다(사용자 확인) |
| 옛 표 `access_requests` · `access_grants` · `prompt_requests` | 화면 · 서버가 읽지 않는다(`access_invites`는 첫 닉네임에만) | 지우는 SQL은 되돌릴 수 없다 | 시험 뒤 사용자 허락을 받고 migration으로 |
| 옛 주소 `/api/access-requests` + 환경 변수 `AUTO_APPROVE_EMAILS` | 화면이 부르지 않는다 | 수업 실습 구조를 보여 주는 코드 | 시험 뒤 표와 함께 |
| 옛 칸 `profiles.role` · `status` · `display_name`, `quiz_user_state.feedback_memo`, `subjects.visibility` | 안 읽는다 | 위와 같다 | 위와 같다 |
| 옛 코드 `src/core/roundtrip/`, `prompts/` | 지금 흐름이 쓰지 않는다 | "시험 뒤에 걷어내고 그전엔 건드리지 않는다"(`DECISIONS.md` 11-15) | 시험 뒤 |
| `supabase/config.toml`의 `sql_paths = ["./seed.sql"]` | 가리키는 파일이 없다 | Supabase 기본 설정 그대로 | 설정 정리할 때 |
| 지운 과목이 남긴 Storage 파일 | 12-08에 약 290MB를 확인했다(`DECISIONS.md` 12-08). 다 정리됐는지는 사용자 확인 | 과목을 지워도 파일이 안 지워지던 버그 | 과목 용량 화면에서 확인 |
| 워커 브랜치 · worktree | 병합된 `claude/*` · `codex/*` 브랜치 | 작업 기록 | 병합 확인 뒤 정리(병합 안 된 브랜치는 지우지 않는다) |

## 의존성 점검

- 커밋 · 배포 전과 패키지를 바꿀 때 `npm run security:check`(화면 · 서버 `npm audit` + 보안 지킴이 테스트). CI는 매주 월요일에도 돈다(`.github/workflows/security.yml`).
- 2026-11-23 기록(`npm audit --omit=dev`): 서버 0개. 화면 낮음(low) 4개 — 모두 `katex`와 그것을 쓰는 수식 도구의 같은 건. 고치려면 `katex`의 큰 버전을 올려야 해서 미뤘다. 수식은 과목 글에만 쓰이고 HTML은 렌더링하지 않는다(`AGENTS.md`). 시험 뒤 올려 수식 화면과 테스트를 확인한다. **이 숫자는 그날 것이다** — 지금 값은 `npm run security:check`로 다시 본다.

## 남은 일정

| 날짜 | 무엇 | 확인 |
|---|---|---|
| 12/6 | 제출 끝(사이트 주소 + 저장소 2개) | 두 주소는 바꾸지 않는다 |
| 12/14 | 수업 발표 | 발표 전날 위 점검표를 한 번 돈다. 서버가 잠들어 있지 않게 발표 직전에 사이트를 한 번 연다 |
| 12/21 | 기말고사 | — |
