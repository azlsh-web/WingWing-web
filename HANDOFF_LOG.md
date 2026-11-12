# HANDOFF LOG

에이전트 사이의 인수인계 기록. **Lead만 쓴다.** 각 세션은 자기 `handoff/<세션ID>.md`를 쓰고, Lead가 읽어 여기에 정리한다(동시 수정 충돌 방지). 새 항목은 맨 위에.

항목 형식:

```
## [날짜] 보낸 쪽 → 받는 쪽 — 한 줄 제목
- 한 일 / 바뀐 파일 / 남은 일 / 받는 쪽이 먼저 읽을 것 / 제안
```

---

## [2026-11-13] Claude Lead L3 — 리팩토링 · schema v2 · 기준 지도 한 장

- 커밋 2e95cd6(정리·폴더), 2b967a1(v2·화면), 이후 문서 정리. 자세한 건 `HANDOFF.md` 6절.
- 기준 지도(한 장): https://claude.ai/artifact/MFTXTBvgUN6CkZhmDqWcVk — 예전 보드 셋은 이 계정에서 열리지 않음.
- DB: `20261113000000_content_v2` 원격에 올라감(사용자 실행).
- 다음: 생명과학 — `tools/workflow/`, `docs/WORKFLOW.md`, 관리자 반영 스크립트, 1장부터.

## [2026-11-11] Claude Lead — 사용자와 직접 화면·흐름 다듬기 (2026-11-10~11, 커밋 a48fac7 이후 23개)

- **AI 왕복 = 작업 꾸러미 zip**: 🪄·⚔️ ② [📦 꾸러미 받기] → `지시서.md` + `자료/교재·강의노트·기출·기타/원본`(+⚔️는 `그림/`) zip 내려받기 + 한 줄 복사 → ③ 결과 zip(`answer.txt` + `figures/fig_N.png`) 끌어다 놓기. 글 붙여넣기는 예비. 무엇을 담을지는 사이트가 정함(반영 안 된 것만). `src/features/study/bundle.ts`, `zip.ts`(zip 읽기·만들기, 라이브러리 없음).
- **🪄**가 기본 문제까지(개념 항목마다 OX·3지·5지). **⚔️**: 단원별 문제 수, [없는 단원만 만들기 → 범위 전체 풀기] / [전부 새로 만들기]. 단답 형식 없앰.
- **문제 풀이**: 모두 3열. 오픈북이면 2열이 그 단원으로, 클로즈북·미정이면 5지선다 동안 2열 흐리게(채점 뒤 보임). '개념 옆에 펴기' 토글 제거.
- **학습 화면**: 머리줄 [←][📖 개념|📒 오답노트] … [🎧 듣기][🪄][⚔️]. 1열 맨 위 과목명 = 전체 범위, ✏️ 목차 고치기(이름·지우기). 2열 블록마다 hover 도구 줄(✏️·🕘, 개념 ✏️에 제목 포함). 3열 포스트잇은 단원마다 개념 Box 옆(점선 ＋, 칸 벗어나면 저장, 🗑 두 번).
- **펜툴**: 드래그 → 복사·형광펜·밑줄·색·지우개·포스트잇으로. 새 표 `text_marks`(문구+몇 번째로 기억, CSS Custom Highlight로 칠함). `PenTool.tsx`, `pen.ts`.
- **🎧 듣기**: 문장 단위, 브릿지 문장·개념 항목 칠하기, ⏮⏸⏭⏹. `Listen.tsx`.
- **본문**: KaTeX 수식(remark-math·rehype-katex·katex 추가), `[cite]` 숨김, 빈 그림 자리 숨김, 숨은 구어체 블록 `speech`.
- **홈**: 1열 과목 고르기(카드가 맨 위로·반짝), 2열 과목 카드 전부(✏️·▶·🪄, 수업·시험, 간단 통계→3열 자세히), 3열 자리 늘 확보. 과목 지우기(내 과목 ✏️). 수업 입력(요일 묶음·15분), 시험 중간·기말만·끝 시각·시간 미정. 🧪 체험 과목 만들기(`src/features/home/demo.ts`) + `public/demo-result.zip`.
- **DB 마이그레이션(모두 적용)**: `20261110050000_speech_block`, `20261110060000_text_marks`, `20261111000000_exam_time`. 계약 테스트 실제 DB 통과(펜 표시 포함).
- **테스트**: 35개 통과(+ zip·꾸러미·체험 과목·펜·단답 금지).
- **남은 일**: 큰 원본 알리고 조각 저장(pdf-lib), 1차 가공→2차 작업 두 단계, "개념 바뀜", 실제 ChatGPT로 지시서 검증. 열린 질문은 `docs/DATA_DESIGN.md` §7.
- **제안**: `docs/WORKPLAN.md`·`ARCHITECTURE_REVIEW.md`는 Wave 1 당시 기록이라 현재와 다름 — 다음 분업 전에 새 브리프로 바꿀 것.

