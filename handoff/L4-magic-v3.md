# L4 🪄 마술봉 v3 — 인수인계 (2026-11-16)

> 다음 세션(Lead)이 이 파일 하나로 이어받게 쓴다. 사용자에게는 **한국어·쉬운 말**(코드 이름·약어 금지), 결정은 **선택지 질문 도구로**, **단계마다 확인**, 사용자 손은 꼭 필요한 것(AI에 zip 보내기·결과 받아 오기)만.
> 먼저 읽을 것: 이 파일 → `docs/MAGIC_V3.md`(이날 고친 판) → `DECISIONS.md` 2026-11-16 마지막 다섯 줄 → `src/features/subject/make/`의 새 파일들.

## 1. 이 세션에서 바뀐 것 (사용자와 다시 정함)

- **설계 수정**(`docs/MAGIC_V3.md` 새 판): 목차 zip 없음. **모든 파일을 넣을 때마다 가공**(글·그림 나누기, 쪽마다 찍힌 쪽·장을 보이는 그대로) → **장마다 만들기**(개념 박스·세 쌤 보충 설명·문제). 보충 설명은 자료로만 한 번 쓰고 다시 쓰지 않는다. **전사본은 따로 "MM/DD 수업" 블록**(쌤마다 말투, 교수님 말씀만, ⭐ = 시험·중요라고 직접 말한 것). 새 파일 = 가공 → 만들기 2번, 새 전사본만 = 1번.
- **사용자 신뢰 문제**: "사이트 코드도, 사이트가 한 일도, 사이트가 정하는 범위도 못 믿겠다" → **결과로 먼저 확인**하는 방식으로 진행. 사이트 화면에 붙일 때도 **zip 받기 전 '이번에 보내는 것', 결과 넣은 뒤 '받은 것 미리보기 → [반영]'**을 보여야 한다(DECISIONS).
- 화면 배치 승인(DECISIONS): 처음엔 큰 원본 칸 5개, 그 뒤엔 칩 한 줄 · 할 일 카드 하나(1 zip 받기 · 2 AI 열기+한 줄 복사 · 3 큰 결과 zip 넣기) · 없으면 "다 됐어요" · 아래 점. 접는 칸 없음. 결과는 [반영] 버튼으로 한 번 더. → `MagicView.tsx`(화면 부품만, 아직 연결 안 됨).
- BACKLOG: 녹화 강의 → 실습 장. (BACKLOG.md에 "각자 AI 계정을 MCP로 연결" 줄은 내가 쓰지 않았다 — 사용자나 다른 세션. 커밋하지 않고 둠)

## 2. 새 코드 (모두 순수 함수 + 테스트, 화면 연결 전)

| 파일 | 하는 일 |
|---|---|
| `todo.ts` | 할 일 정하기: 가공(넣은 순서, 100쪽까지, 작은 파일은 안 쪼갬, 저장 조각 = zip 하나) → 만들기(개념 없는 장 + 새 전사본). 테스트 `todo.test.ts` |
| `readzip.ts` + `tools/workflow/지시서/가공.md`(판 2) | 가공 zip 글 파일(README·작업.json·지금장.md) + 그릴 쪽 목록 |
| `readresult.ts` | 가공 결과 검사(쪽마다, 틀린 쪽만 빼고 받음) · `mergeRead`(그림 이름 겹치지 않게 `c<장>-p<쪽>a`, 쪽 글 안 표시도) · `groupChapters`(교재만 쪽의 장 번호, 슬라이드·노트는 파일 하나 = 장 하나, 개요는 장 아님) · `pageOffset`(찍힌 쪽 숫자 최빈값). 테스트 `readresult.test.ts`(생명과학 "X"·빈칸 → 7장 138–155, 8장 156–175, 차이 8) |
| `makezip.ts` + 지시서 `개념.md`·`설명.md`·`수업.md`(판 1)·`문제.md`(v3) | 만들기 zip 글 파일(그림 파일은 안 보내고 그림 내용 글로) |
| `makeresult.ts` | 만들기 결과 검사: 장은 지금 검사기(`src/core/workflow` readResult) 그대로(개념.md=뼈대, 설명_<쌤>=펫쌤), 수업 블록은 머리줄 `▸ <장> <키> 수업( ⭐)`·키 존재·세 쌤 머리줄 일치 |
| `workbench.ts` | `processed.readPages`·`pageInfo`, 그림 `content`, `sent` 칸 추가 |
| `MagicView.tsx/.css` | 승인된 화면 부품(가짜 데이터로만 확인) |

- 옛 v2 코드(`MakePage.tsx`·`process.ts`·`generate.ts`·`take.ts`·`apply.ts`·`Sources.tsx`·`AiGuide.tsx`)는 아직 그대로 — 화면 연결 때 정리. `process.ts`의 `assignShorts`·`isPdf`·`NOT_CHAPTER`, `pdfpages.ts`, `apply.ts`의 `uploadCrop` 등은 새 코드가 쓴다.

