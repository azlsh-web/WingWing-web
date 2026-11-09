너는 우리 프로젝트의 수석 풀스택 아키텍트(React + TypeScript + Supabase)이자, 멀티 AI 에이전트 협업 환경(Orca 워크플로우)을 총괄 세팅하는 리드 엔지니어다.

현재 나는 3개의 AI 에이전트를 분업시켜 **'대학 학습 및 시험 대비 올인원 플랫폼'**을 개발 중이다.
- **Gemini (PM & 학습 설계자):** 학습법 기반 기획서, 데이터 스키마, 사용자 행동 플로우 및 AI 매핑 규격 설계 (완료)
- **ChatGPT (UX 프로토타이퍼):** 기획서 기반의 화면별 동작 플로우 및 인터랙티브 UI 프로토타입 생성 (예정)
- **Claude (너 - 수석 아키텍트 및 메인 개발자):** Orca 협업 환경 구축, 기획 및 데이터 구조에 대한 아키텍처 검증/비평, 그리고 프로토타입 확정 후 실제 웹사이트 개발 (React + Supabase)

---

### [핵심 협업 원칙]
1. 사용자인 나는 세 에이전트 모두와 직접 대화할 권한이 있으며, 모든 업데이트 사항은 단일 진실 공급원(Single Source of Truth)인 `PROJECT_SPEC.md`, `src/types/schema.ts`, 그리고 에이전트 간 인수인계 문서인 `HANDOFF_LOG.md`에 유기적으로 피드백 및 동기화되어야 한다.
2. 현재 내 프로젝트에 이미 작성되어 있는 기존 컴포넌트(`SubjectPicker.tsx`, `SubjectHeader.tsx`, 그리고 무한 깊이 재귀 트리 구조인 `TableOfContents.tsx`)를 확인하고 이를 존중하되, 만약 전체 시스템 관점에서 더 나은 코드 설계나 아키텍처가 있다면 주저하지 말고 제안해라.
3. 아첨하거나 무조건 동의하지 마라. 아래 정리된 Gemini와의 기획 내용을 면밀히 분석한 뒤, **내가 만들려는 사이트의 목적에 비추어 볼 때 이 설계가 정말 최적이고 최선인지 너의 엔지니어링 관점에서 냉정하게 평가하고 대안을 제시하는 것**이 너의 핵심 임무 중 하나다.

---

### [우리가 정리한 마스터 기획 및 데이터 설계 전체 내용]

#### 1. 사이트의 핵심 철학과 목표
- **목표:** 과목에 구애받지 않고 대학 수업 자료(강의노트 PDF, 교재, 녹음 전사본, 기출 족보, 수업 중 라이브 메모 등)를 트리 구조로 구조화하여, 평소 수업 시간부터 시험 직전 단권화 및 문제 풀이까지 대학 생활의 학습 전체를 책임지는 서비스.
- **개념의 원자화(Atomic Box)와 큰 그림(맥락)의 조화:** 데이터 관리와 재사용성을 위해 모든 학습 데이터(브릿지 설명, 개념 요약, 포스트잇, 문제)는 자식이 없는 **가장 끝단 목차(Leaf Node = Atomic Box)**에만 귀속시킨다. 단, 원자화로 인해 공부할 때 시야가 좁아지고 흐름이 끊기는 딜레마를 막기 위해, AI 생성 및 업그레이드 시 **상위 단원 전체 목차와 각 항목의 1줄 요약(`oneLineSummary`)을 컨텍스트로 함께 주입**하여 앞뒤가 한 호흡으로 이어지는 구어체 '브릿지 설명'을 생성한다.
- **제로(0) 서버 토큰 비용 & 마이크로 인터랙션 매핑:** 공용 API 키 고갈 문제를 막기 위해, 사용자가 생성/업그레이드 버튼을 누르면 **문맥과 JSON 스키마가 포함된 프롬프트가 클립보드에 즉시 자동 복사**되고 그 자리에 작은 복붙 입력창이 열린다. 사용자가 개인 AI(ChatGPT/Claude/Gemini)에서 얻은 결과를 입력창에 붙여넣으면(`onPaste`), 실시간 포맷 검증을 거쳐 **입력창이 파란색 `[✨ 생성하기]` 버튼으로 즉시 변환**되고, 클릭 시 내부 메타데이터(`action`, `boxId` 등)를 기반으로 알맞은 트리 위치와 개념 Box, 문제 배열에 데이터가 따다닥 자동 매핑된다.

