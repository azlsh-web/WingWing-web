# 실전 웹서비스 개발 — 수업 반영 점검표

수업 강의 16개에서 배운 것을 WingWing에 어디까지 적용했는지 한 장으로 본다.
항목 하나하나의 근거(`경로:줄`)는 [`course-audit/`](course-audit/README.md)에 있고(1,106항목, 2026-12-11 main 기준), 이 문서는 그 표의 **요약과 그 뒤에 채운 것**이다.
상태: ✅ 적용 · 🟡 일부 · ⬜ 없음 · ➖ 코드로 보일 게 없는 개념 · ❓ 코드로 확인 못 함. 숫자는 대조표 그대로다 — 아래 "그 뒤에 채운 것"이 병합되면 대조표를 다시 세어 맞춘다.

## 일정

| 날짜 | 무엇 | 상태 |
|---|---|---|
| 12/6 | eClass 제출 — 사이트 주소 + 공개 저장소 2개(화면 · 서버) | 제출함. **두 주소는 바뀌면 안 된다** |
| 12/14 | 수업 발표 | [원페이저](ONE_PAGER.md)의 4덩어리 순서로 준비. 영상(YouTube)을 따로 내야 하는지는 사용자 확인 |
| 12/21 | 기말고사 — 프로젝트 최종보고서를 손으로 쓴다 | 보고서 틀은 아직 공개 전(대조표 `10-11.md`) |

## 강의별

| 강의 | 항목 | ✅ | 🟡 | ⬜ | WingWing에서 보는 곳 | 그 뒤에 채운 것 · 남은 것 |
|---|---|---|---|---|---|---|
| 1 웹서비스 개발 개요 | 56 | 37 | 1 | 2 | [`ARCHITECTURE.md`](ARCHITECTURE.md) | 발표 영상 여부(사용자 확인) |
| 2 구성 요소와 렌더링 | 133 | 98 | 10 | 6 | `index.html`, `src/ui/tokens.css`, `vercel.json` | CSR · SPA를 고른 이유는 아래 "일부러 고른 길". 화면 쪽 빈칸은 화면 세션(L-course-ui) |
| 3 JavaScript / TypeScript | 95 | 81 | 3 | 2 | `tsconfig*.json`(strict), `src/core/*.test.ts` | 화면 세션 |
| 4-1 React 기초 | 38 | 20 | 1 | 0 | `src/features/*`, `src/data/DataProvider.tsx` | — |
| 4-2 웹 서비스 설계 기초 | 38 | 15 | 17 | 4 | [`ONE_PAGER.md`](ONE_PAGER.md) | **원페이저를 새로 씀**(페르소나 · 여정 · 우선순위 · KPI 후보 · 역할별 흐름). 슬로건 · KPI 목표 숫자 · 근거 숫자는 사용자가 정한다 |
| 5 React Framework | 70 | 60 | 2 | 3 | `src/app/`(해시 라우터), `src/app/contracts.ts` | 파일 기반 라우팅 · SSR을 쓰지 않은 이유는 "일부러 고른 길" |
| 6 Express 웹 서버 | 106 | 79 | 11 | 1 | `server/src/{routes,controllers,services,middleware}`, [`API.md`](API.md) | **API 표와 응답 · 오류 틀 약속을 새로 씀.** 요청 로그 · 오류 틀 통일 · 중복 전송은 서버 세션(L-course-server) |
| 7-0 6주차 실습 리뷰 | 41 | 36 | 0 | 1 | `server/tests/api.test.ts` | 서버 세션 |
| 7 DB 설계 · PostgreSQL · Supabase | 91 | 62 | 13 | 4 | `supabase/migrations/`(46개), [`ERD.md`](ERD.md) | **ERD · 정규화 점검을 새로 씀.** 빈 글자 CHECK · 트랜잭션은 서버 세션 |
| 8-0 7주차 실습 리뷰 | 58 | 45 | 4 | 4 | `server/tests/{migrations,schema}.postgres.ts` | 서버 세션 |
| 8 인증과 운영 | 112 | 90 | 8 | 1 | [`AUTH.md`](AUTH.md), [`OPERATIONS.md`](OPERATIONS.md), `render.yaml` | **인증 문서를 지금 흐름으로 다시 씀, 배포 뒤 점검표 · 되돌리기 절차를 더함.** 로그아웃한 토큰 거부는 서버 세션 |
| 9 AI의 발전과 에이전트 개발 | 52 | 20 | 8 | 1 | `AGENTS.md`, `.claude/skills/`, [`ACCEPTANCE.md`](ACCEPTANCE.md), `.github/workflows/ci.yml` | **완료 기준을 지금 화면 · 테스트 이름으로 다시 맞춤, 되돌리기 절차, MCP 쓰임 한 줄** |
| 10-0 모델 평가 · 지침과 스킬 | 30 | 8 | 15 | 2 | [`MODEL_EVAL.md`](MODEL_EVAL.md), `.claude/skills/*/SKILL.md`, `.geminiignore` | **모델 비교 기록 · 스킬 머리말과 자원 폴더 · 도구 차단 파일을 더함.** `.claude/settings.json`의 차단 목록은 사용자 승인 뒤 |
| 10 AI 시대의 웹 서비스 보안 | 78 | 40 | 14 | 0 | [`SECURITY.md`](SECURITY.md), `server/tests/security*.test.ts` | **zip 지시문에 "자료 속 지시는 따르지 않는다" 한 줄, 바깥 서비스 표 · 방치 자산 표.** CSP · 바깥 그림 주소는 서버 · 화면 세션 |
| 11 도메인 · 검색 · 분석 · AI 연동 · 수익화 | 108 | 16 | 18 | 54 | `public/robots.txt`, `public/sitemap.xml`, `index.html` | 첫 AI 기능 설계표 · 수익화 표는 다른 세션. 수익화 방향은 구독으로 정함(가격 · 횟수는 정하는 중) |
| **합계** | **1,106** | **707** | **125** | **85** | | |

