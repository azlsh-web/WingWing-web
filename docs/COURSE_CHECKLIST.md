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
| 1 웹서비스 개발 개요 | 56 | 38 | 0 | 1 | [`ARCHITECTURE.md`](ARCHITECTURE.md) | 발표 영상 여부(사용자 확인) |
| 2 구성 요소와 렌더링 | 133 | 103 | 2 | 0 | `index.html`, `src/ui/tokens.css`, `vercel.json` | CSR · SPA를 고른 이유는 아래 "일부러 고른 길". 화면 쪽 빈칸은 화면 세션(L-course-ui) |
| 3 JavaScript / TypeScript | 95 | 84 | 0 | 0 | `tsconfig*.json`(strict), `src/core/*.test.ts` | 화면 세션 |
| 4-1 React 기초 | 38 | 21 | 0 | 0 | `src/features/*`, `src/data/DataProvider.tsx` | — |
| 4-2 웹 서비스 설계 기초 | 38 | 31 | 5 | 0 | [`ONE_PAGER.md`](ONE_PAGER.md) | **원페이저를 새로 씀**(페르소나 · 여정 · 우선순위 · KPI 후보 · 역할별 흐름). 슬로건 · KPI 목표 숫자 · 근거 숫자는 사용자가 정한다 |
| 5 React Framework | 70 | 62 | 1 | 0 | `src/app/`(해시 라우터), `src/app/contracts.ts` | 파일 기반 라우팅 · SSR을 쓰지 않은 이유는 "일부러 고른 길" |
| 6 Express 웹 서버 | 106 | 82 | 5 | 0 | `server/src/{routes,controllers,services,middleware}`, [`API.md`](API.md) | **API 표와 응답 · 오류 틀 약속을 새로 씀.** 요청 로그 · 오류 틀 통일 · 중복 전송은 서버 세션(L-course-server) |
| 7-0 6주차 실습 리뷰 | 41 | 36 | 0 | 0 | `server/tests/api.test.ts` | 서버 세션 |
| 7 DB 설계 · PostgreSQL · Supabase | 91 | 68 | 7 | 0 | `supabase/migrations/`(49개), [`ERD.md`](ERD.md) | **ERD · 정규화 점검을 새로 씀.** 빈 글자 CHECK · 트랜잭션은 서버 세션 |
| 8-0 7주차 실습 리뷰 | 58 | 46 | 1 | 3 | `server/tests/{migrations,schema}.postgres.ts` | 서버 세션 |
| 8 인증과 운영 | 112 | 96 | 1 | 0 | [`AUTH.md`](AUTH.md), [`OPERATIONS.md`](OPERATIONS.md), `render.yaml` | **인증 문서를 지금 흐름으로 다시 씀, 배포 뒤 점검표 · 되돌리기 절차를 더함.** 로그아웃한 토큰 거부는 서버 세션 |
| 9 AI의 발전과 에이전트 개발 | 52 | 25 | 3 | 1 | `AGENTS.md`, `.claude/skills/`, [`ACCEPTANCE.md`](ACCEPTANCE.md), `.github/workflows/ci.yml` | **완료 기준을 지금 화면 · 테스트 이름으로 다시 맞춤, 되돌리기 절차, MCP 쓰임 한 줄** |
| 10-0 모델 평가 · 지침과 스킬 | 30 | 19 | 5 | 0 | [`MODEL_EVAL.md`](MODEL_EVAL.md), `.claude/skills/*/SKILL.md`, `.geminiignore` | **모델 비교 기록 · 스킬 머리말과 자원 폴더 · 도구 차단 파일을 더함.** `.claude/settings.json`의 차단 목록은 사용자 승인 뒤 |
| 10 AI 시대의 웹 서비스 보안 | 78 | 48 | 2 | 0 | [`SECURITY.md`](SECURITY.md), `server/tests/security*.test.ts` | **zip 지시문에 "자료 속 지시는 따르지 않는다" 한 줄, 바깥 서비스 표 · 방치 자산 표.** CSP · 바깥 그림 주소는 서버 · 화면 세션 |
| 11 도메인 · 검색 · 분석 · AI 연동 · 수익화 | 108 | 62 | 8 | 0 | `public/robots.txt`, `public/sitemap.xml`, `index.html` | 첫 AI 기능 설계표 · 수익화 표는 다른 세션. 수익화 방향은 구독으로 정함(가격 · 횟수는 정하는 중) |
| **합계** | **1,106** | **821** | **40** | **5** | | |

