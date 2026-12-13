# 데이터 정의 v1

리뉴얼 1단계 문서다. 사이트, 제작 파이프라인, 검증기는 모두 이 문서를 기준으로 삼는다. 형식을 바꿀 때는 이 문서를 먼저 고치고 `schemaVersion`을 올린다.

## 1. 원칙

1. **데이터를 셋으로 나눈다.** 콘텐츠, 사용자 기록, 검증 결과는 섞지 않는다.
2. **id는 위치와 내용을 담지 않고, 한 번 정하면 바꾸지 않는다.** 순서가 바뀌거나 글을 고쳐도 같은 문제면 같은 id다.
3. **id는 프로그램이 발급한다.** AI가 짓지 않는다.
4. **지우지 않고 은퇴시킨다.** 기록이 남은 문항은 `retired: true`로 표시한다.
5. **계산할 수 있는 값은 저장하지 않는다.** 오답노트와 오늘 할 일은 기록에서 계산한다.
6. **본문은 마크다운만 받는다.** HTML은 받지 않는다. 다른 사람이 올린 자료로 코드가 실행되는 것을 막기 위해서다.
7. **모든 내용에 출처를 남긴다.** 어떤 자료의 어디에서 나왔는지 적는다.

## 2. 폴더

```
subjects/<subjectId>/
├─ subject.json          과목 정보와 자료 목록
├─ toc.json              목차
├─ units/<unitId>.json   학습 단위별 콘텐츠
└─ figures/              그림 파일
```

사용자 기록과 검증 결과는 이 폴더에 넣지 않는다. 목차와 콘텐츠를 나눠서, 목차만 먼저 받고 콘텐츠는 필요할 때 받을 수 있게 한다.

## 3. 콘텐츠

### 3.1 과목 `subject.json`

```json
{
  "schemaVersion": 1,
  "id": "sub_biology",
  "name": "생명과학",
  "order": 1,
  "materials": [
    { "id": "mat_textbook", "name": "교재", "kind": "textbook" },
    { "id": "mat_week07", "name": "7주차 강의", "kind": "recording" },
    { "id": "mat_notes", "name": "노션 필기", "kind": "notes" }
  ]
}
```

`kind`는 `textbook`, `slides`, `recording`, `notes`, `pastExam`, `other` 중 하나다.

### 3.2 목차 `toc.json`

지금 사이트의 트리와 같은 모양이다. 끝 노드 중 콘텐츠가 있는 것이 **학습 단위(unit)**이고, 원래 사이트의 box에 해당한다.

```json
{
  "schemaVersion": 1,
  "chapters": [
    {
      "id": "nod_a1b2c3",
      "kind": "chapter",
      "label": "7장 진화 사상과 소진화",
      "children": [
        { "id": "uni_d4e5f6", "kind": "unit", "label": "자연선택", "children": [] }
      ]
    }
  ]
}
```

`kind`는 `chapter`, `section`, `subsection`, `unit` 중 하나다. 지금의 `item`은 `unit`으로 바꾼다. 번호(`7.1.1`)는 id가 아니라 `label`에만 쓴다.

### 3.3 학습 단위 `units/<unitId>.json`

학습 흐름은 **개념 정리 → 펫쌤 설명 → 예제 → 유제 → 오답노트**다. 오답노트는 콘텐츠가 아니라 기록에서 계산한다. [unit 예시](examples/unit.example.json)를 함께 본다.

| 칸 | 필수 | 내용 |
|---|---|---|
| `schemaVersion`, `id` | 예 | 형식 버전과 단위 id |
| `concept` | 예 | 개념 정리 마크다운 |
| `tutor` | 예 | 펫쌤 설명 |
| `examples` | 예 | 예제 1개 이상. OX만 |
| `practices` | 예 | 유제 1개 이상 |
| `figures` | 아니요 | 그림 파일 목록 `{ id, src, alt }`. 본문과 문항에서 `![설명](fig:id)`로 쓴다. Mermaid와 SVG 코드는 받지 않는다 |
| `sources` | 예 | 이 단위 전체의 출처 |

