# L3 🪄 마술봉 v2 — 인수인계 (2026-11-16)

> ## ⚠ 2026-11-16 오후 갱신 — 다음 세션은 **v3 구현**이다. 아래 4절(생명과학 리허설) 순서는 폐기.
> - 설계: **`docs/MAGIC_V3.md`** (사용자 승인). 먼저 끝까지 읽는다. 만드는 것은 개념 박스·개념별 보충 설명(개념마다 한 흐름, 수업이 다루면 그 개념만 처음부터 다시)·유형별 문제. 목차 zip → 가공 zip → 만들기 zip, 모든 zip에 `작업.json`, AI는 옮기기만·계산은 사이트.
> - 왜 바뀌었나(리허설 3회차): ChatGPT가 차례의 1장 시작 쪽을 로마 숫자 "X"로 옮겨 결과 전체가 거부됨 → 땜질 규칙을 넣었다가 사용자가 거부("덕지덕지 규칙 말고 애초에 안전하게"). 화면 개편도 배포했다가 **되돌림**(main `aead4d2`). 되돌린 커밋 `11a7143`(X 규칙)·`c63738f`(화면)은 참고만 — 그대로 살리지 않는다.
> - 화면 요구(사용자): 접기(▸) 없음 · 넣기는 큰 버튼 · zip 받기는 할 일이 있을 때만 · 지금 할 일만 순서대로 · 내부 약어 금지(쉬운 말).
> - 서버 과목 정리 완료: **생명과학(25ebc6d7) 하나만 남음**. 오픈소스SW입문은 v3로 처음부터 다시 만들어 품질 확인 → `FRIENDS_MAKE = true`.
> - 관리 화면에 사용자마다 가진 과목 표시 추가(배포됨, `GET /api/admin/subjects/all`).
> - 알려진 작은 문제: 앱의 과목 지우기(`content.service deleteSubject`)는 그림 파일만 치우고 **자료 원본 파일은 저장소에 남긴다**(이번 정리 때는 스크립트로 같이 지움).
> - 점검 도구: `cd server && DOTENV_CONFIG_PATH=C:/Dev/Web/WingWing-web/server/.env npx tsx scripts/magic-inspect.ts "<과목>"` (worktree엔 server/.env가 없다).
> - 주의: 지금 배포된 옛 마술봉 화면에서 실제 생명과학이 ② 차례 단계로 보인다 — 누르지 않게.

> 다음 사람(다른 Claude 계정)이 이 파일 하나로 이어받게 쓴다. 사용자에게는 **한국어·쉬운 말**, 결정은 **선택지 질문 도구로**, 사용자가 직접 할 일은 **꼭 필요한 것만 한 단계씩**(사용자 요청: "너가 할 수 있는 건 너가 하고 난 진짜 해야 하는 것만").
> 먼저 읽을 것: 이 파일 → `DECISIONS.md` 2026-11-15·16 줄들 → `docs/WORKFLOW.md`의 "사이트 🪄 마술봉" 절 → `src/features/subject/make/`.

## 1. 무엇을 만들었나

친구들이 파이썬·서버 키 없이 브라우저에서 자기 과목을 만드는 **🪄 마술봉** (`#/make?subject=<id>`, 홈 과목 카드의 🪄·새 과목을 만들면 바로 열림).