## [2026-11-10] Claude Lead — 0→1→2→3 자료 번들링·프롬프트 조합기 (사용자 지시)

- .txt 파서·스키마는 그대로 두고 앞단만 추가.
- 0 📦 자료 보관함(`src/features/study/VaultModal.tsx`): PDF·.txt 업로드 시 브라우저에서 쪽별 글자 추출(`extract.ts`, pdf.js는 필요할 때만 로드) → `materials.pages` 저장 + 원본은 Storage `<subject>/materials/<id>`. 날짜별 수업 기록 = 기존 `lecture_sessions`(appliedAt 없으면 🪄 대기). 스캔본(쪽당 40자 미만) 표시.
- 1 🦴 목차 및 기본 개념 생성: 고른 원초 자료 글자(최대 6만 자) + 형식 지시를 한 프롬프트로. 스캔본이면 원본을 자동 내려받기하고 첨부 안내.
- 2 🪄 마술봉: 전체 목차 + 단원별 요약·개념 + 그날 전사본·메모. 반영 시 `lectureSessionId`로 그날 기록 appliedAt 설정, 되돌리면 대기로.
- 3 ⚔️ 선택 범위 문제: ⚡ 미생성 단원만(기본) / ➕ 기존 지문 넣고 피해서 추가 / 🔄 덮어쓰기(기존 문제 retired, `createdIds.retiredQuizzes`로 되돌리기 복구). 원초 자료(최대 3만 자)+개념 내용 포함.
- 1열 아래: 📦 / 🦴 / 🪄(대기 수 배지) / ⚔️. 홈 카드에 🪄 단축키, LIVE 배너 → 오늘 수업 기록(보관함).
- DB: `20261110010000_materials_vault.sql`(materials.pages·storage_path, 버킷에 PDF·텍스트 허용, apply_plan retire, undo_apply_job APPLY_TEXT 기록 복원) 적용. 계약 테스트 실제 DB 통과. 프로덕션 빌드에서 PDF 추출 확인.

## [2026-11-10] Claude Lead — 구분자 .txt 파이프라인으로 전면 단순화 (사용자 지시)

