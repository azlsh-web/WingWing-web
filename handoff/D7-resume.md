# D7-resume ▶ 이어서를 계정에 (UI 재설계 6단계)

## 한 일
- **새 표** `supabase/migrations/20261127010000_quiz_resume.sql` — `quiz_resume (user_id, subject_id, format)` 기본 키, 사람 · 과목 · 유형(ox · mc3 · mc5)마다 한 줄.
  - `pick` jsonb = 문제 패널에서 고른 값 `{scopeIds, book?, bucket?, openBook?}`, `run` jsonb = 풀던 자리 `{scopeIds, book, bucket, openBook, order, quizId}`(다 풀면 null), `run_at`(떠 있는 ▶가 고르는 기준), `updated_at`.
  - 콘텐츠 표와 섞지 않은 사용자 기록. 과목 · 계정을 지우면 같이 지워진다(cascade).
  - RLS 켬 + 정책 `quiz_resume_own`(본인 행만, 읽을 수 있는 과목에만). 브라우저 역할(anon · authenticated)은 권한을 거두고 service_role에만 준다(browser_lockdown과 같은 방식) — 정책은 두 번째 겹.
- **서버 API** (`server/src/services/resume.service.ts`, `controllers/resume.controller.ts`, `routes/subjects.routes.ts` 두 줄)
  - `GET /api/subjects/:id/resume` — 내 줄만(`eq user_id = req.auth.id`). 표가 아직 없으면(PGRST205) 빈 목록.
  - `PUT /api/subjects/:id/resume/:format` `{ pick?, run? }` — 보낸 칸만 바꾼다(upsert onConflict). `requireRead`로 읽을 수 있는 과목에만. 입력은 `utils/input.ts`(uuid · uuidList(범위 500 · 순서 3000) · oneOf(유형 · 문제집 · 묶음) · 참거짓), `quizId`는 `order` 안에 있어야 한다. 본문의 user_id는 버린다.
  - `limits.save`(1분 60번)를 `security.middleware.ts`에 새로 두고 이 PUT에만 붙였다(Lead 허락). `limits.request`(10분 5번)는 문제를 넘길 때마다 저장하면 바로 막혀서.
- **통로** `src/data/port.ts`(이번에 허락): `listQuizResume` · `saveQuizResume` + 타입 `ResumeFormat · QuizPickState · QuizRunState · QuizResumeRow · QuizResumePatch`.
  - http: `src/data/http/resumeApi.ts`(공용 `services/api.ts`는 건드리지 않고 같은 요청 함수를 씀) → httpPort의 열람자 칸. 👁 이 사람으로 보기에서는 막혀(쓰기 거절) ▶가 안 보인다.
  - mock: IndexedDB 저장소 `quizResume:<과목>` — 서버와 같은 규칙(보낸 칸만, run null이면 풀던 자리만 지움).
  - `busy.tsx`: `saveQuizResume`는 "저장하는 중…" 알림에서 뺐다(풀면서 뒤에서 저장).
- **화면**
  - `quiz/resume.ts` `useQuizResume(subjectId)`: 과목에 들어올 때 · 창으로 돌아올 때 늘 다시 받는다(`refetchOnWindowFocus: 'always'`). 저장은 유형마다 1초 묶어 보내고, 창을 가리거나(visibilitychange · pagehide) 과목을 나가면 바로 보낸다. 한 유형에 요청은 한 번에 하나(늦게 보낸 게 먼저 도착해 덮이지 않게). 화면은 보낼 값을 먼저 그린다 — 못 보내면 값은 화면에 남고 다음 저장 때 다시 보낸다.
  - `index.tsx`(작게): 브라우저 저장 대신 훅을 쓰고, 이어 풀기 시작을 `resumeRun` 하나로 묶어 QuizPick ▶와 떠 있는 ▶가 같이 쓴다. `.float-corner` 안에 `<ResumeFloat>` 한 줄.
  - `quiz/ResumeFloat.tsx · .css`: 떠 있는 ▶ = ▶ + 유형 아이콘 + 범위 + n/N. 이 과목에서 `run_at`이 가장 늦은 유형 하나. 누르면 묻지 않고 그 유형 · 범위 · 자리로 바로(풀이 방식은 지난번 그대로). 🎧와 같은 모서리에 위아래로(▶가 위, `order: -1`), 높이 · 바탕 · 그림자는 🎧와 같다. 모서리가 숨는 때(풀이 · 만들기 · 📒 · ☰ · 문제 고르기 판 · ⚙)엔 같이 숨는다. 이어 갈 것이 없으면 없다.
  - `QuizPick`은 고치지 않았다 — 맨 위 ▶ 이어 풀기가 계정 값을 받아 그린다.
- **옛 브라우저 저장값 → 옮긴다.** `wingwing.quizResume.<과목>.<유형>` · `wingwing.quizPick.<과목>.<유형>`은 계정 값을 처음 받은 뒤 한 번 읽는다. 계정에 그 유형 줄이 **없으면 올리고**, 있으면 계정 값이 이겨서 **버린다**. 어느 쪽이든 브라우저 키는 지운다(올리기에 실패하면 남겨 두고 다음에 다시). mock은 같은 흐름으로 IndexedDB로 옮긴다.
- 📒 범위 판의 고른 범위는 브라우저 그대로(Lead 결정 Q1). Rail은 손대지 않았다.

