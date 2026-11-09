# WingWing 데이터 설계 — 현재 구현 기준 (2026-11-10)

> 기획 논의용 요약. 코드 기준 원본은 `src/types/schema.ts`(타입)와 `supabase/migrations/*.sql`(DB)이다.
> 배포: https://wingwing-web.vercel.app · 저장: Supabase(Postgres + Storage) · 로그인: 지금은 익명 로그인(브라우저마다 다른 계정)

---

## 1. 설계 원칙

1. **id는 앱이 만드는 UUID.** 번호(1.1.1)는 라벨에만 있다. AI는 id를 만들지 않는다.
2. **콘텐츠와 사용자 기록을 섞지 않는다.** 문제(콘텐츠)와 풀이 기록(사용자)은 다른 표다.
3. **계산할 수 있는 값은 저장하지 않는다.** 숙련도 링, 오답 목록, 통계, "지금 할 일"은 매번 기록에서 계산한다.
4. **지우지 않고 쌓는다.** 본문은 고칠 때마다 새 버전(리비전)이 쌓이고, 풀이는 시도마다 한 줄씩 쌓이며, 기록이 달린 문제는 지우지 않고 숨긴다(`retired`).
5. **AI 결과는 한 번에 넣고 한 번에 되돌린다.** AI 답 하나 = 적용 기록(`AIApplyJob`) 하나. 되돌리기 버튼 하나로 그때 생긴 것을 모두 되돌린다.
6. **본문은 마크다운만.** 그림은 Asset 키로 참조하고, 형광펜은 `==텍스트==`로 쓴다.
7. **서버 AI 비용은 0원.** 사이트가 프롬프트를 만들어 복사하고, 사용자가 자기 AI(ChatGPT·Claude·Gemini)에 붙여 넣은 답을 다시 사이트에 붙인다.

---

## 2. 엔티티 한눈에

```
Subject (과목)
 ├─ Exam[]              시험: 이름(중간/기말/직접 입력), 방식(오픈북/클로즈북/미정), 일시
 ├─ schedule            시간표(요일·시작·끝, 5분 단위) → LIVE 배너
 ├─ Material[]          📦 원초 자료: 강의노트 PDF·교재 텍스트 (쪽별 글자 + 원본 파일)
 ├─ LectureSession[]    📦 날짜별 수업 기록: 녹음 전사본 + 라이브 메모 (반영 전 = 🪄 대기)
 ├─ TreeNode (목차 트리, 평평한 행 + parentId)
 │    장(chapter) → 절(section) → 소절(subsection) → 단원(unit)
 │    └─ 단원(unit) = 내용이 붙는 유일한 곳 (단원 아래에는 노드 없음)
 │         ├─ ContentBlock bridge   구어체 설명 (테두리 없음, TTS로 이어 듣기)
 │         ├─ ContentBlock concept  요약 개념 Box (그림 먼저, 단권화 대상)
 │         ├─ ContentBlock postit[] 내 포스트잇 (AI가 건드리지 않음)
 │         │     └─ 각 블록 → BlockRevision[] (버전 기록, 현재 버전을 가리킴)
 │         └─ Quiz[]                문제 (OX / 3지 / 5지 / 단답)
 ├─ Asset[]             그림. 빈 자리(파일 없음)일 수도 있다 → 캡처 Ctrl+V로 채움
 └─ AIApplyJob[]        AI 답 적용 기록 (되돌리기 단위)

사용자 기록 (사용자별)
 ├─ QuizAttempt[]       풀 때마다 1줄 (고치지 않음)
 └─ QuizUserState       문제별 별표·오답 메모
```

---

## 3. 엔티티 상세

