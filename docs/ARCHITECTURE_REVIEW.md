# 아키텍처 검토 v0 → v1 제안

- 작성: Claude (수석 아키텍트), 2026-11-09
- 대상: `gemini-code-1794195325327.md`의 기획과 스키마 초안 (= `src/types/schema.ts` v0)
- 비교 기준: 사용자가 이미 확정한 `ajou-bio-demo/docs/data-spec.md` v1
- 상태: **확정** (2026-11-09). 결정은 §7, 확정 스키마는 [`src/types/schema.ts`](../src/types/schema.ts) v1, 작업 분해는 [`WORKPLAN.md`](WORKPLAN.md)

---

## 0. 총평

**유지해야 할 좋은 결정**

| 결정 | 왜 좋은가 |
|---|---|
| 끝단(Leaf)에만 콘텐츠를 붙이고, 생성 시 상위 목차와 1줄 요약을 주입 | 재사용성과 맥락을 같이 잡는다. 프롬프트 크기도 목차+요약 수준이라 작다 |
| 클립보드 왕복(BYO-AI) | 서버 비용 0, API 키 관리 0. 1인 개발 서비스의 생존 조건에 맞다 |
| `RichContentBlock` 하나로 브릿지/개념/포스트잇 통합 | 뷰어·에디터·저장 로직이 하나로 끝난다 |
| 문제 1층 구조(OX/3지/5지), 제출 전 해설 숨김 | 단순하고 학습 효과가 분명하다 |
| 포스트잇을 본문에 합치지 않고 보존 | 사용자의 질문 흔적이 AI 업그레이드에 지워지지 않는다 |

**하지만 그대로 구현하면 깨지는 곳이 있다.** 가장 큰 세 가지:

1. **위치 기반 id(`"1-1-1"`) + 트리 자동 병합** → 두 번째 강의노트를 넣는 순간 기존 포스트잇·문제·풀이 기록이 엉뚱한 Box에 붙는다. (R1~R3)
2. **콘텐츠 안에 사용자 기록(`userRecord`, `isBookmarked`)을 넣음 + Fork 공유** → 두 사람이 같은 문제를 보면 기록이 섞인다. 최신값만 저장해서 통계 ③④도 계산할 수 없다. (R5, R10)
3. **AI 업그레이드가 새 버전을 만들 때 사용자가 단권화한 수정을 모름** → 업그레이드 한 번에 내 편집이 사라진다. (R6)

세 가지 모두 `ajou-bio-demo/docs/data-spec.md` v1에서 사용자가 이미 해결해 둔 원칙(불변 id, 콘텐츠/기록 분리, 풀이 이력 append-only)을 Gemini 초안이 되돌린 결과다. **v1 원칙을 유지하는 쪽을 권한다.**

범위 문제도 솔직히 적는다. 이 기획은 캘린더, 녹음 알림, 버전 관리, 형광펜, Fork 마켓, TTS, 뷰 2종, 통계 4종을 한 번에 담고 있다. 기존 `PLAN.md`의 "단순하게 유지한다", "로그인·서버·DB는 아직", "메모와 형광펜 제외"와 정면으로 다르다. 방향 전환 자체는 괜찮지만 **순서를 잘라야** 시험 기간 전에 쓸 수 있는 것이 나온다. (R15)

---

## 1. 치명적 — 프로토타입 전에 고쳐야 함

### R1. id는 위치가 아니라 앱이 발급하는 불변 값이어야 한다

| | 내용 |
|---|---|
| 현재 | `TreeNode.id = "1-1-1"`, `AtomicBox.boxId = TreeNode.id` |
| 문제 | 2주차 노트에서 1장과 2장 사이에 새 절이 들어오면 번호가 밀린다. id가 바뀌면 포스트잇·문제·풀이 기록이 다른 Box에 붙거나 고아가 된다. id를 바꾸지 않으면 id와 라벨이 어긋나 더 헷갈린다 |
| 제안 | 모든 id는 앱이 발급하는 UUID. 번호는 `label`에만 쓴다. AI는 새 노드에 `tempId`("new_1")만 붙이고, 앱이 저장할 때 UUID로 바꾼다 |
| 근거 | data-spec v1 원칙 2·3과 같다. Postgres FK도 불변 키가 전제다 |

