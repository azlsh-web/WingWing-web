/**
 * WingWing — 공용 데이터 스키마 (Single Source of Truth)
 *
 * 상태: v1 확정 (2026-11-09). 근거: docs/ARCHITECTURE_REVIEW.md (R1~R15, D1~D8)
 * 소유: Claude Lead. 다른 세션은 직접 고치지 않고 handoff/<세션>.md에 `제안:`으로 적는다.
 *
 * 원칙
 * 1. id는 앱이 발급하는 UUID. 위치·번호를 담지 않고 바꾸지 않는다. 번호는 label에만.
 * 2. AI는 id를 만들지 않는다. 새 노드에는 임시 id(`new_1`)만 쓰고 앱이 UUID로 바꾼다.
 * 3. 콘텐츠와 사용자 기록은 섞지 않는다. 풀이는 시도마다 한 줄씩 쌓는다(append-only).
 * 4. 계산할 수 있는 값(숙련도, 오답노트, 통계)은 저장하지 않는다.
 * 5. 본문은 마크다운만. HTML은 렌더링하지 않는다. 그림은 ![설명](fig:<key>), 형광펜은 ==텍스트==.
 * 6. 지우지 않고 은퇴시킨다. 기록이 달린 문제는 retired=true.
 *
 * 런타임 검증(zod)은 src/core/validate.ts에 두고, 이 파일의 타입과 같은 모양임을 타입 테스트로 보장한다.
 */

export const SCHEMA_VERSION = 1;

export type Id = string; // UUID
export type IsoDate = string; // "2026-11-09"
export type IsoDateTime = string; // "2026-11-09T14:30:00+09:00"

// ───────────────────────────────────────────────────────────
// 1. 과목 · 시험 · 시간표
// ───────────────────────────────────────────────────────────

export type ClassSlot = {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=일
  startTime: string; // "HH:mm"
  endTime: string;
};

export type Subject = {
  id: Id;
  ownerId: Id;
  name: string;
  termStart?: IsoDate; // 이 기간 밖에서는 수업 알림을 띄우지 않는다
  termEnd?: IsoDate;
  schedule: ClassSlot[];
  visibility: 'private' | 'public'; // public = 다른 사람이 통째로 Fork 가능 (D1-A)
  forkedFromSubjectId?: Id;
  createdAt: IsoDateTime;
};

export type ExamType = 'open-book' | 'closed-book' | 'undecided';

export type Exam = {
  id: Id;
  subjectId: Id;
  name: string; // "중간", "기말"
  date?: IsoDateTime;
  location?: string;
  examType: ExamType; // 풀이 레이아웃의 기본값. undecided는 closed-book처럼 그린다
  scopeNodeIds: Id[]; // 시험 범위 (노드 = 그 아래 전체)
};

// ───────────────────────────────────────────────────────────
// 2. 목차 트리 — DB는 평평한 행, 화면은 buildTree()로 중첩
// ───────────────────────────────────────────────────────────

/** unit만 콘텐츠(블록·문제)를 갖고, unit은 자식을 가질 수 없다. */
export type NodeKind = 'chapter' | 'section' | 'subsection' | 'unit';

export type TreeNodeRow = {
  id: Id;
  subjectId: Id;
  parentId: Id | null; // null = 최상위
  position: string; // fractional index. 형제끼리 문자열 비교로 정렬
  kind: NodeKind;
  label: string; // "1.1.1 인지질 이중층"
  oneLineSummary?: string; // AI 맥락 주입용
};

export type TreeNode = TreeNodeRow & { children: TreeNode[] };

// ───────────────────────────────────────────────────────────
// 3. 자료 · 그림
// ───────────────────────────────────────────────────────────

export type MaterialKind = 'slides' | 'textbook' | 'past-exam' | 'other';

/**
 * 자료 보관함의 원초 자료(강의노트 PDF·교재 텍스트). 올리는 순간 브라우저가 쪽마다 글자를 뽑아 pages에 저장하고,
 * 스캔본처럼 글자가 적을 때 AI에 첨부할 수 있게 원본 파일도 Storage(storagePath)에 둔다.
 */
export type Material = {
  id: Id;
  subjectId: Id;
  name: string; // "3주차 강의노트.pdf"
  kind: MaterialKind;
  pageCount: number;
  pages?: { page: number; text: string }[];
  storagePath?: string; // 원본 파일. 없으면 글자만 있다
  createdAt: IsoDateTime;
};

