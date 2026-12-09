# C-game-screen 브리프 — 🎮 게임 화면이 게임 글 · 그림을 쓰게 (Lead L-game-content가 씀, 2026-12-09)

세션 ID `C-game-screen`. 브랜치 `azlsh-web/game-content`에서 이어서 한다(이 브랜치는 main보다 커밋 4개 앞섬 — 마지막에 Lead 대신 사용자 허락을 받고 main에 ff 병합).
`AGENTS.md` 규칙을 따른다. 끝나면 이 파일 옆 `handoff/C-game-screen.md`에 보고.

## 목표 (4줄)
- **목표 · 입력:** 생명과학 NEW 7·8·9·12·13·14장의 게임 글(DB content_blocks kind `game`, 363개)과 그림 375장(`과목/생명과학 NEW/Work/맡김/16_2026-12-09_게임그림/잘린그림/<키>.webp`)을 🎮 탐험 맵 · 전투에 붙인다.
- **제약:** 전투는 **OX만**(3지 · 5지 없음). 몹 = 그 개념의 NEW OX + 게임 OX(개념마다 5개 이상), 소보스 = 그 단원 몹들의 OX, 장 보스 = 장 전체 OX. 게임 OX는 학습 문제 목록 · 통계에 넣지 않는다(기록도 남기지 않는다). 새 패키지 금지. 게임 글이 없는 장 · 과목은 지금처럼 돈다.
- **기대 결과:** 몹 · 소보스 · 보스 · 안내원이 이름 · 그림 · 대사(등장/격파/오답/힌트/적중)로 나오고, 게시판에 '왜', 단원 끝에 1쪽 정리, 장 시작에 큰 질문 · 큰 그림 · 흐름 · 사례, 장 끝에 다음 장 잇기, 이기면 전리품. 배경 = 장 배경 그림.
- **예시:** 7장 a01 몹 = "🧱 계단서열 석상" 그림 `game7-a01`, 문제 = 문제.md의 a01 OX + 게임 OX 4개를 섞어 낸다.

## 이미 있는 것 (다시 만들지 말 것)
- 읽기: `src/core/workflow/game.ts` — `gameTexts(snap)`(노드 · 개념 블록 → 게임 글), `readGameChapter` · `readGameUnit` · `readGameItem`(글 → 이름 · 대사 · 왜 · 정리 · OX 목록 등), `gameFigureKey(장, 'boss'|'guide'|'bg'|{unit: 첫 항목 키}|{item: 키})`. 테스트 `game.test.ts`. 형식 설명 `tools/workflow/지시서/게임.md`.
- 블록 자리: 장 머리 = 장 노드(맨 위)에 anchor 없이, 단원 = 단원 노드에 anchor 없이, 항목 = 그 개념 블록에 anchor(`anchorBlockId`).
- 게임 화면: `src/features/subject/focus/`(`useGameSource.ts`가 생명과학 NEW 스냅숏 · 그림 주소 `urls`를 준다 — 그림은 과목 assets의 **키 → 주소**), 전투 `focus/battle/`(`adapter.ts` `resolveMobBattle` · `resolveChapterBossBattle`, `MapleFocusMap.tsx`, `BossBattleView.tsx`).
- mock: `npm run dev`의 생명과학 NEW에도 게임 블록이 들어 있다(`src/data/mock/bioFixture.ts`). 그림은 mock에 없으니 이모지로 대신 보이면 된다.

## 할 일
1. **그림 올리기:** 375장을 생명과학 NEW 과목 assets(키 = 파일 이름에서 .webp 뺀 것)로 Storage에 올리는 명령을 `server/scripts/workflow.ts`에 더한다(예: `npm run workflow -- game-figures "생명과학 NEW" <잘린그림 폴더> [--yes]`). 기존 `ensureFigures`(같은 파일)처럼 과목 주인 권한으로, 이미 있는 키는 건너뛰기. 업로드 규칙은 `docs/SECURITY.md` 4번(`verifyUploaded` · `UPLOAD_RULES`에 webp 있는지 확인). 그림 다시 만들기: `node tools/workflow/게임그림자르기.mjs "<게임그림 폴더>"`.
2. **화면이 게임 글을 읽게:** `gameTexts` + `readGame*`로 장 · 단원 · 개념마다 게임 글을 찾아 맵 · 게시판 · 전투에 넘긴다. 없으면 지금 동작 그대로.
3. **전투 문제:** 몹 = 그 개념 NEW OX + 게임 OX, 소보스 = 단원 OX 전체에서, 장 보스 = 장 전체 OX에서 뽑는다. 게임 OX는 `{ statement, answer: 'O'|'X', explain }` 꼴로 BattleQuestion에 맞춘다. 학습 풀이 기록(attempts)에는 NEW OX만 저장.
4. **그림:** 캐릭터는 `urls.get(gameFigureKey(...))`, 없으면 이모지. 배경은 `game<장>-bg`.

## 완료 기준
- `npm test` 통과(새 로직에 테스트), `npm run build` 통과, 서버 명령을 바꿨으면 `npm run security:check`.
- `npm run dev`(mock)에서 생명과학 NEW 🎮 → 7장: 몹 이름 · 대사 · '왜' · 1쪽 정리가 보이고, 같은 몹을 두 번 싸우면 문제가 다르게 나온다.
- 화면 규칙: `AGENTS.md` 코드 규칙(상태 글자 금지 · 버튼 테두리 없음 · tokens.css 변수 · 스켈레톤).
- 실제 사이트(그림 올린 뒤)에서 그림이 나오는지 사용자에게 확인 요청.

## 하지 말 것
- 게임 글 · 그림 내용을 고치지 않는다(바꿀 게 보이면 보고에 `제안:`).
- 3지 · 5지를 전투에 넣지 않는다.