- 삭제: 과목 화면의 [학습/자료 준비] 렌즈 스위치와 자료 준비 보드, PDF 고르기·자동 자르기(`src/features/pdf`, pdfjs-dist), JSON 복붙 화면(`src/features/ai-roundtrip`, `src/app/SkeletonAction.tsx`).
- 입구 하나: 1열 맨 아래 [📋 AI 프롬프트 받기 / .txt 등록] → `src/features/study/AiModal.tsx` (강의노트로 새 단원 · 수업 기록으로 보강 · 문제 더 만들기 → 프롬프트 복사 + ChatGPT/Claude/Gemini 링크 → 답 Ctrl+V 또는 .txt 끌어놓기 → [✨ N개 단원 및 문제 따다닥 반영하기] → 되돌리기).
- 형식: `===NODE: 번호 | 제목===` + [SUMMARY]/[IMAGE_SLOT]/[BRIDGE]/[CONCEPT]/[QUIZ] (`prompts/text-format.md`). 파서 `src/core/textFormat.ts`(parseText·planFromText) → 기존 ApplyPlan → DataPort.applyPlan. 노드는 라벨 번호로 찾아 있으면 새 리비전, 없으면 생성. 오류는 줄 번호와 함께.
- 그림: [IMAGE_SLOT]은 빈 Asset 행(storagePath '')이 된다(ApplyPlan.slots). 개념 Box·문제의 점선 칸에 캡처 Ctrl+V/끌어놓기 → `DataPort.fillAsset`. 개념 Box·포스트잇 어디서나 붙이면 새 그림이 mediaKeys에 더해진다(`src/features/study/images.tsx`). Storage는 비공개 + 서명 URL 유지(명세의 Public URL 대신, 과목 소유자만 보게).
- DB: `supabase/migrations/20261110000000_text_pipeline.sql`(APPLY_TEXT, apply_plan의 slots) 적용. 계약 테스트에 텍스트 반영·그림 채우기·되돌리기 추가, 실제 DB 통과.
- 정한 것: 수업 기록(전사본)은 프롬프트에만 넣고 LectureSession으로 따로 저장하지 않는다(보강 결과는 BlockRevision source=lecture로 남음). 홈 "미반영 전사본" 단축키 제거.

## [2026-11-09 23:35] Claude Lead — Supabase 연결 완료 (D2 이어받음)

- D2 세션이 마이그레이션만 쓰고 1시간 넘게 멈춰(허락 대기 추정) Lead가 이어받았다. D2 워크트리는 병합하지 않고 닫는다.
- 프로젝트 ref `uusizoqdyauqsupmcjkx`(지역 ap-southeast-2). 사용자가 `supabase login`만 했고, 키는 CLI로 받아 `.env.local`에 publishable만 넣었다. 익명 로그인은 이미 켜져 있었다.
- `supabase/migrations/20261109120000_init.sql`(D2 작성: 테이블·RLS·트리거·apply_plan·undo_apply_job·save_revision·create_postit·get_snapshot·Storage 버킷) → `db push --remote`로 적용. DB 비밀번호는 필요 없었다(CLI 로그인 역할).
- `src/data/supabase/index.ts`(DataPort 구현, 익명 로그인, 서명 URL), `rows.ts`(snake↔camel, 맨 바깥 키만).
- 확인: `SUPABASE_CONTRACT=1 npx vitest run src/data/supabase/contract.test.ts` 통과(만들기→뼈대 반영→고치기→포스트잇→문제 반영→풀기·메모→되돌리기 시 은퇴→수업 기록→다른 익명 사용자는 못 읽음→지우기). 브라우저에서 실제 PDF로 뼈대+그림 반영 → Storage 서명 URL로 그림 표시.
- `.env.local`은 `VITE_DATA_SOURCE=supabase`. 보드(`?db=memory`)는 계속 mock 샘플.
- 남은 일: 익명 사용자는 브라우저 저장소를 지우면 데이터를 잃는다 → 이메일 로그인(계정 연결) 필요. 샘플 과목은 Supabase에 없다.

## [2026-11-09 21:00] Claude Lead — 그림 수동 영역 지정 화면 삭제 (D9 변경)