/** 정규화 좌표(0~1). 왼쪽 위가 (0,0). */
export type BBox = { x: number; y: number; w: number; h: number };

export type Asset = {
  id: Id;
  subjectId: Id;
  key: string; // 과목 안에서 고유. "fig_12", "p7"(페이지 전체), "user_3"(직접 올림)
  storagePath: string; // Supabase Storage 경로. URL은 렌더링 때 서명해서 만든다
  caption?: string;
  materialId?: Id;
  page?: number; // 1부터
  bbox?: BBox; // 없으면 페이지 전체
};

// ───────────────────────────────────────────────────────────
// 4. 리치 콘텐츠 — 브릿지 · 개념 · 포스트잇이 같은 구조
// ───────────────────────────────────────────────────────────

export type BlockKind = 'bridge' | 'concept' | 'postit';

export type ContentBlock = {
  id: Id;
  nodeId: Id; // 반드시 kind='unit'인 노드
  kind: BlockKind;
  position: string; // 같은 unit 안의 순서 (포스트잇 여러 개)
  currentRevisionId: Id;
};

/**
 * skeleton = 뼈대 생성, lecture = 수업 전사본 업그레이드,
 * user-edit = 직접 수정(포스트잇 포함), restore = 예전 버전으로 되돌림
 */
export type RevisionSource = 'skeleton' | 'lecture' | 'user-edit' | 'restore';

export type BlockRevision = {
  id: Id;
  blockId: Id;
  markdown: string;
  mediaKeys: string[]; // 본문 위에 먼저 보여 줄 그림 (Asset.key)
  source: RevisionSource;
  baseRevisionId?: Id; // 어떤 버전을 고쳐 만들었나
  applyJobId?: Id; // 어느 AI 적용에서 나왔나 (되돌리기용)
  createdAt: IsoDateTime;
};

// ───────────────────────────────────────────────────────────
// 5. 수업 기록 (캘린더)
// ───────────────────────────────────────────────────────────

/** 하루에 여러 개 가능(같은 과목 2교시). 전사본은 공개 과목이어도 소유자만 본다. */
export type LectureSession = {
  id: Id;
  subjectId: Id;
  date: IsoDate;
  liveScratchpad: string;
  transcriptText: string;
  appliedAt?: IsoDateTime; // 업그레이드에 쓴 시각. 없으면 "미반영"
  createdAt: IsoDateTime;
};

// ───────────────────────────────────────────────────────────
// 6. 문제 — 콘텐츠
// ───────────────────────────────────────────────────────────

/** ox·mc3·mc5는 choices로 자동 채점, short는 정답을 보고 자기 채점 (D5) */
export type QuizFormat = 'ox' | 'mc3' | 'mc5' | 'short';
export type QuizSource = 'ai' | 'past-exam';

export const QUIZ_FORMAT_LABEL: Record<QuizFormat, string> = {
  ox: 'OX',
  mc3: '3지선다',
  mc5: '5지선다',
  short: '단답',
};

export type QuizChoice = {
  text: string;
  explanation: string; // 채점 후에만 공개
};

export type Quiz = {
  id: Id;
  subjectId: Id;
  nodeId: Id; // 대표 unit
  coveredNodeIds: Id[]; // 이 문제가 덮는 unit 전체 (nodeId 포함). 숙련도는 모두에 반영
  format: QuizFormat;
  source: QuizSource;
  pastExamLabel?: string; // "2025 중간 7번"

  question: string; // 마크다운
  assetKey?: string;
  choices: QuizChoice[]; // ox는 [O, X], short는 []
  answerIndex: number | null; // short는 null
  acceptedAnswers?: string[]; // short 전용: 정답 예시
  explanation?: string; // 전체 해설

  contentHash: string; // 지문+선지+정답의 해시. 중복 제외와 "수정된 문제" 표시에 쓴다
  retired: boolean;
  createdAt: IsoDateTime;
};

// ───────────────────────────────────────────────────────────
// 7. 문제 — 사용자 기록 (콘텐츠와 분리, Fork 시 복사하지 않음)
// ───────────────────────────────────────────────────────────

/** 풀 때마다 1행 추가. 고치지 않는다. */
export type QuizAttempt = {
  id: Id;
  userId: Id;
  quizId: Id;
  selectedChoice: number | null; // short는 null
  isCorrect: boolean; // short는 자기 채점 결과
  at: IsoDateTime;
  contentHash: string; // 풀 당시 문제의 해시
};