## 3. 실제 1회차 (오픈소스SW입문, ChatGPT Work · GPT-6.1 Sol High)

| 맡김 | 결과 | 고친 것 |
|---|---|---|
| 가공 1 (개요 7·linux 26·bash 62쪽, 6.9MB) | 95쪽·그림 24 모두 통과. 손글씨 덧글까지 옮김 | ① bash 안 절 번호("1. Bash 개요")를 장으로 적어 7장으로 쪼개짐 → 슬라이드는 파일=장 ② "sleeep"을 "sleep"으로 고쳐 옮김 → 가공 판 2 "오타도 그대로" |
| 가공 2 (git 24쪽) | 24쪽·그림 21 통과. **사용자가 한 줄 없이 zip만 보내자 ChatGPT가 되물음** → 한 줄을 보내니 진행 | (화면에 한 줄 복사를 눈에 띄게) |
| 만들기 3 (1·2·3장 + 수업 5개) | **오류 0**. 1장 22단원·27개념·82문제, 2장 49·54·170, 3장 13·24·69. 세 쌤 빠짐 0. 수업 블록 개념 13~19개/수업, ⭐ 2~6. 경고 '출처에 없는 쪽' 11쪽은 모두 표지·Lecture 구분 쪽 | 관찰: 1장 a08에 같은 취지 ⭐ 블록 3번("ls -al 손에 익혀라") — ⭐가 넉넉함. 사용자 판단은 "좋아, 사이트에 붙이자" |

- 장 결과: 1장 linux(노트2 1–26), 2장 bash(노트3 1–62), 3장 git(노트4 1–24). **완료 기준 '사람 손 없이 2번 연속'의 1번째**(고친 것은 코드·지시서뿐).
- 남은 자료: worktree의 **`.v3-run1/`**(git 제외, `.git/info/exclude`): 보낸 zip 3개·받은 결과 zip 3개·`processed.json`(가공 합친 상태)·검사 결과 json·판 html·확인 스크립트(`확인스크립트/zz*.ts` — `src/features/subject/make/`에 `*.tmp.test.ts`로 복사해 `RES=<폴더> npx vitest run`으로 돌리고 지운다. node에서 tsx가 안 돼서 vitest를 실행기로 씀).
- 확인용 실행 페이지(커밋 안 함): `magic-run.html` + `MagicRun.tsx` — 헤드리스 Chrome(9335)에 실제 파일을 넣어 사이트와 같은 코드로 가공 zip을 만든다(`.v3-run1/확인스크립트/run.mjs`). `magic-preview.html` + `MagicPreview.tsx` — 화면 4경우 캡처용(`cap.mjs`).

## 4. 다음 할 일 — "사이트에 붙이기" (사용자 승인한 계획, 단계마다 확인)

1. **반영**: 가공 결과 저장(쪽 글·pageInfo는 작업대, AI가 자른 그림 png → assets 올리기, `uploadCrop` 대신 받은 파일 그대로 + 자리 저장) · 만들기 결과는 지금 `buildPlan`/`applyChapter` 경로(파일 이름만 매핑) · **수업 블록은 장과 따로 수업마다 반영 작업**(supplement, `note: { style: 'emphasis'?/새 'lecture', lectureDate, voice, ⭐ }` — `SupplementNote`에 ⭐ 칸 필요, DB는 jsonb라 마이그레이션 없음 예상. 장을 다시 반영해도 수업 블록이 안 사라지게 설계할 것). 지금 검사기는 목소리 있는 emphasis를 오류로 본다(`check.ts`) — 수업 블록은 readResult를 거치지 않으니 반영 계획만 새로.
2. **공부 화면**(`src/features/subject/notes/Reading.tsx` `Supplement`·`ItemsBox`): 고른 쌤 설명 다음에 "10/30 수업" 블록(⭐). 글자 상태 대신 표시(메모리 marks-not-labels).
3. **마술봉 화면**: `MagicView`에 todo → zip 받기(가공: readzip + `pdfpages.renderPage`, 만들기: makezip) → 결과 넣기 → 검사 → 미리보기 → [반영]. '이번에 보내는 것'도. 옛 ②③④ 정리. 장면 캡처(PC·폰)로 사용자 확인.
4. **2번째 회차**: 사이트에서 오픈소스SW입문 처음부터(배포 필요 → push 허락). 통과 + 사용자가 읽어 보고 OK → `FRIENDS_MAKE = true`.

## 5. 주의

- push 안 함(이 세션). 배포 순서는 원래대로: fetch → origin/main merge → 테스트(npm test·build·lint·서버 jest 임시 설정) → `git push origin <브랜치>:main`, 매번 사용자 허락.
- 생명과학(25ebc6d7)은 건드리지 않음. 서버의 오픈소스SW입문은 정리돼 없음(사이트 2회차에서 새로 만든다).
- 이 worktree엔 `server/.env`가 없다(점검은 공용 폴더 경로로).