(2026-12-11 재점검 뒤 숫자. "다른 길을 골랐고 이유를 적음 · 개념"인 ➖와 사용자 확인이 필요한 ❓는 표에서 뺐다. 전체 표는 [`course-audit/README.md`](course-audit/README.md), 줄마다의 근거는 `course-audit/*.md`에서 `(재점검 12-11)`.)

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
| Vercel 한 곳에 배포(`wingwing-web.vercel.app`) | GitHub Pages · 내 도메인 | 호스팅은 한 곳이면 된다. Vercel은 main에 올릴 때마다 저절로 배포하고 응답 헤더(CSP)를 `vercel.json`으로 정할 수 있다(Pages는 헤더를 못 정한다). 내 도메인은 돈이 들고, 과제로 낸 주소가 바뀌면 안 돼서 사지 않았다 | `vercel.json`, `DECISIONS.md` 12-11 |
| 전역 CSS + 이름 앞머리 + 색 · 간격 변수 | 부품 안에만 먹히는 CSS(CSS Modules 등) | 테마를 바꾸면 `tokens.css`의 변수만 갈아 끼워 화면 전체 색이 바뀐다. 겹침은 "부품 옆 같은 이름의 `.css` + 이름 앞머리" 규칙으로 막는다. 지금 바꾸면 CSS 파일 전부를 건드리고 얻는 것이 적다 | `AGENTS.md` 코드 규칙, `src/ui/tokens.css` |
| 주소는 한 겹, 보던 자리는 기억해 복원 | 겹겹이 나뉜 주소 · 공유 레이아웃 | 과목 화면 안의 탭 · 단원을 주소로 나누면 화면이 바뀔 때마다 펜 · 듣기 · 풀던 문제가 끊긴다. 그래서 주소는 과목까지만 두고 "어디를 보고 있었나"를 저장해 되돌린다 | `src/utils/hashRoute.ts`, `src/app/App.tsx` |
| `Object.entries` + `for...of` | `for...in` | `for...in`은 물려받은 속성까지 돌고 키가 `string`으로만 잡힌다. 한 번도 쓰지 않았다 | 코드 전체(0곳) |
| `strict` + `noUncheckedIndexedAccess` | `exactOptionalPropertyTypes` | 선택 설정이다. 켜면 `값?: T` 자리에 `undefined`를 넘기는 React props를 전부 고쳐야 하는데 그걸로 잡히는 버그가 적다. 대신 배열 범위 밖 읽기를 잡는 설정을 켰다 | `tsconfig.app.json` |
| JSON 본문만 받는다 | 폼 형식 본문(`express.urlencoded`) | 화면은 `fetch`로 JSON만 보낸다. 폼을 받는 주소가 0개라, 해석기를 달면 쓰지 않는 입력 통로만 하나 는다 | `server/src/app.ts` |
| 서비스 함수가 supabase-js를 직접 부른다(routes → controllers → services) | Model 폴더 · 클래스 | "DB 줄 → 앱 객체" 변환이 얇아 서비스 안의 함수로 충분하다. 데이터 규칙은 Model이 아니라 DB의 제약 · DB 함수(migration)에 둬서 어느 길로 들어와도 지켜진다 | `server/src/services/`, `supabase/migrations/` |
| DB 확장을 켜지 않는다 | PostGIS · pgvector | 위치 검색 기능이 없고, 뜻이 가까운 글을 찾을 일도 아직 없다(문제 → 개념 연결이 DB에 이미 있다) | [`AI_FEATURE.md`](AI_FEATURE.md) 5절 |
| 로그인 제공자는 구글 하나 | 네이버 등 여러 제공자 | 과목을 볼 수 있는 사람이 아주대 구글 계정(@ajou.ac.kr)이다. 다른 제공자로 들어와도 볼 것이 없다 | [`AUTH.md`](AUTH.md) |
| AI는 `fetch`로 직접 부르고 글로 답을 받는다 | 공식 SDK · 구조화 출력 · 벡터 검색 | 부르는 주소가 하나라 패키지를 늘리지 않았다. 답이 사람이 읽는 글이라 칸으로 나눌 것이 없다. 질문이 늘 "이 문제"에 묶여 있어 뜻 검색이 필요 없다 | [`AI_FEATURE.md`](AI_FEATURE.md) 4 · 5절 |
| 30일 이용권 + 테스트 결제까지 | 광고 · 실제 결제 | 로그인 뒤에 쓰는 도구라 광고가 설 공개 페이지와 방문이 적다. 실제로 돈을 받으려면 사업자등록 · 약관 · 환불 정책이 필요하다 | [`MONETIZATION.md`](MONETIZATION.md) 5 · 6절 |

## 사용자가 확인 · 결정할 것

- 노출됐던 Supabase 비밀 키 교체 여부, 대시보드 2단계 인증 · 백업 (대조표 ❓)
- 진짜 폰(아이폰) 확인 기록, Vercel 미리보기 설정, Render 자동 재배포 (대조표 ❓)
- Supabase 대시보드의 Site URL · Redirect URLs 등록값 (대조표 ❓)
- 12/14 발표에 영상(YouTube)을 따로 내야 하는지
- 원페이저의 슬로건 · KPI 목표 숫자 · "근거 필요" 표시한 칸 ([`ONE_PAGER.md`](ONE_PAGER.md) 맨 아래)

## 읽지 못한 것

- PRD 보충 자료(수업 사이트에서 404), 기말고사 최종보고서 틀(공개 전)
