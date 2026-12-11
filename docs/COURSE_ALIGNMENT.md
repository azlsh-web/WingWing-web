# 실전웹서비스개발 실습과 WingWing

| 강의 | WingWing에 적용한 내용 | 확인 방법 |
| --- | --- | --- |
| 4–5주차 설계·React | 학습 흐름과 완료 조건을 정하고 React·TypeScript 화면에서 과목, 단원, 문제 풀이를 연결한다 | [원페이저](ONE_PAGER.md), [완료 기준](ACCEPTANCE.md), `npm run e2e` |
| 6주차 Express·REST | 라우트에서 인증과 역할을 확인하고 컨트롤러와 서비스에서 요청과 데이터 처리를 나눈다 | [API 표](API.md), `server/`에서 `npm test`, Render의 `GET /health` |
| 7주차 PostgreSQL·Supabase | 테이블과 관계를 SQL 마이그레이션으로 관리한다. 🪄 반영과 되돌리기는 한 트랜잭션에 담는다 | [표 관계와 정규화](ERD.md), `server/`에서 `npm run test:sql` |
| 8주차 인증·운영 | Google OAuth로 로그인하고 Bearer 토큰으로 API에 요청한다. React는 Vercel, Express는 Render에서 각각 배포한다 | [인증 흐름](AUTH.md), 운영에서 로그인·과목 조회·기록 저장·재접속 확인 |
| 9–10주차 개발과 보안 | 작업 지침, CI, 요청 검증, 역할 확인, CORS, 업로드 검사를 운영한다 | [보안 규칙](SECURITY.md), 양쪽 GitHub Actions |
| 11주차 공개 페이지·검색 | 첫 HTML에 서비스 소개와 메타데이터를 제공한다. 운영 HTTPS 주소로 `robots.txt`와 `sitemap.xml`을 제공한다 | 빌드의 `dist/index.html`, `dist/robots.txt`, `dist/sitemap.xml` 검토 |

아주대 계정으로 로그인하면 공개 과목을 보고, 신청 없이 자기 과목을 만들 수 있다(한 사람 1과목, 2026-12-08). 만든 과목을 모두에게 공개하려면 주인이 신청하고 관리자가 승인한다. 관리자 권한은 공개 승인 · 내리기와 사용자 관리에 쓰인다. 학습 기록 API는 인증 결과의 사용자 ID를 사용한다. 강의 16개 전체와의 대조는 [수업 반영 점검표](COURSE_CHECKLIST.md)에 있다.

8주차 OAuth·Bearer 토큰과 10주차 HttpOnly 세션 쿠키는 인증 구조가 다르다. 현재 WingWing은 Supabase SDK가 세션을 복원하는 8주차 흐름을 사용한다. 서버 세션으로 전환할 때는 OAuth 콜백, 갱신 및 로그아웃, 쿠키 출처, 상태 변경 요청 검사를 한 번에 검증해야 한다.

11주차의 사이트 소유권 확인, 통계 계정 연결, 별도 도메인, 서버 AI 호출, 수익화는 운영자가 적용 범위를 정해야 하는 항목이다. 현재 학습 자료 생성은 마술봉으로 입력을 준비하고, 결과를 검사한 뒤 반영하는 흐름이다. 공개 검색 대상은 서비스 소개 페이지다.

## 클라이언트와 서버 저장소 준비

Git과 Node.js 24가 있는 원본 저장소에서 실행한다. 출력 경로는 아직 없어야 한다. 명령은 지정한 Git 커밋의 파일을 읽으므로 작업 중인 수정 파일이나 로컬 `.env`가 포함되지 않는다.

```sh
node tools/course-export.mjs ../wingwing-course-repositories HEAD
```

- `WingWing-client`는 React 소스와 Vercel 설정이 있다. 저장소 루트에서 `npm ci`, `npm test`, `npm run build`를 실행한다.
- `WingWing-server`는 Express 소스, Render 설정과 Supabase 마이그레이션이 있다. `server/`에서 같은 검사와 `npm run typecheck`를 실행한다.
- 업로드 정책의 클라이언트·서버 일치 여부는 원본 저장소 CI에서 확인한다. 서버만 내보낸 경우에는 서버 검증과 DB의 업로드 제한 검사가 실행된다.

두 저장소에는 같은 시점의 코드를 게시한다. 제출용 저장소에서 직접 배포하는 경우 각 저장소의 README에 적힌 Vercel과 Render 설정을 사용한다. 기존 운영 주소를 사용하는 경우 Vercel의 API 주소, Render의 `CLIENT_URL`, Supabase의 OAuth 복귀 URL에 기존 주소를 사용한다. 배포 후 `/health`에서 응답을 확인하고 지정한 시험 계정으로 Google 로그인 → 과목 조회 → 풀이 저장 → 새로고침을 확인한다. 공개 신청·승인은 별도 시험 계정으로 확인한다([배포 뒤 점검표](OPERATIONS.md)).

## Project Final 제출 확인

**제출은 끝났다**(2026-12-06, 사이트 주소 + 저장소 주소 2개). 그래서 운영 주소와 두 저장소 주소는 바꾸지 않는다. 남은 일정은 12월 14일 수업 발표와 12월 21일 기말고사(프로젝트 최종보고서를 손으로 작성)다.

eClass 과제 마감은 **2026년 12월 6일 일요일 23:59 한국시간**이었다. eClass에는 최종 HTTPS 웹 서비스 주소, 공개 GitHub 클라이언트 저장소 주소, 공개 GitHub 서버 저장소 주소를 제출한다. 두 저장소의 기본 브랜치에서 최종 커밋이 마감 이전인지, 로그아웃 상태에서도 두 저장소를 열 수 있는지 확인한다. Discord의 `project` 채널에는 최종 웹 서비스 주소를 올린다.

강의 자료는 [실전 웹서비스 개발 2026-2 강의 목록](https://ajou-hyunseok-oh.github.io/pwd-2026-2/)에서 볼 수 있다. 저장소 배치는 [8주차 클라이언트 실습](https://github.com/ajou-hyunseok-oh/pwd-week8-client)과 [8주차 서버 실습](https://github.com/ajou-hyunseok-oh/pwd-week8-server)의 구성을 따른다.