### R2. "자식이 없으면 Box"를 추론하지 말고 `kind`로 명시한다

| | 내용 |
|---|---|
| 현재 | `children: []` 이면 끝단 → AtomicBox |
| 문제 | 병합 중 기존 끝단 아래에 하위 항목이 생기면, 그 노드는 더 이상 끝단이 아니다. 이미 달린 브릿지·개념·포스트잇·문제가 "끝단에만 귀속" 규칙을 어긴 채 붕 뜬다 |
| 제안 | `kind: 'chapter' \| 'section' \| 'subsection' \| 'unit'`을 유지(기존 코드와 같음). **`unit`만 콘텐츠를 갖고 자식을 가질 수 없다.** 병합 검증기가 "unit 아래 추가"를 거부하고, 꼭 필요하면 앱이 `unit`을 `section`으로 바꾸고 기존 콘텐츠를 새 첫 자식 `unit`("개요")으로 옮기는 **명시적 분할**을 한다 |
| 근거 | 기존 `TreeNode`에 `kind`가 이미 있고, PLAN 규칙 5 "본문 모양은 위치가 아니라 kind로 정한다"와 같다 |

### R3. 트리 병합은 AI가 전체 트리를 다시 쓰지 말고 "추가 diff"만 낸다

| | 내용 |
|---|---|
| 현재 | `UPSERT_SKELETON.mergedTree: TreeNode[]` — AI가 병합된 전체 트리를 출력 |
| 문제 | LLM은 긴 트리를 다시 쓸 때 노드를 빠뜨리거나 라벨을 살짝 바꾼다. 그대로 덮어쓰면 기존 노드가 조용히 삭제된다. 13장짜리 교재면 출력이 잘려 붙여넣기 자체가 실패한다 |
| 제안 | `addNodes: [{ tempId, parentRef, afterRef, kind, label, oneLineSummary }]` — **추가만** 허용. `parentRef`는 기존 UUID 또는 같은 응답의 `tempId`. 기존 노드의 삭제·이동·이름 변경은 AI가 못 하고 사용자가 1열에서 직접 한다. 1줄 요약 수정만 `updateSummaries`로 허용 |
| 근거 | 병합 로직이 앱 안에서 결정적으로 돌고, 검증이 쉽다("parentRef가 존재하는가, unit 아래가 아닌가"). 응답 크기도 새 단원만큼만 |

### R5. 소유·공유 모델을 먼저 정해야 Fork가 성립한다

| | 내용 |
|---|---|
| 현재 | `Subject`에 소유자가 없음. `ConceptVersion`에만 `authorId`·`forkCount`. "다른 유저 요약본을 같은 Box에서 보고 Fork" |
| 문제 | 사용자마다 자기 강의노트로 `UPSERT_SKELETON`을 돌리면 **트리가 사람마다 다르다.** 내 "1.1.1 인지질 이중층"과 친구의 같은 단원은 서로 다른 노드라서 "이 Box의 다른 사람 요약"을 찾을 방법이 없다. 같은 Box를 공유하려면 반 단위의 **공용 트리**가 필요하고, 그러면 누가 뼈대를 만들고 고치는지, 권한, 충돌까지 따라온다 |
| 제안 (권장 A) | **개인 노트북 모델.** 과목은 한 사람 소유. 공유는 "과목 노트북 전체를 공개 → 다른 사람이 통째로 Fork(복사)". Fork 순위는 과목 단위 인용수. Box 단위 비교는 하지 않는다 |
| 대안 B | **공용 강의 공간.** `course`(예: 2026-2 생명과학 김교수반)가 공용 트리를 갖고, 사용자는 노드마다 자기 레이어(개념 리비전·포스트잇)를 얹는다. Box 단위 "다른 사람 요약 보기"가 가능하지만 뼈대 편집 권한·병합 충돌을 풀어야 한다 |
| 비교 | A는 MVP에서 공유 코드를 0으로 미룰 수 있고 나중에 B로 갈 길도 막지 않는다(`forked_from` 링크가 남음). B는 제품 차별점이 크지만 구현량이 2배 이상이다. **MVP는 A, 친구들과 실제로 쓰며 수요가 확인되면 B** |