- 사용자 지시: 사용자가 박스를 쳐서 그림을 자르는 화면(FigureReview)은 UX를 해치므로 삭제.
- 지금: AI가 PDF 전체를 보고 `figures`(쪽+bbox+캡션)와 `concept.mediaKeys`를 함께 돌려주면, 생성하기를 누를 때 브라우저가 PDF에서 자동으로 잘라 올리고 반영한다(`src/app/SkeletonAction.tsx`). 개념 Box 맨 위에 그림이 먼저 보인다.
- 삭제: `src/features/pdf/FigureReview.*`, `src/features/pdf/demo/`. 유지: `crop.ts`·`geometry.ts`(자동 자르기에 씀).
- 프롬프트 `prompts/upsert-skeleton.md` 규칙 6을 "시각 자료 자동 매핑"으로 강화(그림만 꼭 맞는 bbox, 원본 그림 번호를 캡션에, mediaKeys에 넣고 본문엔 중복 금지, 모르면 bbox 생략 → 쪽 전체).
- 확인: 샘플 03 Git PDF + 개발용 답변으로 12쪽 그림이 자동으로 잘려 2.3.1 개념 Box 위에 표시됨.
- 남은 위험: AI가 준 bbox가 틀리면 고칠 화면이 없다 → 필요하면 "쪽 전체로 바꾸기" 같은 한 번 누르기 대안만 검토.

## [2026-11-09 20:20] Claude Lead — 화면 v3 전면 교체 (사용자·Gemini 확정 명세)

- **배경:** 사용자가 기존 앱 화면과 C0 시안 둘 다 폐기하고, Gemini와 확정한 명세로 새로 만들라고 지시. 일관성을 위해 세션을 나누지 않고 Lead가 직접 구현.
- **유지:** `src/types/schema.ts`, `src/core/*`, `src/data/*`, `src/features/pdf`, `prompts/`, `fixtures/` — 데이터 구조와 AI 검사·적용 로직은 그대로.
- **삭제:** `src/features/{home,learn,quiz,ai-roundtrip}` 옛 화면. C0 워크트리(`w15-c0-design-ia-v2`)는 병합하지 않고 폐기.
- **새로:** 홈(1열 과목 · LIVE 배너 · 스마트 큐 단축키 · 자료 관리 · 전체 학습 통계), 과목 화면 렌즈 스위치(📖 학습 ↔ 🛠️ 자료 준비), 숙련도 링, 브릿지↔개념 흐름 + 브릿지 TTS, 포스트잇 스택(1/n · ⊞), 문제 도전 패널(오픈북 3열 / 클로즈북 2열 전체, 채점 후 해설·메모 동시 공개, 문제별 연습장), 복붙 매핑 엔진(붙여넣는 순간 검증 → ✨ 생성하기 → 되돌리기), 과목 정보 고치기.
- **계산 추가:** `src/core/insights.ts` (LIVE 수업, 진도 단원, 문제 묶음, 미반영 기록, 문제 없는 단원, 숙련도 링, 날짜별 풀이) + 테스트. 77개 통과, 빌드·린트 통과. 헤드리스 Chrome으로 주요 흐름 캡처 확인.
- **정한 것:** 진도 = 가장 최근 수업 반영된 단원(없으면 내용 있는 마지막 단원). 연습장은 문제마다 따로, 저장하지 않고 다시 풀면 비움(D6 유지). 수업 기록의 범위는 업그레이드할 때 1열 목차 선택으로 정함.
- **남은 일:** G1·G2 프롬프트 다듬기(보류), D2 Supabase(project ref 대기), 목차 이름 변경·삭제 화면, 본문 직접 수정·버전 되돌리기, 포스트잇 그림.

## [2026-11-09 17:35] Claude Lead — 인수인계 지점 (Claude 데스크톱 → Orca로 이동)

