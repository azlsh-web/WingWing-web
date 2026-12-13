# D-perf-12 로딩 최적화 1 · 2단계

## 한 일

### 1단계 (98a82f51) — Lead가 병합 · 적용 뒤, DB 함수 부분은 되돌림
- `get_snapshot`의 `covered_node_ids`를 한 번에 모으기(출력 md5 동일, 세 과목) → **2026-12-14 01:00 Lead가 되돌림**(`20261214011000`). 원인이 이 판인지는 확인하지 못했다(되돌린 뒤에도 55초).
- 남아 있는 것: 시간 초과는 다시 안 함(`retrySubject`), 그림 주소 300개 묶음 동시에.

### 2단계 — 과목을 두 번에 받기 (main d1a508c8 위)
- DB `20261214020000_study_snapshot.sql`: `get_study_snapshot`(문제는 요약 칸만, 수업 기록 비움) · `get_quiz_bodies` · `run_as_user` 허용 목록. 본문 모양은 지금 운영의 `get_snapshot`(되돌린 것)과 같고, 둘 다 `work_mem 64MB`.
- 서버: `GET /api/subjects/:id/snapshot?view=study`, `GET /api/subjects/:id/quizzes`(로그인 + `requireRead`).
- 화면: 과목 화면 · 탭 제목 · 홈 미리 받기만 나눠 받는다. 문제집 · 탐험 맵은 본문이 올 때까지 뼈대, 못 받으면 [다시 시도]. `getSnapshot`은 그대로(🪄 · ✎ · 개발자 화면).
- 본문 없음은 타입(`QuizSummary` · `StudySnapshot`)으로 구분. 빈 글자로 채우지 않는다.
- 되돌림 스위치: `src/app/features.ts`의 `SPLIT_QUIZ_BODIES`(false면 예전처럼 `getSnapshot` 하나). `FEATURES` 목록에 넣지 않은 까닭: 그 목록은 숨긴 기능이고 `features.test.ts`가 통째로 비교한다.
- 자동 대체: 가벼운 스냅숏 · 본문 받기가 실패하면 `getSnapshot`으로 받는다. **시간 초과만은 대체하지 않는다**(바쁜 서버에 더 무거운 요청을 얹게 된다 — 브리프의 "실패하면"에서 벗어난 점).
  나눠 받기 요청은 자동 재시도를 끈다(대체가 곧 한 번의 재시도 — 요청 수가 예전의 `getSnapshot` + 재시도 1번을 넘지 않게).
- `App.tsx`는 Lead 허락(2026-12-14)으로 탭 제목 몇 줄만.
- `tools/perf/measure.ts`가 두 새 응답의 크기 · 시간도 잰다. e2e `quiz-bodies.spec.ts`(본문이 늦게 올 때).

## 완료 기준 — 통과/미통과, 확인 방법

| 검사 | 결과 |
|---|---|
| `npm test` | 통과 533/533 |
| `cd server && npm test` | 통과 jest 478 · SQL 29 (합치면 `get_snapshot`과 같음 · `work_mem` · 브라우저 역할 실행 불가 포함) |
| `npm run build` · `npm run lint` · `npm run security:check` | 통과 (audit low 1건은 원래 있던 것) |
| `ww-route-check` · `ww-check` | 통과, 새 뼈대는 PC · 폰 스크린샷으로 확인 |
| `npm run e2e` (`--workers=2`) | 126건 중 115 통과 · 9 건너뜀 · 2 실패 → 둘 다 4번씩 다시 돌려 통과. 하나는 새 검사의 타이밍(늦춤을 늘림), 하나는 "펫쌤 설명에도 형광펜"(흔들림, 원인은 확인 못 함) |
| 스위치 끔 | 문제집 e2e 16/16 통과 |

- e2e 전체를 작업자 4개로 돌렸을 때는 이 컴퓨터에서 첫 화면이 5초를 넘겨 여러 건 시간 초과였다. 2개로 낮춘 결과가 위 표.
- 마지막 고침(나눠 받기 자동 재시도 끄기)은 전체 e2e 뒤에 넣었다. 그 뒤에는 단위 테스트 · 빌드 · `quiz-bodies` e2e만 다시 돌렸다.
- **미통과:** `tools/perf/measure.ts` 전후 크기 — 운영 DB 접속 금지라 못 했다.

## 남은 일
- **배포 순서: `db push`(20261214020000) 먼저, 그다음 병합 · push.** 거꾸로 해도 화면은 동작하지만(대신 받기) 과목을 열 때마다 실패 요청이 하나씩 더 나간다.
- 운영 크기 · 시간 전후 측정(접속 금지라 못 함). 추정: NEW 첫 요청 9.1MB → 약 5.5MB(계획의 5.2MB + 요약에 넣은 칸 넷 약 0.3MB), 본문은 따로 약 3MB. 첫 화면은 빨라지지만 **두 번 받는 합계는 줄지 않고 요청은 하나 는다.** 풀렸을 때 `tools/perf/measure.ts`로 잰다(`WW_SERVER_ROOT`를 새 코드 있는 폴더로).
- 탐험 맵(옛 생명과학)이 NEW 글을 읽을 때는 여전히 `getSnapshot`(전체).

## 제안:
- `docs/ARCHITECTURE.md` 데이터 흐름에 "과목 화면은 study + quizzes 두 번" 한 줄.
- `DECISIONS.md`: "로딩 2단계: 과목을 두 번에 받는다(되돌림 `SPLIT_QUIZ_BODIES`), 시간 초과는 대신 받지도 다시 하지도 않는다".
- `docs/ERD.md`에 새 DB 함수 둘(해당 절이 있으면).

보안: 새 주소 둘 다 로그인 + `requireRead`, 새 DB 함수는 브라우저 역할의 실행 권한을 거두고 서버만 부른다(SQL 테스트). 의존성 변화 없음.