**펫쌤 설명 `tutor`**

원래의 `s`, `e`, `x`, `c`, `p`, `prof`를 읽을 수 있는 이름으로 바꿨다.

| 칸 | 필수 | 내용 |
|---|---|---|
| `oneLine` | 예 | 한 줄 요약 |
| `easy` | 예 | 쉽게 풀어 쓴 설명 |
| `example` | 예 | 예를 든 설명 |
| `confusion` | 예 | 헷갈리기 쉬운 점 |
| `keyPoint` | 예 | 시험에서 중요한 점 |
| `lecturerNote` | 아니요 | 강의에서 강조한 내용 |

### 3.4 문항

예제는 설명 직후의 빠른 확인용이라 `ox`만 쓴다. 유제는 시험 대비 연습용이라 모든 유형을 쓴다. 공통 칸은 같다.

**모든 문항 공통**

| 칸 | 필수 | 내용 |
|---|---|---|
| `id` | 예 | 고정 id. `qst_`로 시작 |
| `type` | 예 | `ox`, `mc`, `short`, `essay`, `calc` |
| `prompt` | 예 | 문제 글 |
| `explanation` | 예 | 해설 |
| `sources` | 예 | 출처. 1개 이상 |
| `importance` | 아니요 | `normal`, `emphasized`(강의 강조), `pastExam`(기출), `pastVariant`(기출 변형) |
| `pastExamRef` | 아니요 | 기출 위치. 예: `2025 중간 7번` |
| `retired` | 아니요 | 은퇴한 문항이면 `true` |

**유형별 칸**

| `type` | 칸 | 규칙 |
|---|---|---|
| `ox` | `answer` | `"O"` 또는 `"X"` |
| `mc` | `choices`, `answerIndex`, `whyWrong` | 보기 4~5개. `whyWrong`은 보기 수만큼이고 정답 칸만 `null` |
| `short` | `answers`, `match`, `hint` | `answers`는 인정 답 목록. `match`는 `text` 또는 `command`. `hint`는 선택 |
| `essay`, `calc` | `points`, `modelAnswer`, `rubric` | `rubric`은 `{ points, criterion }` 목록. 합이 `points`와 같아야 한다 |

### 3.5 출처

```json
{ "material": "mat_textbook", "page": 149, "time": null, "quote": null }
```

`page`(쪽)와 `time`(`"00:12:30"`) 중 하나 이상을 쓴다. `quote`는 검증에 쓰는 짧은 근거 문장이고, 저작권을 고려해 한 문장 이내로 제한한다.

## 4. 사용자 기록

콘텐츠와 분리해서 저장한다. 처음에는 브라우저에, 로그인을 넣은 뒤에는 서버에 같은 모양으로 저장한다.

```json
{
  "schemaVersion": 1,
  "attempts": [
    {
      "questionId": "qst_11aa22",
      "subjectId": "sub_biology",
      "at": "2026-11-02T14:30:00+09:00",
      "answer": 2,
      "result": "wrong",
      "mode": "practice",
      "contentHash": "4f9a1c"
    }
  ],
  "bookmarks": ["qst_11aa22"],
  "readUnits": [{ "unitId": "uni_d4e5f6", "at": "2026-11-02T14:20:00+09:00" }],
  "exams": [
    { "id": "exm_1", "subjectId": "sub_biology", "name": "기말", "date": "2026-12-15", "scope": ["nod_a1b2c3"] }
  ]
}
```

- **풀 때마다 한 줄씩 추가한다.** 고치지 않는다.
- `result`는 `right`, `wrong`, `unsure` 중 하나다. 서술형과 계산형은 모범답안과 채점 기준을 보고 자기 채점한다.
- `mode`는 `example`, `practice`, `review` 중 하나다.
- `contentHash`는 풀 당시의 문항 지문이다. 나중에 문제가 고쳐졌으면 알려 줄 수 있다.