### R6. 버전 관리: AI 업그레이드가 내 단권화를 지우지 않게, 형광펜이 버전마다 깨지지 않게

| | 내용 |
|---|---|
| 현재 | `bridgeVersions[]`, `conceptVersions[]` 배열에 스냅샷 누적. 형광펜은 `targetBlockId + {start, end}` 오프셋 |
| 문제 1 | 사용자가 개념 Box를 직접 고친 뒤 `UPGRADE_FROM_LECTURE`를 돌리면, AI는 사용자의 수정본을 보지 못한 채 새 버전을 만든다 → 최신 버전이 AI 버전이 되고 내 편집은 과거 버전으로 묻힌다 |
| 문제 2 | 형광펜 오프셋은 글자가 한 글자만 바뀌어도 어긋난다. 어느 버전의 블록 id를 가리키는지도 불분명하다 |
| 문제 3 | "모든 수정은 스냅샷"을 키 입력마다 하면 리비전이 수천 개 쌓인다 |
| 제안 | ① 블록(`content_blocks`)과 리비전(`block_revisions`)을 나누고 블록이 `current_revision_id`를 가리킨다. ② **업그레이드 프롬프트에는 항상 현재 리비전(사용자 편집 포함)을 넣고** "사용자 표시(형광펜, 직접 수정)를 보존하며 보강하라"고 지시한다. 앱은 요청 시점의 `baseRevisionId`를 기억했다가, 붙여넣기 시점에 현재 리비전과 다르면 경고한다. ③ **형광펜은 마크다운 안에 `==텍스트==`로 저장**한다. 편집·버전·Fork와 함께 자연스럽게 따라가고, TTS는 기호만 지우고 읽는다. ④ 사용자 편집 리비전은 편집 종료(blur) 또는 30초 디바운스에 한 번 |
| 비교 | 오프셋 방식은 "누가 칠했는지" 분리가 장점이지만, R5-A(개인 노트북)에서는 칠하는 사람이 소유자 한 명이라 그 장점이 없다 |

### R10. 콘텐츠와 사용자 기록을 분리하고, 풀이는 이력으로 쌓는다

| | 내용 |
|---|---|
| 현재 | `QuizItem.userRecord`(최신 1개), `isBookmarked`가 문제 안에 있음 |
| 문제 1 | Fork하면 남의 풀이 기록과 별표가 같이 복사된다. 공유 모델 B에선 한 문제에 기록이 하나뿐이다 |
| 문제 2 | 최신값만 있으면 **통계 ③ 날짜별 정답률 성장과 ④ 히트맵을 계산할 수 없다.** "오답이 해결됐다가 다시 틀림"도 표현 못 한다 |
| 제안 | `quiz_attempts`(풀 때마다 1행 추가, 수정 없음) + `quiz_user_state`(별표, 오답 메모). 숙련도·오답노트·통계는 전부 attempts에서 **계산**한다 |
| 근거 | data-spec v1 §4와 같다. DB에선 `(user_id, quiz_id, at)` 인덱스 하나로 모든 통계가 나온다 |

---

## 2. 중요 — 구현 단계에서 고칠 것

### R7. 이미지 파이프라인이 비어 있다 → 확정: "AI가 위치를 찾고, 브라우저가 자른다"