#### 2. 공통 콘텐츠 규격 (`RichContentBlock`) 및 시각 자료 최우선 원칙
- **동일 성격 데이터의 단일화:** '개념 Box', '구어체 브릿지', '3열 포스트잇'은 모두 텍스트와 이미지를 함께 다루는 데이터이므로 `RichContentBlock`이라는 동일한 데이터 구조와 뷰어/에디터 컴포넌트로 통합 관리한다.
- **이미지 최우선 배치:** 학습 시 시각 자료의 효과를 극대화하기 위해, 개념 설명에서는 원본 도해/시각 자료(`media: VisualAsset[]`)가 텍스트보다 먼저 상단에 렌더링되도록 설계하며, 포스트잇에도 사용자가 원하는 텍스트와 이미지를 자유롭게 함께 넣을 수 있어야 한다. 문제(`QuizItem`) 역시 새로운 이미지를 AI로 그리는 대신 교재/강의노트에서 추출된 원본 이미지의 고유 키(`assetKey`, 예: `"fig_1"`)를 참조하여 정확한 원본 그림을 띄운다.

#### 3. 장소(Where)와 시간(When)에 따른 5대 사용자 행동 디자인
사용자가 일일이 폴더를 만들고 분류하는 수고를 없애기 위해, 모든 행동의 위치를 명확히 분리한다.

1. **[장소 A: 홈 화면 & 캘린더] 과목 생성 및 '날짜별 수업 기록(전사본 + 라이브 메모)'**
   - **과목 생성:** 과목명(필수), 시험 방식(`open-book` | `closed-book` | `undecided`), 시험 일시/장소(미정 가능), 수업 시간표 등록.
   - **시간표 연동 녹음 알림:** 수업 10분 전 상단 배너(클릭 시 지금 시작/취소 Alert), 수업 정각 즉시 녹음 시작 Alert 팝업 노출.
   - **날짜별 수업 기록 (`CalendarLectureLog`):** 수업 중에는 내가 지금 어느 세부 목차를 배우는지 모르므로, 목차 구분 없이 **달력의 오늘 날짜 기록장**에서 바로 라이브 메모(`liveScratchpad`)를 막 받아적고 수업 후 녹음 전사본(`transcriptText`)을 복붙해 둔다.
2. **[장소 B: 과목 내부 1열 & 2열] 강의노트/교재 기반 '뼈대 트리 자동 병합' 및 '브릿지 ➔ 개념 Box' 학습**
   - **점진적 뼈대 생성 (`UPSERT_SKELETON`):** 과목 최초 진입 시 2열 중앙에 `[📄 첫 강의노트/교재로 뼈대 만들기]` 버튼만 노출(점진적 노출). 이후 2주차, 3주차 강의노트가 쪼개져 들어올 때는 1열 상단 `[+ 새 강의노트 추가]`를 누른다. 프롬프트 복붙 후 `[생성하기]`를 누르면 기존 목차 트리에 새 단원이 자동 병합(Auto-Merge)되고 끝단 Box들이 생성된다.
   - **2열의 시각적 위계와 적응형 브릿지:** 2열에는 **테두리 없는 구어체 브릿지 설명**과 **뚜렷한 블록 테두리의 요약체 개념 Box(이미지 상단 노출)**가 번갈아 이어진다. 브릿지 설명은 기계적인 고정 4종(쉬운설명/예시/헷갈리는점/시험포인트) 강제 대신, AI가 개념 성격에 가장 알맞은 보충 요소를 스스로 골라 앞뒤 맥락과 함께 구어체로 녹여낸다.
   - **날짜별 수업 기록으로 업그레이드 (`UPGRADE_FROM_LECTURE`):** 캘린더에 미반영 수업 기록이 있으면 2열 상단에 업그레이드 버튼이 활성화된다. 실행 시 AI가 날짜별 전사본과 라이브 메모를 읽고 알맞은 끝단 Box들을 스스로 찾아내어 브릿지와 개념 Box를 새로운 버전(`Version History`)으로 업그레이드한다.
   - **오디오(TTS) 및 뷰 전환:** 별도 오디오 대본을 중복 생성하지 않고, 처음부터 TTS 낭독을 고려해 작성된 **구어체 브릿지 설명들만 순서대로 이어 읽어주어** 그것만 들어도 단원 전체가 이해되게 한다. 설정(톱니바퀴) 스위치로 `연속 스크롤 뷰`와 `한 개념씩 버튼 눌러 진행(Stepped) 뷰`를 전환할 수 있다.