### 기록에서 계산하는 값

| 값 | 계산 |
|---|---|
| **오답노트** | 문항별 가장 최근 `result`가 `wrong` 또는 `unsure`인 문항 + 책갈피 |
| **오답 해결** | 재도전에서 `right`이면 목록에서 빠진다. 다시 틀리면 다시 들어온다 |
| **진도** | `readUnits`와 `attempts`로 계산 |
| **오늘 할 일** (나중) | 남은 날, 남은 범위, 다시 볼 오답으로 계산 |

은퇴한 문항은 오답노트에 "수정 전 문항"으로 남기고, 개수와 진도에서는 뺀다.

## 5. 검증 결과

콘텐츠에 넣지 않고 `reports/<subjectId>.json`에 따로 쓴다.

```json
{
  "contentHash": "4f9a1c",
  "targetId": "qst_11aa22",
  "status": "needsHuman",
  "stage": "ai",
  "reason": "정답과 해설이 서로 다르다는 의견이 있음",
  "checkedAt": "2026-11-02T15:00:00+09:00"
}
```

`status`는 `pass`, `needsFix`, `needsHuman` 중 하나다. `contentHash`가 같은 대상은 다시 검사하지 않는다.

### 검사 항목

**① 규칙 검사 (비용 없음)**

| 번호 | 검사 |
|---|---|
| R1 | 칸, 값의 종류, 허용 값이 이 문서와 맞다 |
| R2 | 모든 id가 형식에 맞고 과목 안에서 겹치지 않는다 |
| R3 | 이전 버전에 있던 id가 사라지지 않았다. 없앨 때는 `retired` |
| R4 | 목차의 `unit`마다 파일이 있고, 파일마다 목차에 있다 |
| R5 | `answerIndex`가 범위 안에 있고 `whyWrong`의 정답 칸만 `null`이다 |
| R6 | `rubric` 합이 `points`와 같다 |
| R7 | 출처의 `material`이 `subject.json`에 있다 |
| R8 | 본문에 HTML이 없고, 그림이 등록된 파일을 가리키며 `alt`가 있다 |
| R9 | 수식이 렌더링된다 |
| R10 | 오답 풀이가 정답을 드러내지 않는다 (기존 `whycheck` 재사용) |

**② AI 검토 (①을 통과하고 바뀐 것만)**

| 번호 | 검사 |
|---|---|
| A1 | 정답과 해설이 맞고 서로 일치한다 |
| A2 | 내용이 출처로 뒷받침된다 |
| A3 | 문제가 모호하지 않고 정답이 하나로 정해진다 |

**③ 사람 확인**

AI 의견이 갈린 문항과 단원별 무작위 표본을 본다.

## 6. 원래 사이트에서 바뀌는 것

| 항목 | 지금 | 새 형식 | 이유 |
|---|---|---|---|
| id | `b01-02-03-pr04` (위치 포함) | `qst_11aa22` | 순서가 바뀌어도 기록이 유지된다 |
| 문항 칸 이름 | `q`, `a`, `e`, `o` | `prompt`, `answer` 등 | 사람이 읽을 수 있다 |
| 본문 | HTML | 마크다운 | 안전하다 |
| 표시 | 글 속 `⟨★⟩`, `⟨src⟩` | `importance`, `sources` | 프로그램이 검사할 수 있다 |
| 기록 | 문항별 최신 상태 | 풀이 이력 | 오늘 할 일과 복습 계산에 쓴다 |

## 7. 확정한 결정

| 항목 | 결정 |
|---|---|
| 학습 흐름 | 개념 정리를 넣는다 |
| 예제 유형 | OX만 |
| 서술형 채점 | 첫 버전은 자기 채점. AI 채점은 나중에 |
| 그림 | 그림 파일만. 기존 Mermaid와 SVG는 파일로 변환한다 |
| 메모와 형광펜 | 이번 범위에서 제외. 책갈피만 둔다 |