- **문제:** 사용자 AI는 클립보드로 이미지를 돌려줄 수 없다. "교재에서 추출한 원본 이미지"를 누가 언제 자르는지 정의가 없었다.
- **검토한 방법**

  | 방법 | 장점 | 단점 |
  |---|---|---|
  | pdf.js로 PDF 안에 박힌 이미지 객체를 직접 뽑기 | 완전 자동 | 강의 슬라이드의 도해는 벡터 도형·글자·여러 이미지 조각의 조합이라 "그림 한 장"으로 안 뽑히는 경우가 많다. 로고·배경까지 섞여 나온다 |
  | 사용자가 페이지에서 직접 드래그로 자르기 | 정확 | 그림이 수십 개면 노동 |
  | **사용자 AI에게 PDF를 같이 첨부하고, 그림의 쪽과 영역(bbox)을 답하게 한 뒤 브라우저가 자르기** | 뼈대 생성과 같은 한 번의 왕복으로 끝난다. 서버 비용 0. AI가 그림의 의미(캡션)와 어느 Box에 쓸지도 같이 정한다 | AI마다 bbox 정확도가 다르다(Gemini가 비교적 정확) |

- **확정 (위 셋을 합친 방식)**
  1. 사용자가 PDF를 앱에 고르면 **브라우저에서 `pdfjs-dist`가 페이지를 이미지로 렌더링**한다(React 전용 기능이 아니라 Mozilla의 PDF 라이브러리. React 안에서 쓴다). 원본 PDF는 서버에 올리지 않는다.
  2. 같은 PDF를 사용자가 자기 AI에 첨부하고, 사이트가 복사해 준 `UPSERT_SKELETON` 프롬프트를 붙인다. AI는 목차·브릿지·개념과 함께 `figures: [{ key, page, bbox, caption }]`를 답한다.
  3. 앱이 렌더링된 페이지에서 bbox대로 잘라 webp로 만든다. 확인 화면에서 영역을 드래그로 고칠 수 있다. bbox가 없거나 이상하면 **페이지 전체**를 그림으로 쓴다(실패해도 학습은 된다).
  4. 사용자는 언제든 페이지에서 직접 잘라 그림을 추가할 수 있다(`user_N`).
  5. 잘라 낸 그림만 Storage에 올린다. PPTX는 PDF로 저장해서 쓴다.

- `assetKey: "fig_1"`은 강의노트마다 겹친다 → 과목 안에서 고유한 키(`unique(subject_id, key)`). 응답 안의 키가 겹치면 앱이 바꾼다.
- `assetKey: "fig_1"`은 강의노트마다 겹친다 → 과목 안에서 고유한 키(`unique(subject_id, key)`).
- `url` 저장 금지 → Supabase Storage는 비공개 버킷 + 서명 URL(만료됨)이므로 **`storage_path`만 저장**하고 URL은 렌더링 때 만든다.
- `{{fig_1}}` 대신 data-spec v1의 표준 문법 `![설명](fig:fig_1)` → 일반 마크다운 렌더러가 그대로 처리하고 `alt`가 강제된다.
- 마크다운만 받고 HTML은 렌더링하지 않는다(붙여넣기 콘텐츠의 XSS 방지, data-spec 원칙 6).

### R8. 붙여넣기 프로토콜을 단단하게

