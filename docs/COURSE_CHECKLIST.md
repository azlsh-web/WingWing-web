# 실전웹서비스개발 — 수업 반영 체크표

수업에서 배운 것을 WingWing에 어디까지 적용했는지 한눈에 본다. 상태: ✅ 적용 · 🟡 일부 · ⬜ 아직 · ❓ 자료를 못 읽어 확인 못 함.
근거는 저장소 안의 파일이다. 날짜는 2026-11-23 기준.

| 주차 | 주제 | 상태 | 근거 · 남은 것 |
|---|---|---|---|
| 1 | 웹 렌더링(HTML·CSS·JS) | ✅ | `src/` 화면, `src/ui/tokens.css`(디자인 변수) |
| 2 | JavaScript · TypeScript | ✅ | TypeScript strict, `any` 금지(`AGENTS.md`) |
| 3 | React | ✅ | `src/features/*`, 컴포넌트·훅·Context |
| 4 | 설계 · PRD(한 장짜리) | 🟡 | `PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`. PRD 보충 자료는 수업 사이트에서 404라 못 읽음 ❓ |
| 5 | Express · REST · MVCS · TDD | ✅ | `server/src/{routes,controllers,services}`, `server/tests`(jest, 177개) |
| 6 | DB 설계 · Supabase | ✅ | `supabase/migrations`(28개), RLS, PGlite SQL 테스트 |
| 7 | 인증 · JWT · OAuth · RBAC · 트랜잭션 · 배포 | ✅ | `docs/AUTH.md`, 소셜 로그인, 관리자 권한, Vercel(화면) · Render(서버) |
| 8 | AI 에이전트 개발(AGENTS.md · 스킬 · 명세 주도 · 완료 기준) | ✅ | `AGENTS.md`, `CLAUDE.md`, `docs/ACCEPTANCE.md`(입력 → 기대 결과 → 확인) |
| 9 | 자동 테스트 · E2E · 하네스 · CI · 오케스트레이션 · 통합 계약 · 변경 검토 | ✅ | `.github/workflows/ci.yml`(린트·테스트·빌드·E2E), `e2e/`(Playwright PC·폰), `src/app/contracts.ts`, PR 단위 변경 |
| 9 | 강의 09 본문 | ❓ | 수업 사이트에는 있으나 로컬 폴더에 없어 읽지 못함 |
| 10 | AI 웹 서비스 | 🟡 | 🪄 마술봉(수업 자료 → 가공 → 반영, `docs/MAGIC_V3.md`). 실제 서버 첫 실행 기록은 없음 |
| 11 | AI 코딩 에이전트 | ✅ | 세션 브리프·worktree·PR 흐름, 이번 작업 전체가 에이전트로 진행 |
| 12 | 테스트 · 보안 · 품질 | 🟡 | 보안 헤더·요청 제한(`server/src/middleware/security.middleware.ts`, 테스트 5개), 린트·타입, E2E. 의존성 취약점 점검·비밀 키 교체는 사용자 확인 필요 |
| 13 | 운영 · 최종 점검 | ⬜ | 모니터링·로그·장애 대응 문서 없음. 배포 후 점검표 필요 |
| 최종 | 제출(사이트 링크 · GitHub 링크 · 유튜브 영상, 12/14) | ⬜ | 영상 제작 필요 |

## 바로 할 수 있는 다음 일 (코드)
1. 서버 `/health`와 요청 기록(로그)을 점검하는 운영 문서(`docs/OPERATIONS.md`)
2. `npm audit` 결과를 CI에 넣거나 문서화 (의존성 추가는 하지 않음)
3. README에 제출용 링크 자리와 시연 순서 정리

## 사용자 확인이 필요한 일
- 노출된 Supabase 비밀 키 교체(Supabase → API Keys, `server/.env`, Render 환경 변수)
- 강의 09와 PRD 보충 자료를 폴더에 넣기
- 12/14 제출용 영상 촬영