3. **[장소 C: 과목 내부 2열 & 3열] 영구 포스트잇 & 단권화(버전/Fork/펜툴)**
   - **3열 포스트잇:** 예습·수업·복습 언제든 2열 개념 Box 옆 **3열 공간**에 이미지와 텍스트가 포함된 포스트잇을 붙인다. 이 포스트잇은 업그레이드 시 강제로 본문에 합쳐져 사라지지 않고 그 자리에 영구 보존된다(압정 같은 추가 행동 불필요). 단, 특정 포스트잇에서 `[💬 이 질문으로 보충하기]`를 눌렀을 때만 해당 개념에 맞춤형 설명이 추가된다.
   - **2열 단권화 및 생태계:** 사용자는 2열의 브릿지와 개념 Box에 텍스트 드래그 형광펜(펜툴)을 칠하거나 직접 텍스트를 수정해 1페이지 단권화를 할 수 있다(모든 수정은 버전 기록으로 스냅샷 저장). 댓글 기능 대신 다른 유저의 요약본을 볼 수 있고 인용수(`forkCount`)가 높은 노트를 상위 노출하여 내 노트로 가져와(`Fork`) 수정할 수 있다.
4. **[장소 D: 개념 Box 하단 & 1열 목차 상단] 1층 구조 문제 생성(`OX / 3지 / 5지`) 및 시험 방식별 풀이 뷰**
   - **문제 생성 (`APPEND_QUIZZES`):** 뼈대만 있어도 즉시 생성 가능. 예제/유제 구분 없이 1층 구조로 `[OX 퀴즈(개념 체크)]`, `[3지선다(가벼운 예제 수준)]`, `[5지선다(1문항당 5개 세부 개념을 각 선지에 압축해 구멍 없이 체크하는 실전 수준)]` 중 선택한다. 문제 수는 제한하지 않되 빠짐없이 개념을 커버하도록 생성한다.
   - **부분 생성 범위 Alert:** 이미 문제가 있는 항목이 포함된 범위를 선택해 생성할 경우 확인 모달 노출 — Primary 버튼(강조): `전체 범위 추가 생성(기존 문항 중복 제외)` / Secondary 버튼(취소 위치): `비어있는 항목만 생성`.
   - **시험 방식 연동 뷰 전환:** `[문제 풀기]` 진입 시 과목이 **'오픈북'**이면 2열 개념을 보며 풀 수 있게 **3열 자리에 문제 패널**이 뜨고, **'암기형'**이면 **2열 전체가 시험지 화면으로 전환**(3열은 비움)된다.
   - **스포일러 방지 해설 및 메모:** 선지를 클릭해 정답을 제출하기 전에는 **선지별 개별 해설**과 내가 과거에 적은 **오답 피드백 메모**가 숨겨져 있다가 채점 직후에만 동시에 펼쳐진다. 계산 연습장은 백지 상태로 별도 토글 오픈. 기출 원본(`past-exam`)과 AI 문제(`ai`) 필터, 오답/별표 필터, 개별 문제 삭제 지원.
5. **[장소 E: 상단 탭 전환] 학습 통계 및 분석 탭 (`AnalyticsTab`) & 목차 숙련도 배지**
   - **1열 목차 옆 숙련도 배지:** `(맞힌 문제 수 / 전체 문제 수) * 100`. 오답이 1개라도 남아있으면 경고색(`⚠️ 75%`), 모든 문제를 맞혔으면 완료색(`✅ 100%`) 표시.
   - **통계 탭 4대 차트:** ① 전체 마스터 비율 도넛 차트, ② 단원별 정답/오답/미풀이 가로 누적 막대그래프(취약 단원 타격용), ③ 날짜별 정답률 성장 꺾은선 그래프, ④ 일별 학습 활동량(포스트잇+문제풀이) 히트맵(잔디).

---

### [합의된 TypeScript 핵심 데이터 스키마 초안]