- **소통 규칙:** 사용자는 Lead하고만 대화한다. 다른 AI에 붙여넣을 프롬프트를 사용자에게 주지 않고, Lead가 Orca 세션으로 분업해 결과만 보고한다(로그인·키 입력 등 사람만 할 수 있는 일은 예외).
- **구조 v2 (확정 대기):** `docs/USER_FLOW.md` §6. 만드는 곳(홈 → 자료 생성 ①뼈대 ②수업 기록 ③문제)과 공부하는 곳(과목 `개념 | 문제 | 통계`) 분리, 문제 탭은 고르는 화면(안 푼 / 틀린 / 전부 / 새로 만들기), 문제마다 연습장. 시험 임박 계산은 하지 않음.
- **진행 중 세션 — 모두 Codex 사용량 한도로 멈춤:** G1·G2(14:17 시작 직후), C0 화면 시안(17:33). 17:35에 다시 띄웠지만 같은 오류("try again at 5:34 PM"). **할 일: 한도가 풀리면 세 워크트리에 `orca agent launch --agent codex`로 다시 띄운다**(프롬프트는 WORKPLAN §5·§5-1 브리프 그대로).
- **대기:** D2(Supabase project ref), 구조 v2 확정 → C0 시안 리뷰 → 구현 세션 분배.

## [2026-11-09] Claude Lead — 문제 탭 시험 방식 버그 수정 (사용자 제보)

- 증상: 시험이 여러 개면 문제 탭이 **등록 순서상 첫 시험**의 방식만 따름(지난 중간이 클로즈북이면 다가오는 기말이 오픈북이어도 시험지로 뜸).
- 수정: `src/features/quiz/exam.ts` `currentExam` — 아직 안 본 가장 가까운 시험 → 날짜 미정 시험 → 가장 최근 시험 순. 툴바에 "기말(오픈북) 기준", 직접 바꾸면 "직접 전환함" 표시. 테스트 2개 추가(74개).
- 화면 확인: 중간(지남·클로즈북)+기말(12/15·오픈북) → 오픈북(개념+문제)으로 열림, 전환 버튼으로 시험지 전환.
- **남은 빈틈:** 과목을 만든 뒤 시험 방식·날짜를 고치는 화면이 없다(홈은 생성만). Wave 2 C1 후속으로 "과목 설정 편집" 추가.

---

## [2026-11-09] Claude Lead — C1·D1·D3 리뷰·병합 + PDF 그림 흐름 연결

- **리뷰:** 세 세션 모두 소유 경로만 수정, 의존성 변경 없음, 완료 기준을 각자 직접 통과(C1 화면·반응형 실측, D1 테스트 52개, D3 62쪽 PDF E2E). 통합 후 테스트 72개·빌드·lint 통과. 빌드에 pdf.js 워커·자르기 워커가 포함되는 것 확인(D3 남은 일).
- **Lead 통합 작업 (D3 제안 1·2 반영)**
  - `contracts.ts`: `AIRoundTripProps.beforeApply`(반영 직전 단계, false면 ready에 머묾), `RenderSkeletonAction`, `TocPanelProps`·`LearnColumnProps`에 `renderSkeletonAction`.
  - `src/app/SkeletonAction.tsx`(새 파일): PDF 고르기 → `loadPdf`로 쪽 수 → `createMaterial` → 프롬프트 → 붙여넣기 → 그림이 있으면 `FigureReview` 확인·업로드 → 반영. learn의 임시 `pickMaterial` 제거.
  - C2 안내 문구 "PDF 연결 후 표시"를 실제 동작에 맞게 수정.
