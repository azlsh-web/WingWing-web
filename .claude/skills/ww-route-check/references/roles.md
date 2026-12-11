# 역할과 응답 코드 (라우트 점검용)

`ww-route-check` 스킬이 필요할 때만 읽는 참고 문서다. 기준은 `docs/ARCHITECTURE.md` §3(역할), `docs/AUTH.md`, `docs/API.md`.

## 역할 셋 (2026-12-08)

| 역할 | 누구 | 검사하는 곳 |
|---|---|---|
| 학생 | 아주대 구글 계정(`@ajou.ac.kr`) 누구나 | `isAuthenticated` → `requireApproved` (`server/src/middleware/auth.middleware.ts`) |
| 과목 주인 | 그 과목의 `subjects.owner_id` | `requireMaker` + 서비스의 `requireOwn` · `requireOwnRow` (`server/src/services/access.service.ts`) |
| 관리자 | `profiles.user_type = 'admin'` | `requireAdmin` |

미들웨어 순서: `isAuthenticated` → `requireApproved` → (`requireMaker` · `requireAdmin`). 순서를 바꾸면 `req.auth`가 없는 채로 역할을 본다.

## 누가 무엇을

| 일 | 로그인 전 | 학생 | 과목 주인 | 관리자 |
|---|---|---|---|---|
| `/health`, 로그인 공급자 상태 | ✅ | ✅ | ✅ | ✅ |
| 공개 과목 · 내 과목 읽기, 담기 | 401 | ✅ | ✅ | ✅ |
| 내 기록(풀이 · 펜 · 포스트잇 · 내 화면 글) | 401 | ✅ 내 것만 | ✅ 내 것만 | ✅ 내 것만 |
| 과목 만들기 | 401 | ✅ 한 사람 1개 | — | ✅ 제한 없음 |
| 과목 내용 고치기 · 🪄 반영 · 자료 올리기 · 지우기 | 401 | 남의 과목 404 | ✅ 내 과목만 | 남의 과목 404 |
| 공개 신청 · 취소 · 내 과목 내리기 | 401 | 404 | ✅ | — |
| 공개 승인 · 거절, 남의 과목 내리기 · 잠금 | 401 | 403 | 403 | ✅ |
| 주인 바꾸기, 용량 한도, 전체 과목 · 사람 목록, 역할 변경, 👁 이 사람으로 보기 | 401 | 403 | 403 | ✅ |

아주대가 아닌 계정(관리자 제외)은 과목 · 기록 · 만들기 주소 모두 403이다.

## 코드를 고르는 기준

| 코드 | 언제 |
|---|---|
| 401 | 토큰이 없거나 틀림 — "누군지 모른다" |
| 403 | 누군지는 알지만 그 **종류의 일**을 할 수 없다(아주대 아님 · 관리자 아님 · 비활성 · 절차를 건너뜀) |
| 404 | 그 **대상**이 없거나, 있어도 내 것이 아니다 — 있다는 것을 알려 주지 않는다 |
| 409 | 지금 상태와 맞지 않는다(이미 처리됨 · 두 개째 · 그사이 바뀜) |
| 400 | 입력이 틀림 |
| 429 | 너무 자주 |

403과 404가 헷갈리면: "주소 전체가 그 역할에게 닫혀 있다" → 403(미들웨어), "주소는 열려 있는데 이 과목 · 이 줄이 내 것이 아니다" → 404(서비스).

## 자동 검사가 있는 곳

| 무엇 | 테스트 |
|---|---|
| 보호된 주소 전부 401, 관리자 주소 403, 아주대 아닌 계정 403 | `server/tests/api.test.ts`의 주소 목록 + `test.each` |
| 남의 과목 404, 한 사람 1과목 409, 공개 신청 → 승인 | `server/tests/services.test.ts` "과목 접근 (access.service)" |
| 본문의 `user_id`를 버린다 | `server/tests/services.test.ts` "자기 기록" |
| 요청 제한 장치가 붙었는가 | `server/tests/security-rules.test.ts` "2. 무차별 대입·요청 제한" |
| 브라우저 역할은 표 · 함수에 못 닿는다 | `server/tests/schema.postgres.ts` |