```tsx
// 1. 공통 시각 자료 및 리치 콘텐츠 블록 (개념 Box, 브릿지, 포스트잇 모두 동일 구조 사용!)
export type VisualAsset = {
  assetKey: string;      // 예: "fig_1", "user_img_1"
  url: string;           // Supabase Storage URL
  caption?: string;
};

export type RichContentBlock = {
  id: string;
  createdAt: string;
  media: VisualAsset[];  // 이미지 자료 최우선 배치 (개념 상단 노출 및 포스트잇 이미지 첨부)
  markdown: string;      // 마크다운 텍스트 ({{fig_1}} 인라인 참조 가능)
};

// 2. 과목 (Subject) & 무한 트리 목차 (TreeNode)
export type Subject = {
  id: string;
  name: string;
  examType: 'open-book' | 'closed-book' | 'undecided';
  examDate?: string;
  examLocation?: string;
  schedule?: { dayOfWeek: number; startTime: string; endTime: string }[];
  tree: TreeNode[];
};

export type TreeNode = {
  id: string;              // 예: "1-1-1"
  label: string;           // 예: "1.1.1 인지질 이중층"
  oneLineSummary?: string; // 상위 단원 전체 맥락 주입용 1줄 요약
  children: TreeNode[];    // 자식이 없으면([]) 끝단 AtomicBox와 1:1 매칭
};

// 3. 캘린더 날짜별 수업 기록 (CalendarLectureLog)
export type CalendarLectureLog = {
  id: string;
  subjectId: string;
  date: string;            // 예: "2026-11-09"
  liveScratchpad: string;  // 목차 구분 없이 적은 당일 수업 라이브 메모
  transcriptText: string;  // 강의 녹음 전사본 원문
  isAppliedToBoxes: boolean;
};

// 4. 원자화된 끝단 개념 상자 (AtomicBox)
export type BridgeVersion = RichContentBlock & {
  source: 'skeleton' | 'lecture-upgraded' | 'postit-qna' | 'user-edited';
};

export type ConceptVersion = RichContentBlock & {
  authorId: string;
  authorName: string;
  forkCount: number;       // 타 유저 인용수 (상위 노출 정렬 기준)
};

export type AtomicBox = {
  boxId: string;           // TreeNode.id ("1-1-1")
  subjectId: string;
  bridgeVersions: BridgeVersion[];   // 2열 테두리 없는 구어체 브릿지 (최신 버전 표시 & TTS 낭독 대상)
  conceptVersions: ConceptVersion[]; // 2열 블록 테두리 요약체 개념 (이미지 최우선 표시 & 단권화 대상)
  postIts: RichContentBlock[];       // 3열 영구 보존 포스트잇 (텍스트 + 이미지 동일 지원)
  highlights: {
    id: string;
    targetType: 'bridge' | 'concept' | 'quiz';
    targetBlockId: string;
    textRange: { start: number; end: number; selectedText: string };
    color: string;
  }[];
  quizzes: QuizItem[];
};

// 5. 문제 및 풀이 기록 (QuizItem - 1층 구조)
export type QuizItem = {
  id: string;
  boxId: string;
  format: 'OX' | '3지선다' | '5지선다';
  source: 'ai' | 'past-exam';
  pastExamLabel?: string;

  question: string;
  imageAssetKey?: string;  // VisualAsset.assetKey 매칭 시 원본 이미지 표시
  choices: {
    text: string;
    explanation: string;   // 채점 후에만 공개되는 선지별 해설
  }[];
  answerIndex: number;

  isBookmarked: boolean;
  userRecord: {
    selectedChoice: number | null; // null이면 미풀이 (해설 및 오답메모 숨김)
    isCorrect: boolean | null;
    solvedAt?: string;
    feedbackMemo?: string;         // 채점 후에만 노출되는 나의 오답 피드백 메모
    scratchpadLogs?: string[];     // 별도 토글로 여는 백지 계산 연습장 기록
  };
};

// 6. [생성하기] 버튼 변환 및 따다닥 자동 매핑용 통합 페이로드 (AIMappingPayload)
export type AIMappingPayload =
  | {
      action: 'UPSERT_SKELETON';
      mergedTree: TreeNode[];
      boxes: {
        boxId: string;
        bridge: Omit<RichContentBlock, 'createdAt' 'id' |>;
        concept: Omit<RichContentBlock, 'createdAt' 'id' |>;
      }[];
    }
  | {
      action: 'UPGRADE_FROM_LECTURE';
      lectureLogId: string;
      upgradedBoxes: {
        boxId: string;
        newBridge: Omit<RichContentBlock, 'createdAt' 'id' |>;
        newConcept: Omit<RichContentBlock, 'createdAt' 'id' |>;
      }[];
    }
  | {
      action: 'APPEND_QUIZZES';
      items: {
        boxId: string;
        quizzes: Omit<QuizItem, 'boxId' 'id' 'isBookmarked' 'userRecord' |>[];
      }[];
    };