| 단계 | 사람 | 사이트 | 코드 |
|---|---|---|---|
| ① 원본 넣기 | 5칸(교재·강의노트·기출·수업 전사본·기타)에 넣기 | 파일마다 판정: 글자 PDF·md·txt 바로 / 스캔 PDF·사진 → ② / 전사본 txt → 이름의 날짜(MMDD요일)로 그날 수업 기록 / PPT·노션·녹음·한글·워드 → 할 일 카드+링크 / zip(노션 내보내기)은 풀어서 | `judge.ts`, `Sources.tsx` |
| ② 가공 (ChatGPT, 교재·스캔·사진 있을 때만) | 차례 zip → AI → `가공_차례.json` 넣기 → 만들 장 고르기 → 쪽 읽기 zip(30쪽씩) → `가공_쪽.json` 넣기 | 장·책 쪽 범위·pageOffset(자료에도 저장), 스캔 쪽 글, 그림 위치(0~1000) → **브라우저가 잘라** assets로, 기출·장끝 문제 | `process.ts`, `pdfpages.ts` |
| ③ 생성 (Gemini) | zip → AI → `받은것.zip` | `tools/workflow/make_zip.py` "버튼 하나"(auto)를 옮김: 장마다 필요한 것만, 새 수업은 `수업/`, 보정 | `generate.ts` |
| ④ 결과·반영 | zip 넣고 [반영] | 검사기(CLI와 같은 `src/core/workflow`) 통과한 장만: 쓰인 그림 올림 → 같은 장 앞 반영(`wf:<장>:`) 되돌림 → apply_plan(자료·수업 반영 시각 포함) | `take.ts`, `apply.ts` |

- 중간 결과는 서버 표 **`magic_workbench`**(과목마다 JSON 하나: processed=가공 데이터, results=쓰기로 한 결과 파일, runs=맡긴 기록, applied, pending). 모양 `workbench.ts`. 다른 날·기기에서 잇는다.
- 그림 키: 스캔 그림 `c7-01`, 슬라이드 쪽 `c2-p17`.
- 화면 아래 **고정 상태 막대**(하는 일·진행 막대, 끝나면 "✓ 무엇 → 다음 할 일"), 하는 동안 탭 닫기 막기.
- **AI 맡기는 법 그림 안내** `AiGuide.tsx`: 둘 다 **Work(작업) 모드 · 유료 요금제 모델 · 추론 Medium 이상**, zip + **고정 한 줄**(한 줄 복사 버튼). 모델 예시는 그 파일 한 곳(`MODEL_EXAMPLE`).
- **역할 셋** (DECISIONS 2026-11-16): 🛠 개발자(사용자 본인 — 열람 승인·사용자·👁 이 사람으로 보기·남의 공개 과목 내리기·잠금) / **만든 사람**(화면엔 "내 과목": 마술봉·✏️·공개·친구 펜(과목 정보 고치기 안)·내 과목 🚩 신고·공유 신청(마술봉 화면 아래 `QuizInbox.tsx`)) / 학생. "관리자"라는 말은 안 쓴다. 친구에게는 신고한 사람 실명·이메일 대신 닉네임만.

### 권한·DB
- 마이그레이션 `20261115010000_owner_writes.sql` (**원격 적용 확인됨**): `is_subject_owner` = 주인 + `is_approved()`, `subjects.publish_locked`, `magic_workbench`.
- 서버 `/api/admin/*` 쓰기 = `requireApproved` + 서비스의 `requireOwn`(주인). 사용자 관리·👁 보기는 `requireAdmin`. 관리자는 남의 과목에 `{published:false}`(잠금)·`{publish_locked:false}`만.
- 친구에게 마술봉·과목 추가를 여는 스위치: **`src/app/App.tsx`의 `FRIENDS_MAKE = false`**. 사용자 결정: **생명과학을 스캔 교재 길로 한 번 끝까지 통과한 뒤 켠다.**

## 2. 지금 상태

- 브랜치 `L-magic-v2` (worktree `C:\Dev\Web\WingWing-web\.claude\worktrees\magic-v2`). main에 배포된 마지막: **898dc90**.
- **배포 안 된 커밋**: `c05b06f` 기능 이름을 🪄 마술봉으로 + 이 인수인계 커밋. 다음 배포 때 같이 올린다(올리기 전 `git fetch` → origin/main을 브랜치에 먼저 merge → 테스트 → `git push origin L-magic-v2:main`. push는 매번 사용자 허락).
- 공용 폴더 `C:\Dev\Web\WingWing-web`의 local main은 origin보다 뒤일 수 있다 — 거기서 일하면 `git pull --ff-only` 먼저. 공용 폴더에서는 브랜치를 바꾸지 않는다.
- v2·리허설 과목은 **사용자가 모두 지웠다**(남은 생명과학·오픈소스SW입문은 원래 것 — 건드리지 않는다).