export type QuizUserState = {
  userId: Id;
  quizId: Id;
  bookmarked: boolean;
  feedbackMemo?: string; // 채점 후에만 보이는 오답 메모
  updatedAt: IsoDateTime;
};

/** 계산값 (저장하지 않음). 각 문제의 "가장 최근 시도" 기준. */
export type MasteryStat = {
  nodeId: Id;
  correct: number;
  wrong: number;
  unsolved: number;
  /** wrong>0 → 'warn', unsolved>0 → 'neutral', 전부 정답 → 'done', 문제 없음 → 'empty' */
  status: 'empty' | 'neutral' | 'warn' | 'done';
};

// ───────────────────────────────────────────────────────────
// 8. AI 왕복 (클립보드) — 프롬프트 요청과 붙여넣기 페이로드
// ───────────────────────────────────────────────────────────

export const PROTOCOL = 'wingwing/1' as const;

export type AIAction = 'UPSERT_SKELETON' | 'UPGRADE_FROM_LECTURE' | 'APPEND_QUIZZES';

/** 앱이 프롬프트를 복사할 때 남기는 기록. 붙여넣은 응답은 requestId로 이것과 짝지어진다. */
export type PromptRequest = {
  requestId: string; // 짧은 nonce, 예: "rq_7f3k"
  subjectId: Id;
  action: AIAction;
  scopeNodeIds: Id[];
  baseRevisionIds: Record<Id, Id>; // blockId → 요청 시점의 currentRevisionId
  lectureSessionId?: Id;
  materialId?: Id;
  createdAt: IsoDateTime;
};

export type ContentDraft = {
  markdown: string;
  mediaKeys: string[];
};

export type TempNodeId = `new_${number}`;
export type NodeRef = Id | TempNodeId;

/** AI가 강의노트에서 찾아 준 그림 위치. 앱이 브라우저에서 잘라 Asset으로 만든다. */
export type FigureDraft = {
  key: string; // "fig_1" — 응답 안에서 고유. 앱이 과목 안에서 겹치지 않게 바꿀 수 있다
  page: number;
  bbox?: BBox; // 없으면 페이지 전체
  caption: string;
};

export type QuizDraft = {
  format: QuizFormat;
  source: QuizSource;
  pastExamLabel?: string;
  question: string;
  assetKey?: string;
  choices: QuizChoice[];
  answerIndex: number | null;
  acceptedAnswers?: string[];
  explanation?: string;
  coveredNodeIds?: Id[]; // 대표 unit 말고 더 덮는 unit
};

type Envelope = { protocol: typeof PROTOCOL; requestId: string };

export type UpsertSkeletonPayload = Envelope & {
  action: 'UPSERT_SKELETON';
  /** 추가만 한다. 기존 노드의 삭제·이동·이름 변경은 사용자가 1열에서 직접 한다. */
  addNodes: {
    tempId: TempNodeId;
    parentRef: NodeRef | null;
    afterRef?: NodeRef; // 없으면 형제 중 맨 뒤
    kind: NodeKind;
    label: string;
    oneLineSummary: string;
  }[];
  updateSummaries?: { nodeId: Id; oneLineSummary: string }[];
  figures?: FigureDraft[];
  boxes: { nodeRef: NodeRef; bridge: ContentDraft; concept: ContentDraft }[];
};

export type UpgradeFromLecturePayload = Envelope & {
  action: 'UPGRADE_FROM_LECTURE';
  lectureSessionId: Id;
  /** 바꿀 Box만. bridge/concept 중 하나만 바꿔도 된다. 사용자 수정(==형광펜== 포함)은 보존한다. */
  boxes: { nodeId: Id; bridge?: ContentDraft; concept?: ContentDraft; reason: string }[];
};

export type AppendQuizzesPayload = Envelope & {
  action: 'APPEND_QUIZZES';
  items: { nodeId: Id; quizzes: QuizDraft[] }[];
};

export type AIMappingPayload = UpsertSkeletonPayload | UpgradeFromLecturePayload | AppendQuizzesPayload;

/**
 * 구분자 텍스트(.txt) 형식으로 받은 답 (src/core/textFormat.ts). JSON 대신 이 형식을 쓴다.
 * 원문을 그대로 남겨 무엇이 반영됐는지 다시 볼 수 있게 한다.
 */