- **화면 검증:** 실제 강의노트(03 Git, 24쪽)로 — 프롬프트에 쪽 수 24 반영, fixture 답변 검증 통과, 생성하기 → 그림 확인 화면이 12쪽·`fig_1`로 열림, 취소 → 반영 없이 ready 유지, 그림 없는 답변은 확인 화면 없이 바로 반영(새 3장 생김). C1 홈(카드·생성 모달) 표시 확인.
- **확인 못 한 것:** 확인 화면에서 쪽을 실제로 그리고 잘라 올리는 단계. Lead 브라우저 창이 숨겨진 상태라 `requestAnimationFrame`이 멈춰 렌더링이 진행되지 않음(코드 오류 없음). 같은 단계는 D3가 headless Chrome에서 E2E로 확인했다. 사용자 실사용 때 처음 확인 필요.
- **제안 처리**
  - D1 3·4 `warnings`·`skipped` 칸 → 좋은 제안. MVP 실사용 후 Wave 2에서 계약 추가.
  - D1 6 kind 역순 → 막지 않는다(교재마다 구조가 다름). 실제 AI 답에서 문제가 보이면 재검토.
  - D1 1·2 (C2가 rejected 분리·큰 범위 나누기) → Wave 2 C2 후속 작업.
  - D3 4 webp→png 대체 → D2 브리프에 "`blob.type`을 따를 것" 추가 예정.
  - D3 5 pdf.js cMap·글꼴 → 샘플 3개는 정상. 깨지는 PDF가 나오면 처리.
  - D3 6 / C1 `--overlay-scrim` 토큰 → Wave 2 C1 후속.
  - C1 목록용 요약 조회 → 과목이 늘면 `DataPort`에 추가. 지금은 보류.
  - PDF를 프롬프트 단계와 그림 확인 단계에서 두 번 연다. 수 초 수준이라 보류.

## [2026-11-09] Claude Lead — G1·G2를 Codex로 재배정

- Gemini CLI: Google 로그인은 `/auth`로 통과했지만 "Usage limit reached for gemini-3.8-flash"로 응답 없음(10분 이상 대기, 파일 변경 0). Gemini 터미널을 닫고 같은 워크트리에서 Codex로 다시 띄움.
- 역할·경로 주인은 그대로(G1: `prompts/upsert-skeleton.md`·`_shared`·fixture, G2: `prompts/append-quizzes.md`·fixture). `GEMINI.md` 규칙(실제 PDF로 직접 실행, 저작권, 의존성 금지)을 프롬프트에 넣음.
- 같은 시점 상태: C1·D1·D3 `in-review`(리뷰 대기), G1·G2 작업 중, D2는 Supabase 대기.

## [2026-11-09] Claude Lead — C2·C3·C4 리뷰·병합 (main `2057d0c`)

- **리뷰:** 세 세션 모두 소유 경로만 수정, 의존성·공용 파일 변경 없음. 통합 후 테스트 16개·빌드·lint 통과.
- **화면 검증 (세 세션이 브라우저 연결 실패로 못 한 부분을 Lead가 대신):** 샘플 과목 학습 뷰(브릿지·개념·형광펜·배지), 문제 풀이(선택만으로는 해설 숨김 → 제출 후 해설·메모 공개), 문제 생성 모달(범위 → 형식 → 기존 문제 있음 모달), AI 왕복(오류 예시 → `items` 오류 표시, 정상 예시 → 미리보기 "새 문제 2개" → 생성 15→17 → 되돌리기 17→15). 클립보드 자동 복사는 자동화 환경 권한 때문에 실패했고, 대체 경로(직접 복사)가 정상 표시됨.
- **Lead 수정:** 개념 Box 그림이 상단(mediaKeys)과 본문에 두 번 나오던 문제 → 상단에 보인 그림은 본문에서 생략. 시드 SVG 크기 누락 수정.
- **확인 못 한 것:** 실제 키보드 조작 전체, 1024px 배치, 실제 AI 답변.
- **제안 처리**
  - C2 "브리프의 `request` 표기가 계약과 다름" → 맞음. 계약(`input`)이 기준. 브리프 문구는 다음 문서 갱신 때 정리.
  - C2 "요청 만료 정책 없음" → MVP는 만료 없이 "같은 요청 재사용 거부"로 충분. 보류.
  - C2·C4 "중첩 필드 오류 위치가 부정확" → D1 범위(zod). D1 진행 중.
  - C3 "`useAssetUrls`에 오류 상태 없음" → Supabase 서명 URL 연결(D2) 때 함께 처리.
  - C3 "`ajou-bio-demo` 원본을 못 찾음" → 워크트리 밖 경로라 접근 불가였음. 결과물이 요구 동작을 충족하므로 추가 조치 없음.