- **잘못된 곳에 붙여넣기 방지:** 프롬프트마다 `requestId`(짧은 nonce)를 넣고 응답에 그대로 돌려받는다. 앱은 대기 중인 요청(`action`, 대상 노드, `baseRevisionId`)을 기억하고 맞는 요청에만 매핑한다. 다른 과목 탭에 붙여넣거나 이틀 전 응답을 붙여도 막힌다.
- **포스트잇 보충 액션 → 확정: 만들지 않는다.** 기획의 `[💬 이 질문으로 보충하기]`는 "포스트잇 내용을 AI에 보내 2열 설명을 고친다"는 뜻이었는데, 이를 위한 페이로드가 없었다. 사용자 결정에 따라 **포스트잇은 자유롭게 쓰는 공간**으로만 두고, 2열 업그레이드는 **수업 전사본(`UPGRADE_FROM_LECTURE`)으로만** 한다. 2열 설명이 마음에 안 들면 사용자가 직접 고친다. AI 액션이 3개로 줄어 프롬프트·검증·테스트도 그만큼 줄었다.
- **런타임 검증:** TS 타입은 실행 중 검증을 안 한다 → `zod` 스키마 하나에서 TS 타입과 검증기를 같이 만든다. 같은 zod 스키마를 JSON Schema로 바꿔 프롬프트에 넣으면 프롬프트·검증·타입이 한 곳에서 관리된다.
- **AI 응답의 현실:** ```` ```json ```` 펜스, 앞뒤 잡담, 끝 쉼표가 섞여 온다 → 첫 `{`부터 짝 맞는 `}`까지 추출하는 관대한 파서 + 실패 시 "어느 칸이 틀렸는지" 사람 말로 보여 주기.
- **출력 길이 한도:** 큰 범위는 응답이 잘린다 → 프롬프트 빌더가 범위를 장 단위로 쪼개 "1/3, 2/3…" 여러 번 왕복하게 한다.
- **실행 취소:** 적용할 때마다 `ai_apply_jobs`에 무엇을 만들었는지 남겨 한 번에 되돌린다.

### R9. 수업 기록 업그레이드의 범위 문제

- AI가 "알맞은 Box를 스스로 찾아" 업그레이드하려면 프롬프트에 **모든 Box의 현재 본문**이 들어가야 한다(R6 ②). 과목 전체면 수만 자다.
  → 제안: 업그레이드 버튼을 누르면 **"오늘 배운 범위"를 1열 트리에서 고르게** 한다(기본값: 직전 수업에 업그레이드한 다음 단원). 프롬프트에는 그 범위의 Box 본문만 넣는다. 기존 TableOfContents의 "노드 선택 = 하위 전체 범위" 기능을 그대로 쓴다.
- `isAppliedToBoxes: boolean` → `appliedAt` + 적용 작업(`ai_apply_jobs`) 링크. 한 기록을 두 번 나눠 적용하는 경우도 표현된다.
- 하루 2교시(같은 과목 두 번) → `(subject, date)`를 유일키로 두지 않는다.
- 전사본은 **항상 비공개.** Fork·공개 대상에서 제외한다(교수 발화 녹음 공유는 학칙·저작권 문제가 될 수 있음).

### R11. 문제 모델

- **5지선다는 여러 Box를 덮는다.** "1문항에 세부 개념 5개"면 대부분 서로 다른 끝단이다. `boxId` 하나면 숙련도 배지가 한 Box에만 반영된다 → `nodeId`(대표 unit) + `coveredNodeIds[]`. 배지는 덮는 Box 모두에 계산한다.
- **숙련도 공식의 모호함:** `맞힌/전체`에서 미풀이와 오답이 같은 "안 맞힘"이 된다. `⚠️ 75%`가 "1개 틀림"인지 "1개 안 풂"인지 모른다 → 각 문제의 **최근 시도 결과** 기준으로 정답/오답/미풀이 3상태를 두고, 경고색은 "오답이 있을 때"만, 미풀이만 남았으면 중립색. 상위 노드 배지는 하위 합산으로 계산.
- **enum 값:** `'3지선다'` 같은 한글 리터럴은 DB·URL·코드에서 불편 → `'ox' | 'mc3' | 'mc5'` + 화면 라벨 매핑. OX도 `choices: ["O","X"]`로 통일하면 채점 로직이 하나다.
- **실제 족보(`past-exam`)는 단답·서술이 섞여 있다.** 3형식만 허용하면 기출을 넣을 수 없다 → `short`(인정 답 목록) 하나 정도는 열어 두거나, 기출은 "이미지 + 자기 채점"으로 받는다. (결정 D5)
- **중복 제외 생성:** 프롬프트에 범위 내 기존 문제 지문을 넣고, 앱에서도 정규화 지문 해시로 한 번 더 거른다.
- **전체 해설 칸 추가:** 선지별 해설만 있으면 OX에서 어색하다 → 선택 `explanation`.
- **계산 연습장 `scratchpadLogs: string[]`:** "백지 상태로 토글"이면 저장할 이유가 없고, 손글씨면 문자열이 아니다 → MVP는 저장하지 않는다. (결정 D6)
- **수정·삭제:** 풀이 기록이 있는 문제를 지우면 통계가 흔들린다 → `retired: true`(data-spec 원칙 4).

### R12. 시험과 시간표

- 한 과목에 중간·기말이 있고 범위·방식이 다를 수 있다 → `Subject.examType/examDate` 대신 `exams[]`(이름, 날짜, 장소, 방식, 범위 노드). data-spec v1 §4 `exams`와 같다.
- 오픈북/암기형 풀이 레이아웃은 **기본값**으로만 쓰고 풀이 화면에서 바꿀 수 있게 한다. `undecided`의 기본값은 암기형(더 엄격한 쪽).
- 시간표에 학기 시작·종료일이 없으면 방학에도 알림이 뜬다 → `termStart`, `termEnd`.

---

## 3. UX·운영 — 기대치를 맞출 것

### R13. 녹음 알림의 웹 한계
- 브라우저는 탭이 닫혀 있으면 배너·Alert를 띄울 수 없다. 백그라운드 알림은 서비스워커 + Web Push + 서버 스케줄러(Supabase Edge Function)가 필요하고, iOS는 홈 화면에 설치한 PWA에서만 된다.
- 녹음은 앱이 하지 않고(전사본을 붙여넣는 구조) 휴대폰 녹음/클로바노트 등을 쓰는 전제로 보인다.
- **제안:** MVP는 "앱이 열려 있을 때만 배너/Alert". 푸시는 PWA 단계로 미룬다. 앱 내 녹음은 범위 밖. (결정 D7)

### R14. TTS
- 브라우저 Web Speech API로 충분(비용 0). 한국어 음성 품질은 기기마다 다르다.
- 브릿지에는 LaTeX·표·코드블록을 쓰지 말라고 프롬프트 규칙에 넣는다. 수식은 개념 Box에만.
- 앞 Box가 업그레이드되면 뒤 Box 브릿지의 "앞에서 본 것처럼…" 연결 문장이 낡을 수 있다. 감수하되, 업그레이드 프롬프트에 이웃 Box의 1줄 요약을 넣어 완화한다.

### R15. 범위 자르기 — 마일스톤 제안

| 순서 | 묶음 | 끝난 기준 |
|---:|---|---|
| M1 | Supabase(익명 로그인) + 과목 + 트리 + `UPSERT_SKELETON` 왕복 + 2열 읽기 | 강의노트 1개로 뼈대와 브릿지/개념을 만들어 읽는다. 두 번째 노트로 병합해도 기존 Box가 그대로다 |
| M2 | `APPEND_QUIZZES` + 풀이(오픈북/암기형) + attempts + 숙련도 배지 + 오답/별표 필터 | 한 단원 문제를 풀고 새로고침해도 기록과 배지가 남는다 |
| M3 | 포스트잇(자유 공간) + 직접 편집·리비전 + 형광펜 | 편집하고 새로고침해도 남고, 예전 버전으로 되돌릴 수 있다 |
| M4 | 캘린더 수업 기록 + `UPGRADE_FROM_LECTURE` | 전사본으로 범위 내 Box가 업그레이드되고 되돌릴 수 있다 |
| M5 | 통계 탭 4종, TTS, Stepped 뷰 | 차트 4개가 attempts로 그려진다 |
| 나중 | 공개·Fork, 푸시 알림, PWA, 공용 강의 공간(R5-B) | — |

M2를 M3·M4보다 앞에 둔 이유: 뼈대만 있어도 문제를 만들 수 있고, 시험 대비 가치가 가장 크다. 기존 PLAN의 "자르지 않는 것: OX·객관식, 오답노트, 재도전"과도 같다.

---

## 4. 기존 코드에 대한 제안

- **`TableOfContents.tsx`는 그대로 살린다.** 재귀 구조, `openIds`, "노드 선택 = 하위 전체 범위"가 문제 생성 범위·업그레이드 범위 선택에 바로 쓰인다. 바꿀 것: ① DB에서 평평한 `nodes` 행을 받아 `buildTree()`로 중첩 구조를 만든 뒤 넘긴다(컴포넌트는 지금처럼 중첩 트리를 받음). ② 행 오른쪽에 배지 슬롯(`renderBadge?: (node) => ReactNode`)을 받아 숙련도 계산을 컴포넌트 밖에 둔다. ③ `onClick` 붙은 `<span>` → `<button>`(키보드 접근성).
- **`SubjectPicker.tsx`:** "챕터 없으면 비활성"은 새 기획과 반대다(빈 과목에 들어가야 뼈대를 만든다). 비활성 대신 "뼈대 없음" 표시 + 과목 추가 카드.
- **`SubjectHeader.tsx`:** 그대로. `[+ 새 강의노트 추가]`와 상단 탭(학습/문제/통계)은 형제 컴포넌트로 둔다.
- **상태 원칙 유지:** App이 기억하는 값은 `subjectId`, `selected`, `openIds` + 서버 데이터 캐시. 서버 데이터는 TanStack Query로 받아 캐시하고, 숙련도·오답노트·범위는 계산한다. 전역 상태 라이브러리는 필요해질 때까지 쓰지 않는다.
- **레포:** `WingWing-web`을 새로 만들고(git init) 세 컴포넌트와 `tree.ts`를 이식, `ajou-bio-demo`의 생명과학 목차 JSON은 시드 데이터로 변환해 넣는 것을 권한다. 기존 레포는 정적 JSON 전제라 Supabase 구조와 맞추려면 어차피 데이터 계층을 다시 짜야 한다. (결정 D8)

---

## 5. 확정 스키마 v1

**[`src/types/schema.ts`](../src/types/schema.ts)가 기준이다.** 이 문서에 사본을 두지 않는다(두 곳에 두면 어긋난다). v0 대비 바뀐 점:

| v0 | v1 | 근거 |
|---|---|---|
| `TreeNode` 중첩, id `"1-1-1"` | `TreeNodeRow`(평평, UUID, `parentId`, `position`, `kind`) + 화면용 `TreeNode` | R1, R2, R4 |
| `AtomicBox`에 모든 배열 | `ContentBlock`(bridge·concept·postit) + `BlockRevision` | R6 |
| `VisualAsset.url`, `{{fig_1}}` | `Asset.storagePath` + `Material` + `bbox`, `![설명](fig:key)` | R7 |
| 문제 안 `userRecord`, `isBookmarked` | `QuizAttempt`(append-only) + `QuizUserState` | R10 |
| `boxId` 하나, `'3지선다'` | `nodeId` + `coveredNodeIds`, `'ox'·'mc3'·'mc5'·'short'` | R11, D5 |
| `Subject.examType/examDate` | `Exam[]` | R12 |
| `mergedTree` 전체 | `addNodes` diff + `figures` + `PromptRequest`/`requestId` | R3, R7, R8 |
| 액션 3개 + (보충 누락) | 액션 3개 확정, 포스트잇 보충 없음 | R8 |
| — | `MasteryStat`(계산값), `AIApplyJob`(되돌리기) | R8, R11 |

## 6. Supabase(PostgreSQL) 테이블 초안

```sql
-- 모든 테이블: id uuid primary key default gen_random_uuid(), created_at timestamptz default now()
subjects        (owner_id uuid → auth.users, name, term_start, term_end, schedule jsonb,
                 visibility text, forked_from_subject_id uuid → subjects)
