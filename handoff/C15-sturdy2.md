# C15 누르기 더 단단하게 + 📒 풀이 방식 + 정리 (PC · 폰)

## 한 일
1. **테마 놀이 누르기** — `src/ui/ThemeLive.tsx` · 새 `src/ui/ThemeLiveTap.ts`(+ 테스트)
   - 예전: 손을 뗀 뒤 `getSelection().toString()`이 있거나 `.pen-bar`가 떠 있으면 놀이를 하지 않았다 → 남은 글자 고르기 하나가 놀이를 통째로 막았다(사용자: "테마 놀이 반응도 없었다").
   - 지금: pointerdown · pointerup 사이 움직임(6px 이하, 예전 기준 그대로)으로만 누르기를 판정. 누를 때의 고르기 · 펜툴을 기억해 두고, **이 누르기가 새로 만든 것**(두 번 눌러 단어 고르기 · 펜 자국을 눌러 뜬 펜툴)만 비켜 간다(`pressOpenedPen`). 글자 위 · 버튼 위(BLOCK · 손가락 커서) · 끌기 · 새총 · 폰 0.18초 규칙은 그대로.
   - 놀이가 받은 누르기마다 `window`에 `ww-theme-tap` 이벤트를 보낸다(e2e가 "반응했나"를 본다 — 그림은 매 프레임 움직여 픽셀로 못 잰다).
2. **컨닝 읽기 전용을 끝 시각으로도 묶기** — `features/subject/index.tsx`
   - QuizPanel이 보낸 peek(`peekSent`)과 별도로 until 시각에 맞춘 타이머가 `peekOver`를 적는다. `peek = peekSent && peekSent.until !== peekOver`. 풀이 판 타이머가 peek을 못 지워도 시각이 지나면 읽기 전용 · 빛 펜 · `data-no-theme-play` · 컨닝 비춤 · 남은 시간 막대가 풀린다. 풀이를 나가면(`solving` false) 예전처럼 즉시 풀린다.
3. **📒 풀이 방식** — `quiz/Workbook.tsx` · `Workbook.css` · `quiz/pickMemory.ts` · `index.tsx`
   - ▶ 다 풀기 왼쪽에 `[클로즈북 | 오픈북]` OnOff(⚔️ 도전! 팝업과 같은 부품 · 이름). 처음 값 = 다가오는 시험 설정, 고르면 과목마다 이 기기에(`wingwing.notesOpenBook.<과목>`, '1'/'0'). 다 풀기 · 문제 하나 모두 같은 값. 폰은 스위치 + 다 풀기가 한 줄(다 풀기가 남은 폭).
4. **정리**
   - `features/subject/index.tsx`의 `export { HomeSettings }`와 `notes/PetMenu.tsx`의 `HomeSettings` 함수(쓰는 곳 없음) · 그것만 쓰던 import를 지웠다.
   - `.claude/skills/ww-board/SKILL.md`: 예시 장면 id `read,quiz` → `f0-read,f9-list`, PNG → webp(`<id>-pc.webp` · `-phone.webp`), 캡처 기록(가로 넘침 · 오류)도 보라고.
5. **e2e** (`e2e/study.spec.ts`)
   - 새로: "테마 놀이 누르기 › 글자 고르기가 남아 있어도 빈 곳을 짧게 누르면 놀이가 반응한다"(PC · 폰), "컨닝 끝 시각이 지나면 풀이 판이 컨닝을 못 지워도 읽기 전용이 풀린다"(풀이 판의 10초 타이머 하나를 삼켜 peek이 남은 상태를 만듦 → 10초 뒤 `.read-only` · `data-no-theme-play` 없음, 채점 뒤 `.unit-rail` · `.note-layer` 있음), "📒 [클로즈북 | 오픈북] …"(처음 클로즈북 = 컨닝 버튼 있음 → 오픈북 → 다 풀기 · 하나만 모두 컨닝 없음 · 개념 보임 → 새로고침 뒤 기억).
   - 예전 코드로 되돌려 돌려 봄: 테마 놀이 테스트는 PC · 폰 모두 실패(놀이 1번만), 컨닝 시각 테스트도 PC · 폰 실패(read-only가 남음). 새 코드는 통과.
   - **이미 깨져 있던 e2e 고침**(main d5eef15에서 16개 실패): 왼쪽 줄 이름이 `OX 문제…` → `OX`(진도 있으면 `OX (…풀어 봄)`), 폰은 ⚔️ 다이얼(`도전`)을 펼쳐야 보임(d48ffe0) → `railItem` 도우미. 문제집 이름 `공식` → `WingWing I`(G90 d5eef15). 새 기능 소식(11/28 여섯 개)이 폰에서 "도전!" 팝업 위에 떠 닫지 못하던 것 → `openSubject`에서 먼저 떠서 닫히게.