| 엔티티 (DB 표) | 핵심 필드 | 비고 |
|---|---|---|
| **Subject** (`subjects`) | name, schedule[{dayOfWeek, startTime, endTime}], visibility, ownerId | 학기 기간 필드는 있으나 화면에서 받지 않음 |
| **Exam** (`exams`) | name, examType(open-book·closed-book·undecided), date?, scopeNodeIds | 다가오는 시험의 방식으로 문제 화면 배치가 정해짐 |
| **Material** (`materials`) | name, kind, pageCount, **pages[{page, text}]**, **storagePath?** | 올리는 순간 브라우저가 쪽별 글자를 뽑아 저장. 원본은 Storage. 쪽당 40자 미만이면 "스캔본" |
| **LectureSession** (`lecture_sessions`) | **date**, liveScratchpad, transcriptText, **appliedAt?** | appliedAt이 없고 내용이 있으면 🪄 반영 대기 |
| **TreeNode** (`nodes`) | parentId, position(정렬키), kind, **label("1.1.1 제목")**, oneLineSummary | AI 텍스트 형식은 **라벨 앞 번호로 노드를 찾는다** |
| **ContentBlock** (`content_blocks`) | nodeId(단원), kind(bridge·concept·postit), currentRevisionId | 단원마다 bridge 1 + concept 1 + postit 여러 개 |
| **BlockRevision** (`block_revisions`) | markdown, **mediaKeys[]**, source, baseRevisionId, applyJobId | source: skeleton(뼈대) · lecture(수업 보충) · user-edit(직접 수정) · restore(되돌림). mediaKeys = 본문 위에 먼저 보일 그림 |
| **Asset** (`assets`) | key(과목 안 고유), **storagePath('' = 빈 그림 자리)**, caption | AI의 `[IMAGE_SLOT]`이 빈 Asset이 되고, 사용자가 캡처를 붙이면 파일이 채워짐 |
| **Quiz** (`quizzes` + `quiz_nodes`) | nodeId, coveredNodeIds, format, question, assetKey?, choices[{text, explanation}], answerIndex, acceptedAnswers?, explanation?, contentHash, **retired** | contentHash로 중복 문제 제외 |
| **QuizAttempt** (`quiz_attempts`) | quizId, selectedChoice, isCorrect, at | append-only. 숙련도는 문제별 "가장 최근 시도"로 계산 |
| **QuizUserState** (`quiz_user_state`) | bookmarked, feedbackMemo | 오답 메모는 채점 후에만 보임 |
| **AIApplyJob** (`ai_apply_jobs`) | action(APPLY_TEXT 등), payload(**AI 답 원문 보관**), createdIds{nodes, blocks, revisions, quizzes, assets, retiredQuizzes}, undoneAt | 되돌리기 = createdIds를 지우고 바꾼 포인터를 이전 버전으로 |

**저장하지 않고 계산하는 것:** 숙련도 링(● 모두 정답 / ◐ 일부 / ○ 안 풂), 단원·장별 정답/오답/미풀이 수, 오답·안 푼 문제 묶음, 진도(가장 최근에 수업 보충된 단원), 지금 진행 중인 수업(LIVE), 문제 없는 단원, 최근 14일 풀이 수.

**보안(RLS):** 내 과목은 나만 읽고 쓴다. 공개 과목은 읽기만(아직 화면 없음). 수업 기록(전사본)은 공개 과목이어도 소유자만 본다. 그림·원본 파일은 비공개 Storage에 두고, 화면에는 1시간짜리 서명 URL로 보여 준다.

---

## 4. 데이터 흐름 (입력 → 처리 → 저장 → 화면)

### 0. 📦 자료 보관함 (1열 🪄 마술봉 → 자료 보관함)
- **입력:** PDF·.txt 끌어놓기 / 날짜를 고르고 녹음 전사본(.txt 또는 붙여넣기)과 라이브 메모
- **처리:** pdf.js로 쪽별 글자 추출, 스캔본 판정
- **저장:** Material(pages, 원본 파일) / LectureSession(date, …, appliedAt 없음)
- **화면:** 보관함 목록, 🪄 배지(반영 대기 수), 홈 카드의 "🪄 수업 기록 N건 보충 업그레이드"