exams           (subject_id → subjects on delete cascade, name, date, location, exam_type, scope_node_ids uuid[])
nodes           (subject_id → subjects, parent_id → nodes on delete cascade, position text,
                 kind text check (kind in ('chapter','section','subsection','unit')),
                 label, one_line_summary)
                 -- index (subject_id, parent_id, position)
                 -- trigger: parent.kind = 'unit' 이면 거부
materials       (subject_id, name, kind, page_count)                    -- 원본 PDF는 올리지 않음
assets          (subject_id, key, storage_path, caption, material_id → materials, page, bbox jsonb)
                 unique (subject_id, key)
content_blocks  (node_id → nodes on delete cascade, kind, position, current_revision_id → block_revisions)
block_revisions (block_id → content_blocks on delete cascade, markdown, media_keys text[],
                 source, base_revision_id, apply_job_id, created_by)
lecture_sessions(subject_id, date, live_scratchpad, transcript_text, applied_at)
quizzes         (subject_id, node_id → nodes, format, source, past_exam_label, question, asset_key,
                 choices jsonb, answer_index, explanation, content_hash, retired bool)
quiz_nodes      (quiz_id, node_id)  primary key (quiz_id, node_id)      -- coveredNodeIds
quiz_attempts   (user_id, quiz_id, selected_choice, is_correct, at, content_hash)
                 -- index (user_id, at), (user_id, quiz_id, at desc)
