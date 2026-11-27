# C11 포스트잇이 어떤 화면 상태에서도 반드시 반응하게 (구조로 막기, PC · 폰)

## 한 일
원인 하나를 고치지 않고, 실패할 길을 구조로 없앴다.

1. **누르기 판정 한 길** — 새 `src/features/subject/notes/noteTap.ts`
   - `isTap`: 짧게 누름 = 움직임 5px 미만 · 600ms 안. pointerdown · pointerup만 본다. **글자 고르기 상태(selection)는 보지 않는다.**
   - 아이콘(`NoteBoard` 핀)은 `tapHandlers(…, 'up')`: 떼는 순간 바로 펴고 접는다(click을 기다리지 않음). 키보드(Enter · Space)는 click(detail 0)으로.
   - 종이(`Postits` Paper)는 `tapHandlers(…, 'click')`: 판정은 pointer, 고치기 칸은 뒤따르는 click에서 연다(폰이 늦게 보내는 mousedown이 막 연 칸을 닫지 않게). 예전의 `getSelection().toString()` 확인은 없앴다.
   - 끌기 · 길게 누르기는 지금처럼 펜툴 · 글자 고르기.
2. **이벤트는 document에 한 번** — `NoteAnchors`
   - 밑줄 누르기는 `watchTaps`(document, capture)로. 누를 때마다 지금의 `.read`(root.current)를 보고, 문구 범위를 **새로 찾아**(`anchorRange`) 맞힌다 — 칠해 둔 범위가 낡아도 상관없다.
   - 마우스 올리기(손 모양 · 진하게)도 document pointermove(passive, 한 프레임에 한 번). 칠해 둔 범위가 끊겼으면 다시 찾는다.
   - 포스트잇 층 · 본문 안 단추 · 링크 · 입력칸 · 빈칸에서 시작한 누르기는 밑줄로 치지 않는다.
3. **자리는 늘 다시 잰다** — `NoteBoard`
   - 본문 칸 크기(ResizeObserver), 본문 안 class 변화(문제 항목 강조 `quiz-peek-item` · 듣는 줄 · 펫쌤 접기 — MutationObserver attributes), 글꼴 로드, 스크롤이 멈춘 뒤, 본문을 누를 때, 그리고 **1.5초마다 한 번(안전망)**. 바뀐 게 없으면 다시 그리지 않는다. 본문이 감춰져 있으면(클로즈북 가림) 재지 않는다.
   - 아이콘 x를 본문 칸 안으로(`clampPin`) — 문구가 칸 끝에 붙어도 잘리지 않게. `.note-pin`은 `user-select: none` · `touch-callout: none` · `touch-action: manipulation`(고르기 바탕에 휩쓸리지 않고 폰에서 바로 반응).
   - "글자를 고르는 동안 펼친 종이가 비켜 준다"를 **고르는 동안만**으로 묶었다: 누르고 있거나 고르기가 바뀐 1.5초 안. 남은 고르기가 종이를 계속 흐리게(눌리지 않게) 하던 길을 막았다.
4. **막는 층 점검**
   - `peek-cover` · `peek-suggest`: 가린 동안(veiled)만 그려진다 → 컨닝이 아닐 때 개념이 보이면 없음.
   - `quiz-peek-item`: 바탕 · 테두리만, 누르기를 막지 않는다(대신 안쪽 여백이 글을 밀어서 위 3의 class 감시로 다시 잰다).
   - `[data-peek-veil]`: `pointer-events: none`이 표시만 남으면 막을 수 있었다 → CSS를 `.read.read-only [data-peek-veil]`로 묶어 **컨닝 중에만** 효과가 있게.
   - `float-corner` · `listen-jump` · `peek-clock` · `.light-pen` · 앞 풍경(`.theme-live`): 모두 `pointer-events: none`(단추만 auto) 또는 컨닝 중에만 있다.
   - C10 규칙(컨닝 10초 동안만 `readOnly` → 아이콘 · 종이 숨김, 점선만)은 그대로.