## 완료 기준 — 통과/미통과, 확인 방법
- 화면(mock, 내 개발 서버 5371 · Chrome, PC 1280×800 · 폰 Pixel 7) — **통과**. 스크린샷: `C:\Users\azlsh\AppData\Roaming\orca\agent-session-attachments\d7-resume\`
  - `pc-1-float.png` · `phone-1-float.png`: OX 2문제 풀고 나가면 모서리에 ▶(OX 아이콘 · 과목 전체 · 2/6), 🎧 바로 위. 겹치지 않음(PC ▶ 680–728 / 🎧 736–784, 폰 ▶ 671–719 / 🎧 727–775, 폰 아래 막대는 787부터).
  - 풀이 중 · 문제 고르기 판을 열면 ▶ 안 보임. 새로 고쳐도 ▶ 그대로(통로에 저장됨).
  - `pc-2-resumed.png` · `phone-2-resumed.png`: ▶를 누르면 바로 2/6 풀이.
  - `pc-3-done.png` · `phone-3-done.png`: 끝까지 풀고 [개념으로] → ▶ 없음.
  - 옛 키(3지 2/5)를 넣고 새로 고치면 ▶가 그 값으로 뜨고 옛 키 둘은 지워짐.
- 서버 테스트 — **통과**. `server/tests/resume.test.ts`(남의 행은 못 읽고 못 덮어씀, 읽을 수 없는 과목은 404, 모양 틀리면 400, 보낸 칸만 바뀜, 표 없으면 빈 목록), `migrations.postgres.ts`(유형마다 한 줄 · 유형 · 객체 검사, **authenticated는 permission denied, 권한을 잘못 열어도 정책이 본인 행만**, 과목 지우면 같이 지움), `api.test.ts`(두 경로 비로그인 401 · 아주대 아니면 403 · 열람자 통과), `security-rules.test.ts`(PUT …/resume/에 limits.save).
  - `cd server && npm test` jest 253 + SQL 13 통과, `npx tsc --noEmit` 통과.
- `npm test` 36파일 171개 통과(새 `src/data/http/resumeApi.test.ts`: http 요청 모양 · mock 규칙), `npm run lint` 통과, `npm run build` 통과, `npm run security:check` 통과(audit 0, 지킴이 28).
- e2e(`e2e/study.spec.ts`, 내 서버로 돌림): 19 통과 · 2 건너뜀 · PC 1개 한 번 실패 — "OX 안 푼 문제…"에서 ✨ 새 기능 "사용법 안내"가 도전! 팝업과 겹쳐 떠 건너뛰기를 못 누름. 같은 두 테스트를 3번씩 다시 돌리면 12/12 통과(타이밍 탓, 이번 변경과 무관해 보임 — 아래 제안).
- 직접 확인: 과목에서 OX → 몇 문제 풀고 × → 개념 칸 오른쪽 아래 🎧 위의 ▶를 누르면 그 자리부터. 폰에서 풀고 PC 과목을 열면(또는 PC 창으로 돌아오면) 같은 ▶.

## migration 적용 순서 (병합 때 Lead)
1. **DB 먼저**: worktree에서 ww-migrate로 `20261127010000_quiz_resume.sql` db push → `migration list`로 확인. 표만 새로 만들고 다른 표는 건드리지 않아 지금 사이트에 영향 없음.
2. **그다음 서버(Render) · 화면(Vercel) 배포** (main push).
   - 서버가 DB보다 먼저 올라가도 깨지지 않는다: 읽기는 빈 목록, 저장은 실패 → 화면이 값을 들고 있다가 다음에 다시, 옛 브라우저 값은 지우지 않고 남겨 둠.
   - 화면이 서버보다 먼저 올라가면 그 몇 분 동안 ▶ 저장이 404로 안 된다(그동안 푼 자리는 새로 고치면 사라짐, 옛 브라우저 값은 남아 있다가 서버가 올라오면 옮겨짐). 가능하면 Render 배포가 끝난 뒤 Vercel.

## 남은 일
- 창을 닫는 순간 1초 안에 넘긴 마지막 문제는 저장을 못 할 수 있다(가림 · pagehide에서 바로 보내지만 요청에 keepalive가 없음 — 공용 `services/api.ts`라 건드리지 않음).
- 순서 안의 문제 ID가 그 과목 문제인지는 서버가 확인하지 않는다(내 기록일 뿐이고, 화면이 없는 문제를 빼고 센다). 필요하면 나중에.
- mock `reset()`은 이어서 키를 지우지 않는다(보드 캡처에서 필요하면).
- 아이폰 실기기 · 실제 api(로그인) 모드는 확인 못 함 — DB 적용 뒤 배포본에서 폰 → PC로 한 번.

## 제안:
- `docs/SECURITY.md` 2절 표에 `limits.save`(1분 60번, 화면이 알아서 하는 작은 저장 — ▶ 이어서)를 추가, "민감한 경로" 문단에 "자동 저장 경로는 limits.save"를 한 줄.
- `docs/ARCHITECTURE.md` 5절 표에 `▶ 이어서(유형마다 고른 값 · 풀던 자리, 11-27) | quiz_resume` 한 줄, 1절 migration 개수 · 마지막 이름 갱신.
- `DECISIONS.md` 2026-11-27: "이어서 저장 = 사람 · 과목 · 유형마다 한 줄(quiz_resume), 마지막 저장이 이김, 들어올 때 · 창으로 돌아올 때 다시 받음, 📒 범위는 브라우저. 옛 브라우저 값은 계정에 없을 때 한 번 올리고 지움. 저장 제한 limits.save 1분 60번(limits.request는 10분 5번이라 맞지 않음)".
- e2e `ignoreTours`가 ✨ 새 기능(`wingwing:news-seen`)도 본 것으로 두면 위 타이밍 실패가 없어진다(`e2e/`는 이번 범위 밖이라 안 고침).
- 장면 판(설계 지도 F10)은 다음 마일스톤 갱신 때 위 스크린샷으로.