## 완료 기준 — 통과/미통과, 확인 방법
- `npm test` 통과 (40파일 194개), `npm run lint` 통과, `npm run build` 통과.
- e2e 전체 (Playwright 내장 chromium-1243, 빈 포트 5271 mock 서버 — 임시 설정 파일로 돌리고 지움): **40 통과 · 2 건너뜀**(폰에서 뜻 없는 2개, 예전부터).
- 스크린샷(PC 1280 · 폰 Pixel 7, mock): `C:\Users\azlsh\AppData\Local\Temp\claude\566f1dc4dccb0024\8d44af43-d406-46de-83fb-e1fbd8ee4b6d\scratchpad\shots\` — `notes-book-switch-pc.png` · `notes-book-switch-phone.png`(📒 목록, 오픈북 고른 스위치), `notes-book-open-solve-pc.png` · `-phone.png`(그 값으로 다 풀기 = 개념 보이는 반반). e2e도 `test-results/…/notes-book-switch.png`로 남긴다.
- ww-check: 바뀐 줄에 규칙 어김 없음(새 문구는 기존 OnOff의 클로즈북 · 오픈북뿐, 테두리 · 생 색값 없음, 모두 `<button>`).
- 보안 영향 없음 — 화면 누르기 판정 · 화면 상태만. API · 업로드 · 패키지 · DB 변경 없음. 브라우저 저장소에 📒 풀이 방식 한 칸(`wingwing.notesOpenBook.<과목>`, '1'/'0'만 읽음)을 더 둔다.

## 남은 일
- 실제 기기(아이폰 · 안드로이드)에서 남은 고르기 + 빈 곳 누르기 놀이 — mock · 흉내 낸 터치로만 확인.
- `ww-theme-tap` 이벤트는 지금 e2e만 듣는다.
- 펜툴이 이미 떠 있는 채로 펜 자국을 누르면(도구줄이 "새로" 뜬 게 아니라서) 놀이도 함께 반응할 수 있다 — 드문 경우라 두었다.

## 제안:
1. DECISIONS 한 줄 후보: `2026-11-28 · 테마 놀이 누르기는 pointer 짧게 누름(6px) 한 길로, 남은 글자 고르기 · 펜툴은 보지 않고 그 누르기가 새로 연 것만 비켜 간다 (C15, C11 포스트잇과 같은 길) — 사용자 "테마 놀이 반응도 없었다"`
2. DECISIONS 한 줄 후보: `2026-11-28 · 컨닝 읽기 전용은 peek이 있고 끝 시각(until) 전일 때만 — 풀이 판 타이머가 놓쳐도 시간으로 풀린다 (C15, C11 제안)`
3. DECISIONS 한 줄 후보: `2026-11-28 · 📒 목록 ▶ 다 풀기 옆 [클로즈북 | 오픈북], 처음 = 다가오는 시험 설정, 고른 값은 과목마다 이 기기에, 다 풀기 · 하나만 같은 값 (C15, C9 제안 7)`
4. `playwright.config.ts`가 5173 고정 + `reuseExistingServer`라 여러 worktree가 함께 돌면 남의 서버에 붙는다. `PW_PORT` 같은 환경 변수로 포트를 바꿀 수 있게 하자(설정 파일이라 Lead).
5. CI e2e가 main에서 16개 깨져 있었다(위 "이미 깨져 있던 e2e") — 병합하면 다시 초록이어야 한다. 화면 이름(줄 버튼 · 문제집)을 바꾸는 커밋은 e2e도 같이 돌리자.