## [2026-11-09] Claude Lead → Wave 1 — 세션 8개 출발

- GitHub 원격 `azlsh-web/WingWing-web` 연결 확인(사용자 생성). 워크트리 브랜치는 `azlsh-web/w1-*`.
- 실행 중: C1·C2·C3·C4(codex), D1·D3(claude) — 작업 중 확인.
- **막힘: G1·G2(gemini).** Gemini CLI가 Google 로그인 단계에서 "개인용 Gemini Code Assist 클라이언트 지원 종료(Antigravity로 이전)" 메시지로 실패. 사용자 결정 대기: API 키 로그인 또는 다른 에이전트로 재배정.
- G1·G2·D3 워크트리에 `samples/opensource-sw/` 복사 완료.
- D2는 Supabase 준비 후 출발.

## [2026-11-09] Claude Lead → 사용자·Wave 1 — Phase 0 완료 (L0-b, L0-c)

- **한 일**
  - L0-b: `git init`, 첫 커밋, Orca 등록 확인(repoId `5f2ea005-…`, git 저장소로 인식). 강의노트 3개를 `samples/opensource-sw/`에 복사(저장소 제외).
  - L0-c: Vite + React 19 + TS strict 앱 뼈대. 계약 코드 — `schema.ts` §9(SubjectSnapshot·PromptInput·ApplyPlan), `src/data/port.ts`(DataPort), `src/data/mock`(IndexedDB 구현 + 샘플 과목 "오픈소스SW입문"), `src/core`(트리·숙련도·파싱·프롬프트·병합의 동작하는 임시 구현), `src/ui`(토큰·공용 부품·마크다운), `src/app`(3열 셸, props 계약), feature별 임시 화면, `prompts/` 임시 템플릿, `fixtures/payloads/` 손 예시.
  - 확인: `npm test` 14개 통과, `npm run build`·`npm run lint` 통과. 브라우저에서 샘플 과목 열기 → 학습 뷰(브릿지·개념 Box·형광펜) → 문제 풀이 → 2장 배지 0%→17% 갱신 확인. 콘솔 오류 없음.
- **확인하지 못한 것:** 실제 AI 답변 붙여넣기(fixture로만 테스트), PDF 그림(D3 전까지 자리표시자).
- **막힌 것:** GitHub 저장소 생성·push는 Claude Code 권한 정책에 막혀 사용자가 실행해야 한다(`ORCA_SETUP.md` §GitHub).
- **남은 일:** 사용자가 GitHub·Supabase 준비 → Wave 1 출발 승인 → Lead가 세션 띄움(D2는 Supabase 준비 후).

## [2026-11-09] Claude Lead → 사용자 — 결정 확정, 분업 계획, Orca 세팅 준비

- **한 일**
  - 사용자 피드백 반영: 분업(D11), 그림 추출(D9), 포스트잇은 자유 공간·AI 보충 없음(D10). 위임받은 D1·D3~D8은 권장안으로 확정.
  - `src/types/schema.ts` **v1** 확정 (AI 액션 3개: `UPSERT_SKELETON`, `UPGRADE_FROM_LECTURE`, `APPEND_QUIZZES`).
  - `docs/WORKPLAN.md` 작성: Phase 0(계약) → Wave 1 세션 9개(G1·G2·C1~C4·D1~D3, 서로 독립) → 통합 L1 → Wave 2.
  - `docs/ORCA_SETUP.md`, `AGENTS.md`(공통 규칙), `CLAUDE.md`, `GEMINI.md`, `.gitignore` 작성.
  - `PROJECT_SPEC.md` v1, `docs/ARCHITECTURE_REVIEW.md` 확정본으로 갱신.