## 3. 검증 기록 (기준: 사람 손 없이 2번 연속 ① 검사기 통과 ② 빠진 항목 0 ③ 고친 곳 적음)

| 회차 | 과목 | 결과 | 고친 것 |
|---|---|---|---|
| 1 | 오픈소스SW입문 v2 (글자 PDF 길, ② 없음) — Gemini **Work**·zip만 | ① 1·2·3장 오류 0 경고 0 ③ 고친 곳 0 / ② 2장 p40 "Conditional Function" 슬라이드 빠짐. 문제는 항목마다 OX·3지·5지 딱 맞음, 수업 보정 적음(날짜 단 설명 113 vs 예전 201) | 뼈대 지시서 **판 3**(내용 있는 슬라이드 빠짐없이) + 검사기 "출처에 없는 슬라이드 쪽" 경고. 평가표 `과목/오픈소스SW입문/Work/맡김/평가표.md` |
| 2 | 생명과학 v2 (스캔 길) — 끝까지 못 감 | ChatGPT **Chat**은 zip만 받으면 README를 안 열고 되물음. 차례 결과: 19장 끝 쪽 `null` → 통째 거부, **pageOffset 10(맞는 값 8)** | 고정 한 줄, 끝 쪽 비면 채움, 본문 쪽 3장 더 보내고 `pageCheck`(PDF 쪽↔책 쪽 짝 3개)로 확인·안 맞으면 거부. 그 뒤 Work 모드로 바꿈 |

- 확인된 사실: 생명과학 교재 PDF 146쪽에 책 쪽 "138"(7장 첫 쪽) → **pageOffset 8**. 7장 138–155, 8장 156–175.
- **같은 장 다시 반영**은 앞 반영을 되돌리고 새로 넣는 것까지 실제로 확인됨.

## 4. (폐기 — 위 갱신 참고) 예전 다음 할 일

**리허설: "생명과학 리허설" 과목을 처음부터** (사용자가 지난 회차 과목을 지움). 사용자 손은 (나)만, 나머지는 `magic-inspect`로 서버에서 확인.