### 1. 🦴 뼈대 생성 (🪄 → 뼈대 생성)
- **입력:** 보관함에서 쓸 강의노트 고르기, (선택) 단원마다 문제 수
- **처리:** 프롬프트 = 쪽별 글자(최대 6만 자) + 지금 목차(번호) + 출력 형식 지시. 스캔본이면 원본 PDF를 자동으로 내려받아 AI에 첨부하게 안내
- **AI 답 → 저장:** 노드(장·절·단원) + bridge·concept 첫 버전(source=skeleton) + 빈 그림 자리(Asset) + 문제
- **화면:** 목차, 개념 Box 위 점선 칸 "‘…(7p)’ 캡처를 Ctrl+V"

### 2. 🪄 설명 보충 (🪄 → 설명 보충)
- **입력:** 반영할 날짜 기록 고르기(기본은 가장 오래된 대기 기록)
- **처리:** 프롬프트 = 전체 목차 + 단원별 요약·개념 + 그날 전사본·메모 + 보강 지시("관련 단원을 찾아 교수님 강조점·예시를 반영해 BRIDGE·CONCEPT를 업그레이드")
- **AI 답 → 저장:** 바뀐 단원만 새 버전(source=lecture, 이전 버전은 기록에 남음), 그날 기록 appliedAt = 반영 완료. 되돌리면 다시 대기
- **화면:** 보강된 개념(==형광펜==), 🕘 버전 기록에서 예전 버전으로 되돌리기

### 3. 문제 도전 (3열 [문제 도전] 또는 개념 Box의 [문제])
- 먼저 **"어떻게 풀까요?"** 화면이 나온다.
  - **풀기:** ✍️ 안 푼 / ❗ 틀린 다시 / ⭐ 별표 / 🔁 전부 (개수 표시, 추천 하나 강조)
  - **⚔️ 새 문제 만들기:**
    - ⚡ 미생성 단원만 채우기: 문제가 0개인 단원만 프롬프트에 담는다
    - ➕ 기존 문제 피해서 추가: 기존 지문 목록을 넣어 중복을 막고, 결과는 뒤에 더한다
    - 🔄 새로 덮어쓰기: 범위의 기존 문제를 숨기고(retired) 새 문제로 바꾼다. 되돌리면 복구된다
  - 프롬프트에는 범위의 단원 요약·개념과 원초 자료 글자(최대 3만 자)가 함께 들어간다.
- **풀이 화면:** 다가오는 시험이 오픈북이면 개념 옆(3열)에, 클로즈북·미정이면 시험지(2열 전체)로 나온다. 선지별 해설과 내 오답 메모는 채점 직후에 함께 열리고, 문제마다 연습장이 있다(저장 안 함, 다시 풀면 비움).
- **저장:** QuizAttempt(시도마다 1줄), QuizUserState(별표·메모)

### 공통: AI 왕복
`프롬프트 복사` → 🔗 ChatGPT·Claude·Gemini 바로가기 → AI 답 `Ctrl+V` 또는 `.txt` 끌어놓기 → 즉시 해석(틀리면 "N번째 줄: 이유") → **[✨ 구조에 맞춰 반영하기]** → 반영 → 되돌리기

### 학습 화면에서 직접 하는 일
- **2열 편집:** 설명·개념 Box·단원 제목 고치기(새 버전 user-edit), 그림 빼기, 버전 기록 보기·되돌리기(restore)
- **그림:** 개념 Box·포스트잇 아무 데나 누르고 캡처 `Ctrl+V` → Asset 추가 + mediaKeys에 더함
- **포스트잇:** 단원(개념 Box)과 1:1, 한 장씩 넘기기 / 모두 펼치기
- **TTS:** 브릿지만 이어 읽기(개념 Box는 건너뜀)

---

## 5. AI 출력 형식 (구분자 텍스트, JSON 아님)