- **남은 일 (순서대로)**
  1. **L0-b** 저장소·Orca 세팅: `git init`, 첫 커밋, `orca repo add` — 사용자 승인 후 Lead가 실행
  2. **L0-c** 앱 뼈대·계약 코드(`WORKPLAN.md` §3) — Lead
  3. 사용자가 뼈대를 확인하고 Wave 1 출발 승인 → `ORCA_SETUP.md`대로 세션 실행
- **사용자 질문** (답에 따라 L0-c와 세션 브리프를 조정)
  1. Orca에서 ChatGPT 역할은 **Codex CLI**(`codex`), Gemini는 **Gemini CLI**(`gemini`)로 돌리는 게 맞나? 둘 다 로그인돼 있나?
  2. G1·G2·D3가 직접 돌려 볼 **실제 강의노트 PDF**는 어디에 있나? (1~2개면 충분. 저장소에는 올리지 않는다)
  3. **Supabase** 계정·프로젝트가 있나? 없으면 D2는 로컬(Docker)로 할지, 새 무료 프로젝트를 만들지
  4. 첫 실사용 **목표일**(예: 기말 2주 전)은 언제인가? Wave 1 범위를 그 날짜에 맞춰 자른다
  5. GitHub 원격 저장소를 쓸 건가? 쓰면 세션 결과를 PR로 리뷰하고, 안 쓰면 Lead가 로컬 브랜치를 직접 병합한다

## [2026-11-09] Claude → 사용자 — 협업 문서 세팅, 아키텍처 검토 완료

- Gemini 기획서와 기존 코드(`C:\Dev\Web\ajou-bio-demo`)를 읽고 `PROJECT_SPEC.md`, `src/types/schema.ts`(v0), `docs/ARCHITECTURE_REVIEW.md`, 이 파일을 만들었다.
- `WingWing-web`에는 코드가 없고 git 저장소도 아니었다. 기존 컴포넌트는 `ajou-bio-demo`에 있다.

---

## 📦 ChatGPT(Codex) 인수인계

> **상태: 확정 (2026-11-09).** 처음 초안은 한 덩어리 프롬프트였지만, 분업 결정(D11)에 따라 **세션 C1~C4로 쪼개** `docs/WORKPLAN.md` §5에 브리프로 옮겼다. 공통 규칙은 `AGENTS.md`(Codex가 자동으로 읽음)에 있다.

ChatGPT 세션은 Orca가 아래 프롬프트로 띄운다(`docs/ORCA_SETUP.md`). 세션 ID만 바꾼다.

```text
너는 WingWing 프로젝트의 세션 C2다. AGENTS.md를 먼저 읽고 docs/WORKPLAN.md §5의 [C2] 브리프만 수행하라. 끝나면 AGENTS.md의 '끝낼 때' 절차를 따른다.
```

Codex 세션들이 공유하는 맥락 (브리프와 `AGENTS.md`에 이미 들어 있음, 여기에는 요약만):
- 너는 **UX · 화면 구현** 담당이다. 실제 서버 없이 `useData()`(mock 데이터)로 만들고, 통합 때 Lead가 Supabase로 바꾼다. 그래서 프로토타입이 버려지지 않고 실제 화면이 된다.
- 파싱·검증·병합·숙련도 계산은 `src/core`(D1 담당) 함수를 부른다. 지금은 임시 구현이라 단순하게 동작한다.
- 3열 레이아웃: 1열 목차 / 2열 학습 / 3열 포스트잇·문제. 상단 탭: 학습 · 문제 · 통계.
- 이번 웨이브에서 하지 않는 것: 편집·형광펜 칠하기·포스트잇·버전(C6), 캘린더(C5), 통계(C7), TTS(C8), 로그인, 실제 AI 호출.
- UX상 불편한 계약이나 기획이 있으면 고치지 말고 `handoff/C<n>.md`의 `제안:`에 적는다.