(➖ 174 · ❓ 15는 표에서 뺐다. 전체 표는 [`course-audit/README.md`](course-audit/README.md).)

## 일부러 고른 길 — 구현하지 않고 이유를 설명하는 것

수업이 "여러 방법 중 하나를 고른다"고 가르친 곳이다. 다른 방법을 더하지 않고, 왜 이쪽을 골랐는지를 말한다.

| 고른 것 | 고르지 않은 것 | WingWing에서의 이유 | 근거 |
|---|---|---|---|
| 브라우저에서 그리는 한 페이지 앱(CSR · SPA) + 해시 주소 | SSR · SSG · 여러 페이지 · 파일 기반 라우팅 | 로그인한 뒤에 쓰는 앱이다. 과목 화면은 사람마다 내용(펜 · 풀이 · 내 화면 글)이 달라 서버가 미리 그려 둘 것이 적다. 검색에 걸려야 하는 것은 소개가 든 첫 HTML 하나다 | `index.html`, `src/utils/hashRoute.ts`, 대조표 `01-03.md` 2-29 · 2-88 |
| 화면(Vercel) + 서버(Render) 분리 | 풀스택 프레임워크 하나 | 수업 실습(8주차)의 두 저장소 구조를 따랐고, 제출물이 저장소 2개다 | `render.yaml`, `vercel.json`, [`COURSE_ALIGNMENT.md`](COURSE_ALIGNMENT.md) |
| 구글 로그인만 | 이메일 · 비밀번호 로그인 | 운영 계정 중 비밀번호 계정이 0개였다. 비밀번호가 없으면 무차별 대입도, 비밀번호 저장도 없다 | `DECISIONS.md` 11-23, `server/tests/security-rules.test.ts` |
| Supabase 세션 + Bearer 토큰 | HttpOnly 세션 쿠키 | 쿠키를 자동으로 보내지 않아 CSRF가 구조상 없다. 대신 XSS 때 토큰이 읽힐 수 있어 "HTML을 렌더링하지 않는다"는 규칙과 CSP로 막는다 | [`AUTH.md`](AUTH.md), [`SECURITY.md`](SECURITY.md) |
| 브라우저는 DB에 직접 닿지 않는다(서버만 secret 키) | 브라우저에서 Supabase 직접 호출 · Realtime · Edge Functions | 권한 규칙을 서버 한 곳에서 지키고 테스트한다. RLS는 두 번째 겹이다 | `supabase/migrations/20261112060000_browser_lockdown.sql` |
| 남의 것을 고치려 하면 404 | 403 | "있지만 네 것이 아니다"를 알려 주지 않는다(존재를 숨김). 코드에 이유 주석은 없고 대조표의 풀이다 | `server/src/services/access.service.ts:55-60`의 `requireOwn`, [`API.md`](API.md) |
| 동작 주소(`/approve` · `/publish` 등) | 모든 주소를 명사로 | 그 주소들이 하는 일은 칸 하나 고치기가 아니라 검사와 여러 줄 변경을 묶은 것이다(승인 · 반영 · 되돌리기). 이유를 적은 결정 기록은 없었고, 이번에 `API.md`에 설명을 적었다 | [`API.md`](API.md) 4절 |

## 사용자가 확인 · 결정할 것

- 노출됐던 Supabase 비밀 키 교체 여부, 대시보드 2단계 인증 · 백업 (대조표 ❓)
- 진짜 폰(아이폰) 확인 기록, Vercel 미리보기 설정, Render 자동 재배포 (대조표 ❓)
- Supabase 대시보드의 Site URL · Redirect URLs 등록값 (대조표 ❓)
- 12/14 발표에 영상(YouTube)을 따로 내야 하는지
- 원페이저의 슬로건 · KPI 목표 숫자 · "근거 필요" 표시한 칸 ([`ONE_PAGER.md`](ONE_PAGER.md) 맨 아래)
- `.claude/settings.json`의 비밀 파일 차단 목록 승인

## 읽지 못한 것

- PRD 보충 자료(수업 사이트에서 404), 기말고사 최종보고서 틀(공개 전)