```
===NODE: 1.1 | 세포막===
[SUMMARY] 세포막의 구조와 기능
===NODE: 1.1.1 | 인지질 이중층===
[SUMMARY] 세포막의 기본 뼈대를 이루는 이중 기름막 구조
[IMAGE_SLOT: fig_1 | 세포막 인지질 이중층 단면도 (강의노트 3p)]
[BRIDGE]
구어체 설명…
[CONCEPT]
- 개조식 요약…
[QUIZ: 5지선다]
Q: 지문
IMAGE_REF: fig_1
1) 선지 | 그 선지의 해설
2) 선지 | 해설
3) …
4) …
5) …
ANSWER: 2
EXPLANATION: 전체 해설(선택)
[QUIZ: OX]
Q: …
ANSWER: X
[QUIZ: 단답]
Q: …
ANSWER: 정답 | 다른 정답
```

**규칙**
- **번호가 열쇠:** 목차에 같은 번호가 있으면 그 노드를 고치고(새 버전), 없으면 만든다. 상위 번호가 없으면 번호만으로 자동 생성하고 경고한다.
- **단원:** 내용(BRIDGE·CONCEPT·QUIZ·IMAGE_SLOT)이 있는 노드가 단원이고, 단원 아래에는 노드를 둘 수 없다.
- **고칠 칸만:** 기존 단원은 온 칸만 바꾼다. BRIDGE만 오면 BRIDGE만 새 버전이 되고, 기존 그림(mediaKeys)은 유지된다.
- **그림 자리:** `fig_1` 같은 키는 과목 안에서 겹치지 않게 앱이 바꾼다. IMAGE_REF는 같은 답 안의 그림 자리를 가리킨다.
- **검사:** 선지 개수(5지 5개, 3지 3개, OX 2개), 정답 번호 범위, 같은 번호 중복, 묶음 노드에 내용 달기, 이미 있는 문제와 같은 문제(제외)를 확인한다.

---

## 6. 화면 구조 (현재)

- **홈:**
  - 1열: 내 과목
  - 가운데: 🔴 LIVE 배너(시간표 기준, 진도 단원으로 이동 + 🎙 오늘 수업 기록) + 과목 카드별 원클릭 단축키(🪄 보충 대기 / ❗ 오답 / ✍️ 안 푼 문제 / 🧩 문제 없는 단원)
  - 오른쪽 위: 자료 관리 · 전체 학습 통계
- **과목 화면** (모드 전환 없음):
  - 1열: 목차 + 숙련도 링, 맨 아래 **🪄 마술봉 하나** → 📦 자료 보관함 · 🦴 뼈대 생성 · 🪄 설명 보충
  - 2열: 브릿지 ↔ 개념 Box가 이어지는 한 흐름
  - 3열: 포스트잇 스택 ↔ [문제 도전] 패널

---

## 7. 열린 질문 (기획 결정 필요)

1. **로그인:** 지금은 익명 로그인이라 기기마다 다른 계정이다. 이메일·구글 로그인과 기기 간 동기화를 언제 넣을지.
2. **공개 과목 Fork:** 데이터는 준비돼 있다(visibility, forkedFromSubjectId). 공유·복제 화면을 넣을지.
3. **원초 자료 ↔ 단원 연결:** 지금은 자료와 단원의 연결을 저장하지 않는다. ⚔️ 문제 생성 때는 자료 전체(앞 3만 자)를 넣는다. 단원마다 "출처 쪽"을 저장할지.
4. **연습장 저장:** 지금은 저장하지 않고 다시 풀면 비운다. 시도 기록에 붙여 남길지.
5. **수업 기록 ↔ 범위:** 🪄 보충은 AI가 전체 목차에서 관련 단원을 찾는다. 사용자가 범위를 직접 지정하는 옵션이 필요한지.
6. **문제 덮어쓰기:** 지금은 기존 문제를 숨기기만 한다(풀이 기록 보존). 완전 삭제 옵션이 필요한지.
