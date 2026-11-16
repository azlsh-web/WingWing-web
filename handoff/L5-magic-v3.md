# L5 🪄 마술봉 v3 사이트에 붙이기 — 인수인계 (2026-11-16)

> 다음 세션(Lead)이 이 파일 하나로 이어받게 쓴다. 같은 worktree(브랜치 `azlsh-web/L4-magic-v3`). 사용자에게는 한국어·쉬운 말, 결정은 선택지 질문 도구, 화면은 실제 캡처(PC·폰) 판으로.
> 먼저 읽을 것: `handoff/L4-magic-v3.md`(설계·1회차) → 이 파일 → `DECISIONS.md` 2026-11-16 마지막 줄.

## 한 일 (사용자 승인한 4단계 중 1~3, 단계마다 사용자 확인)

| 단계 | 결과 | 커밋 |
|---|---|---|
| 1 반영 | `apply3.ts`: 가공 결과(쪽 글·장 다시 계산, **AI가 자른 그림 파일을 그대로** 올림) · 장 결과(지금 `applyChapter`) · **수업 블록은 수업 날짜·장마다 반영 하나**(`lec:<장>:<날짜>:`), 글은 작업대 `lectureNotes`에 보관 → 장을 다시 반영하면 다시 붙음(DB가 anchor cascade로 지우기 때문). `SupplementNote`에 `style: 'lecture'`·`star` 추가(마이그레이션 없음). `Applied.keys` = 항목 키 → 블록 id | 957fd1d |
| 2 공부 화면 | 기본 설명 아래 "M/D 수업 ⭐" 블록, 고른 쌤 것만, 날짜 순(`content.ts` slot = 항목+날짜). 얼굴은 다시 안 그림, 폰은 한 단 들여쓰기 | f640fa1 |
| 3 마술봉 화면 | `MakePage.tsx` 새로: 승인된 `MagicView` + 할 일(`todo.ts`) + **이번에 보내는 것**(`summary.ts sendList`) → zip 받기 → 결과 넣기 → **받은 것 미리보기**(`readPreview`·`makePreview`) → [반영]. 보낸 일은 `wb.sent.task`에 저장해 결과를 보낸 그대로와 견줌. 원본 넣기는 `intake.tsx`(옛 Sources를 훅으로). 옛 v2(generate·take·Sources·AiGuide·process의 차례/쪽 읽기·make.test·안 쓰는 CSS) 삭제 | 48acd9e, + MagicRun 빼기 |

## 완료 기준 — 확인 방법

- 1: 1회차 실제 결과 zip 3개를 연습용 데이터에 반영 → 그림 45, 단원 84, 개념 105, 문제 321, 수업 블록 249(⭐ 72), 1장 다시 반영 뒤에도 같음. `.v3-run1/확인스크립트/zzapply.ts`(make/에 `*.tmp.test.ts`로 복사, `RES=<.v3-run1> npx vitest run zzapply`) → `.v3-run1/apply-check.json`. **통과**
- 2: 실제 글로 캡처(PC·폰), 사용자 "이대로 확정". **통과**
- 3: 연습용 사이트(dev 서버 + 헤드리스 Chrome 9336)에서 처음부터: PDF 4개·전사본 5개 넣기 → 가공 1(95쪽·그림 24) → 가공 2(24쪽·그림 21) → 만들기 3(1~3장 + 수업 5) → "다 됐어요". 사이트 zip = 1회차 보낸 zip(파일 목록·지시문 같음, 차이 둘: zip2 지금장.md에 1·2장 — 사이트가 맞음, 전사본 끝 줄바꿈). 스크립트: 스크래치 `e2e/run.mjs` (연습 저장소는 `.v3-run1/freshdb.json`을 IndexedDB에 넣고 `?fresh=…#/make?subject=`로 새로 읽음). **통과**
- `npm test` 119 통과(옛 테스트 지움), `npm run lint`·`npm run build` 통과.
- **실제 서버에서는 아직 한 번도 안 돌림.**

## 남은 일 (4단계 — 새 세션)

1. 배포: fetch → origin/main merge → `npm test`·build·lint·서버 jest 임시 설정 → **사용자 허락 받고** `git push origin azlsh-web/L4-magic-v3:main` (Vercel 자동). `ww-ship` 스킬.
2. 사이트에서 오픈소스SW입문 2번째 회차를 처음부터(서버엔 이 과목이 없음 — 새로 만들기). 사용자 손: zip 3개 AI에 보내기·결과 넣기. 통과 + 사용자가 읽어 보고 OK → `FRIENDS_MAKE = true`.
3. 서버에서 처음 도는 것들을 지켜볼 것: 큰 zip 내려받기(95쪽 그림, 연습에선 수 초), 그림 45개 올리기, 수업 블록 반영(`apply_plan`에 nodes 없이 blocks만 — mock에선 됨), `note` jsonb에 `star`.

## 남은 일 (작은 것, BACKLOG 후보 — BACKLOG.md엔 남이 쓴 커밋 안 된 줄이 있어 손대지 않음)

- 새 수업만 들어와 ⭐가 생긴 **이미 만든 장**의 `수업/<장>/문제_추가.md`는 검사·반영 안 함(처음 만드는 장은 그 장 문제에 들어감).
- 관리 화면의 옛 🪄 패널(`magic/` SubjectMagic, `#/admin?magic=`)이 아직 있음.
- `summary.ts` 단위 테스트 없음(실제 흐름으로만 확인).
- 확인용 파일(커밋 안 함): `magic-run.html`·`MagicRun.tsx`(L4), `.v3-run1/`(git 제외).

## 제안:

- 4단계 전에 사용자에게 "실제 서버에서 처음 도는 부분"(위 3)을 짧게 알리고, 첫 가공 zip은 작은 파일 하나로 먼저 해 보면 실패 비용이 작다.