export type TextPayload = {
  protocol: typeof PROTOCOL;
  requestId: string; // 앱이 붙이는 "tx_xxxx"
  action: 'APPLY_TEXT';
  mode: 'material' | 'lecture' | 'quiz';
  text: string;
  lectureSessionId?: Id; // 🪄 마술봉: 이 날짜 기록을 반영 완료로 (되돌리면 다시 대기)
};

/** 붙여넣기 검증 결과. errors는 사람이 읽을 수 있는 한국어 문장. */
export type ParseResult =
  | { ok: true; payload: AIMappingPayload; summary: string } // summary 예: "새 단원 3개, Box 9개, 그림 4개"
  | { ok: false; errors: { path: string; message: string }[] };

/** 적용 기록. 한 번에 되돌릴 수 있게 만든 것을 모두 남긴다. */
export type AIApplyJob = {
  id: Id;
  subjectId: Id;
  requestId: string;
  action: AIAction | 'APPLY_TEXT';
  payload: AIMappingPayload | TextPayload;
  /** retiredQuizzes: 덮어쓰기로 은퇴시킨 기존 문제 — 되돌리면 다시 살린다 */
  createdIds: { nodes: Id[]; blocks: Id[]; revisions: Id[]; quizzes: Id[]; assets: Id[]; retiredQuizzes?: Id[] };
  appliedAt: IsoDateTime;
  undoneAt?: IsoDateTime;
};

// ───────────────────────────────────────────────────────────
// 9. 계약 타입 — DataPort와 src/core가 함께 쓰는 모양
// ───────────────────────────────────────────────────────────

/** 과목 하나를 화면에 그리는 데 필요한 전부. 숙련도·오답노트는 여기서 계산한다. */
export type SubjectSnapshot = {
  subject: Subject;
  exams: Exam[];
  nodes: TreeNodeRow[];
  blocks: ContentBlock[];
  revisions: Record<Id, BlockRevision>; // blockId → 현재 리비전
  assets: Asset[];
  materials: Material[];
  quizzes: Quiz[]; // retired 포함
  attempts: QuizAttempt[]; // 현재 사용자 것만
  quizStates: QuizUserState[]; // 현재 사용자 것만
  lectures: LectureSession[];
};

export type QuizMode = 'all' | 'empty-only'; // 전체 범위 추가 생성 | 비어있는 항목만

/**
 * 브라우저가 PDF에서 직접 읽은 본문과 그림 후보(정확한 위치). 프롬프트에 넣어서
 * 사용자가 AI 사이트에 PDF를 다시 첨부하지 않아도 되게 한다. 저장하지 않는다.
 */
export type MaterialContent = {
  pages: { page: number; text: string }[];
  figures: { key: string; page: number; bbox: BBox; near?: string }[];
};

/** 프롬프트를 만들 때 화면이 넘기는 값 */
export type PromptInput = {
  subjectId: Id;
  action: AIAction;
  scopeNodeIds?: Id[]; // 없으면 과목 전체
  lectureSessionId?: Id; // UPGRADE_FROM_LECTURE
  material?: { id?: Id; name: string; pageCount: number; content?: MaterialContent }; // UPSERT_SKELETON
  quizFormat?: QuizFormat; // APPEND_QUIZZES
  quizMode?: QuizMode;
};

/** 붙여넣은 페이로드를 DB에 넣을 행으로 바꾼 결과. 순수 함수(planApply)가 만들고 DataPort.applyPlan이 한 번에 넣는다. */
export type ApplyPlan = {
  job: AIApplyJob;
  nodes: TreeNodeRow[];
  summaryUpdates: { nodeId: Id; oneLineSummary: string }[];
  blocks: ContentBlock[];
  revisions: BlockRevision[];
  blockPointers: { blockId: Id; currentRevisionId: Id }[]; // 기존 블록의 현재 리비전 교체
  quizzes: Quiz[];
  /** 잘라야 할 그림. 호출하는 쪽이 PDF에서 잘라 uploadAsset을 먼저 하고 applyPlan을 부른다 */
  figures: (FigureDraft & { finalKey: string })[];
  /** 빈 그림 자리: 그림 파일 없이 Asset 행만 만든다(storagePath ''). 사용자가 캡처를 붙이면 채운다 */
  slots?: { id: Id; key: string; caption: string }[];
  /** 문제 덮어쓰기: 범위의 기존 문제를 은퇴시킨다(지우지 않는다) */
  retireQuizIds?: Id[];
  lectureAppliedId?: Id;
};