| # | 누가 | 할 일 |
|---|---|---|
| 1 | (나) | 크롬 새로 고침 → 과목 추가 `생명과학 리허설` → 열린 마술봉에 넣기: 📘 `교재.pdf` / 📄 `7장.md`·`8장.md` / 🎙 `생명1029목.txt`·`생명1105목.txt`·`생명1112목.txt` (파일: `C:\Dev\Web\WingWing-web\과목\생명과학\BaseData\`, 탐색기는 `mcp__ccd_host__reveal_path`로 열어 주면 편함) |
| 2 | 나 | `npx tsx scripts/magic-inspect.ts "생명과학 리허설"` — 교재 522쪽·6조각·chars≈0(스캔), 노트 2, 전사본 3 |
| 3 | (나) | ② 차례 zip → ChatGPT **Work · GPT-6.1 Sol High** + 한 줄 → `가공_차례.json` 넣기 |
| 4 | 나 | `shorts`에 `교재 (pageOffset 8)`, 7장 138–155·8장 156–175, `tocDone`. 틀리면 `process.ts` 지시문·검사 고치고 판 올림 |
| 5 | (나) | ② 쪽 읽기 zip(7·8장 약 38쪽 → 2번) → ChatGPT → `가공_쪽.json` 넣기. **ChatGPT가 zip 안 그림을 못 본다고 하면** "쪽 PDF로 받기" 길 |
| 6 | 나 | `pageText` 쪽 수, `figures` 키·잘림(사이트 공부 화면 또는 assets로 몇 개 직접 확인) |
| 7 | (나) | ③ 생성 zip → **Gemini 작업 모드** + 한 줄 → `받은것.zip`을 ④에 넣고 반영 |
| 8 | 나 | ④ 결과·`--tree`로 원래 `생명과학`과 diff, 평가표(`과목/생명과학/Work/맡김/평가표.md`)에 회차 기록 |

- 통과하면: `FRIENDS_MAKE = true` → 배포(허락) → DECISIONS·WORKFLOW 갱신. 처음 쓰는 친구 안내에 **유료 요금제 필요**를 크게.
- 그다음 완료 기준 남은 것: 두 과목 검증 결과 보고, **기준 지도 https://claude.ai/artifact/MFTXTBvgUN6CkZhmDqWcVk 의 A6 카드에 결과 기록**(Artifact 도구로 read → 고쳐서 같은 url로 publish).

## 5. 열린 문제 · 모르는 것

- **Gemini `Hydrogen`**: 유료(Plus 이상)에서만 이름으로 고를 수 있다고 알려졌지만 "빠르고 싼 모델"로 소개돼 **추론 Medium 이상인지 미확인**. ③ 결과로 판단, 필요하면 사용자에게 더 높은 모델로 바꾸자고 묻기. `GPT-6.1 Sol High`는 Plus 이상·Work 전용으로 알려짐(공식 확인은 아님).
- ChatGPT가 **zip 안의 쪽 그림을 실제로 "보는지"**(코드로만 열면 못 봄) 아직 모름 — 5번에서 처음 확인.
- 마술봉 ①에 **자료 지우기 버튼 없음**. 잘못 넣으면 지금은 과목을 지우고 다시.
- 생명과학 원래 결과 `과목/생명과학/Work/7장/뼈대.md`는 소주제(`>`) 규칙 이전 판이라 CLI·사이트 둘 다 노트 소주제 오류 15개(데이터 문제, 코드 문제 아님).
- 화면 그림 안내(`AiGuide`)·상태 막대는 실제 사이트에서 눈으로 본 적 없음(개발 미리보기가 공용 폴더 launch.json을 읽어 worktree 서버를 못 띄움). 배포 뒤 사용자 캡처나 브라우저 창으로 확인.

## 6. 이 작업 폴더에서 일할 때 겪은 것

- 점 폴더 경로(`.claude/worktrees/…`) 때문에 server jest의 `testMatch` glob이 테스트를 못 찾는다 → 임시 설정 `{...require('<worktree>/server/jest.config.cjs'), rootDir, testMatch: undefined, testRegex: 'tests[/\\\\].*\\.test\\.ts$'}`로 `npx jest -c <그 파일>`. main 폴더에서는 `npm test` 그대로.
- worktree의 `node_modules`를 공용 폴더로 junction 하면 vite `?url`(pdf.js worker)이 깨진다 → `npm ci`로 따로 설치(했음). `server/node_modules`는 junction(문제 없었음).
- pdf.js v6: 스캔 JPX 그림은 wasm 해독기 필요(`pdfpages.ts`의 `BinaryDataFactory`), 화면용 render는 requestAnimationFrame이라 탭이 뒤에 있으면 멈춤 → `intent: 'print'`.
- 로그인 재확인(탭 복귀·토큰 갱신) 때 대기 화면을 띄우면 화면이 지워져 마술봉 상태가 날아갔다 → `AuthContext`에서 이미 확인한 사람은 조용히(c9d6258).
- 사용자 화면은 크롬(관리 모드를 켜야 ✏️·🪄가 보임 — ⚙️ → 🛠 만들기 모드). 이 앱의 브라우저 창 로그인은 자주 풀린다 → 서버 점검은 `magic-inspect`로.
- `.tmp-e2e/`, `server/.tmp/`(git 제외)는 내 실험 파일 — 지워도 된다.