quiz_user_state (user_id, quiz_id, bookmarked, feedback_memo)          primary key (user_id, quiz_id)
ai_apply_jobs   (subject_id, action, request_id, payload jsonb, created_ids jsonb, applied_at, undone_at)
```

- **트리 조회:** 과목 하나의 노드는 수백 개 수준 → `select * from nodes where subject_id = $1` 한 번 받고 클라이언트에서 조립. 재귀 CTE나 `ltree`는 필요 없다.
- **순서:** 정수 `order` 대신 fractional index 문자열 → 중간 삽입 시 형제 전체를 다시 쓰지 않는다.
- **RLS:** 모든 콘텐츠 테이블은 `subjects.owner_id = auth.uid()`(공개 과목은 select만 허용). 기록 테이블은 `user_id = auth.uid()`. 전사본은 공개 과목이어도 소유자만.
- **jsonb를 쓰는 곳:** `choices`(항상 함께 읽고 따로 검색 안 함), `schedule`, `ai_apply_jobs.payload`. 따로 조회·조인하는 것은 테이블로.
- **적용은 한 트랜잭션:** 페이로드 하나 = Postgres 함수(`rpc apply_payload`) 한 번. 중간 실패 시 반쯤 적용된 트리가 남지 않는다.
- **Fork(R5-A):** `fork_subject(src)` 함수가 nodes·blocks·현재 리비전·assets·quizzes를 새 UUID로 복사(기록·전사본 제외). 인용수는 `count(*) where forked_from_subject_id = src`.
- **로그인:** Supabase 익명 로그인으로 가입 없이 시작 → 나중에 이메일/구글 계정 연결.

---

## 7. 확정한 결정 (2026-11-09)

| # | 결정 | 확정 | 결정자 |
|---|---|---|---|
| D1 | 소유·공유 모델 | **A. 개인 노트북 + 과목 통째 Fork.** Box 단위 비교 없음. 공용 트리(B)는 실사용 후 재검토 | Lead (사용자 위임) |
| D2 | MVP 범위 | **M1→M2 먼저**, 이후 R15 순서. 작업 분해는 `WORKPLAN.md` | 사용자 승인 |
| D3 | 형광펜 저장 | **마크다운 인라인 `==텍스트==`** | Lead (사용자 위임) |
| D4 | AI 업그레이드와 내 편집 | **현재 리비전(내 편집 포함)을 프롬프트에 넣고 보강.** 이전 버전 복원 가능 | Lead (사용자 위임) |
| D5 | 기출 단답 | **`short` 추가, 정답을 보고 자기 채점** | Lead (사용자 위임) |
| D6 | 계산 연습장 | **저장 안 함 (열 때마다 백지)** | Lead (사용자 위임) |
| D7 | 녹음·알림 | **앱 내 녹음 없음. 알림은 앱이 열려 있을 때만** | Lead (사용자 위임) |
| D8 | 레포 | **`WingWing-web` 새로 시작 + `ajou-bio-demo` 컴포넌트 이식** | Lead (사용자 위임) |
| D9 | 그림 추출 | **AI가 쪽+bbox를 답하고 브라우저(pdf.js)가 자른다.** 실패 시 페이지 전체 | 사용자 + Lead |
| D10 | 포스트잇 | **자유 공간. AI 보충 액션 없음.** 2열 업그레이드는 수업 전사본으로만, 그 외에는 직접 수정 | 사용자 |
| D11 | 분업 | **에이전트별 + 에이전트 안 세션별 분업, Claude가 Lead.** 계약 먼저, 경로 주인 1명 | 사용자 |