5. **회귀 테스트**
   - vitest `noteTap.test.ts`: 짧게 누름 판정, 밑줄 맞히기(두 줄 문구 · 점선 자리 · 옆), 아이콘 칸 안 맞추기.
   - e2e `study.spec.ts` "📝 포스트잇 누르기"(PC · 폰 모두, 진짜 마우스 · 손가락 누르기):
     - 풀이 반반(오픈북) / (클로즈북 채점 뒤): 문제 항목(칠해진 줄) 안 문구에 포스트잇 → 아이콘이 보이고 맨 앞(그 자리 elementFromPoint = 아이콘)이며 첫 글자 바로 왼쪽 → 아이콘 · 밑줄로 펴고 접기
     - 글자를 일부 고른 채(누를 때마다 다시 고르게 해 **고르기가 풀리지 않는** 상태)로 밑줄 · 아이콘 누르기 → 펴고 접힘, 종이가 계속 비켜 있지 않음
     - 반반 → 읽기(개념 칸이 넓어짐) → 다시 반반: 아이콘이 문구 옆을 따라가고 누르기가 된다
     - 📒 오답노트를 열었다 닫은 뒤: 아이콘 · 밑줄이 반응
   - 예전 코드에 이 e2e를 돌리면 "고르기가 남은 채 누르기"가 PC · 폰 모두 실패한다(나머지는 mock에서 예전에도 통과 — Lead가 본 것과 같음). 새 코드는 10개 모두 통과.

고친 파일: `notes/noteTap.ts`(새) · `notes/noteTap.test.ts`(새) · `notes/NoteAnchors.tsx` · `notes/NoteBoard.tsx` · `notes/Postits.tsx` · `subject.css`(포스트잇 아이콘 한 줄, 컨닝 흐림 한 줄) · `e2e/study.spec.ts`. 포스트잇 모양 · 자리 · 결정은 바꾸지 않았다.

## 완료 기준 — 통과/미통과, 확인 방법
- e2e "📝 포스트잇 누르기" PC · 폰 **10개 통과** (`npx playwright test -g "포스트잇 누르기"`)
- 전체 e2e: 32개 중 29 통과 · 2 건너뜀 · **1 실패 = C10의 [폰] 컨닝 빛 펜 스크롤 줄(170행, 스크롤이 7~17px 움직임)**. 예전 코드(main 43128c1)로 돌려도 같은 자리에서 3/3 실패 → 이 변경과 무관. 이 PC에 Playwright 브라우저가 없어 깔린 Chrome(`channel: 'chrome'`)으로 돌렸고, 그 Chrome의 손가락 스크롤 관성 차이로 보인다(임시 설정 파일은 지웠다).
- `npm test` 통과 (36파일 179개), `npm run lint` 통과, `npm run build` 통과
- ww-check: 바뀐 줄에 규칙 어김 없음. 종이 `nc-body`의 div 누르기는 예전부터 있던 것(tabIndex + Enter)이라 그대로 두었다.
- 스크린샷(PC · 폰, 오픈북 · 클로즈북 채점 뒤 — 아이콘 보임 · 눌러 펴진 종이): e2e가 `test-results/…/반반-아이콘.png` · `반반-펴진-종이.png`로 남긴다.
- 보안 영향 없음 (화면 누르기 · 자리 계산만. API · 업로드 · 패키지 · DB 변경 없음)
- 실제 계정 확인은 배포 뒤 Lead.

## 남은 일
- 배포 뒤 실제 계정(생명과학, 풀이 반반)에서 아이콘 · 밑줄 확인 — Lead
- Playwright 브라우저(`npx playwright install chromium`)를 깔고 기본 설정으로 전체 e2e 한 번 더 — C10 폰 스크롤 줄이 그 브라우저에서는 통과하는지

## 제안:
- **테마 놀이도 글자 고르기 상태에 기댄다**: `src/ui/ThemeLive.tsx` 147행 `!!window.getSelection()?.toString()`이면 누르기를 놀이로 치지 않는다. 사용자가 본 "테마 놀이 반응도 없었다"와 같은 길(남은 고르기 하나가 포스트잇과 놀이를 함께 막음). 놀이도 pointer 짧게 누름(`notes/noteTap`의 `isTap`과 같은 기준)으로만 판정하자 — src/ui라 내 소유가 아니어서 고치지 않았다.
- **컨닝 읽기 전용이 남지 않게 시간으로도 묶기**: `index.tsx` `readOnly = solving && !!peek`는 QuizPanel의 타이머가 peek을 지워야 풀린다. 아이콘 숨김 · 밑줄 무반응 · 테마 놀이 꺼짐(`data-no-theme-play`)이 모두 readOnly 하나에 걸려 있어, peek이 어떤 길로든 남으면 사용자가 본 세 증상이 한꺼번에 난다. `readOnly = solving && !!peek && peek.until > now`(남은 시간이 지나면 저절로 풀림)처럼 시각으로도 묶자 — src/features/subject/index.tsx · quiz는 브리프 범위 밖이라 제안만.
- **DECISIONS.md 한 줄**: "포스트잇 아이콘 · 점선 밑줄 · 종이는 pointer 짧게 누름(5px · 600ms) 한 길로 판정, 글자 고르기 상태는 보지 않는다. 자리는 1.5초 안전망까지 늘 다시 잰다 (C11) — 화면 상태가 꼬여도 포스트잇이 먹통이 되지 않게."
