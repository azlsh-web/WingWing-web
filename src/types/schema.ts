/**
 * WingWing — 공용 데이터 스키마 (Single Source of Truth)
 *
 * 상태: v2 (2026-11-13, 항목 블록·펫쌤 설명·출처 쪽). v1 확정 2026-11-09. 지도: docs/ARCHITECTURE.md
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
 * 실행 중 확인: AI 결과 파일은 src/core/workflow의 검사기, 브라우저 저장소에서 읽은 값은 src/core/stored.ts, 서버 입력은 server/src/utils/input.ts.
 */

export const SCHEMA_VERSION = 2;

export type Id = string; // UUID
export type IsoDate = string; // "2026-11-09"
export type IsoDateTime = string; // "2026-11-09T14:30:00+09:00"

// ───────────────────────────────────────────────────────────
// 1. 과목 · 시험 · 시간표
// ───────────────────────────────────────────────────────────

/** 과목 안 역할 (Subject.myRole) */
export type SubjectRole = 'owner' | 'editor' | 'group' | 'public';
/** 주인 · 함께 만드는 사람만 과목을 고친다 */
export const canEditRole = (role: SubjectRole | undefined) => role === 'owner' || role === 'editor';

export type ClassSlot = {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=일
  startTime: string; // "HH:mm"
  endTime: string;
};

/** 학기: 1학기(spring) · 여름학기(summer) · 2학기(fall) · 겨울학기(winter). 아주BB처럼 홈 위에서 고른다 */
export type TermSeason = 'spring' | 'summer' | 'fall' | 'winter';

export type Subject = {
  id: Id;
  ownerId: Id;
  name: string;
  schedule: ClassSlot[]; // 기본 수업 시간표. 휴강·보강·시간 변경은 ClassEvent
  /** 학년도·학기. 없으면(예전 과목) 만든 날짜가 속한 학기로 본다 */
  termYear?: number;
  termSeason?: TermSeason;
  /** 계절학기의 첫·마지막 수업일. 정규학기는 계산(3월·9월 첫 평일부터 16주) */
  termStart?: IsoDate;
  termEnd?: IsoDate;
  code?: string; // 과목 코드 BIO111
  section?: string; // 분반 X333-3
  professor?: string;
  sortOrder?: number; // 1열·2열 순서 (작을수록 위)
  /** 친구(주인이 아닌 사람)가 필기에 펜을 쓸 수 있나. 관리자가 내용이 굳었다고 볼 때 켠다 —
   *  장을 다시 반영하면 블록이 새로 생겨 그 장의 펜이 사라지기 때문. 펫쌤 설명·브릿지에는 언제나 못 쓴다 */
  penEnabled?: boolean;
  /** $…$를 수식으로 그리나. 없으면 켬. 셸 기호($((, $A …)가 많은 과목은 꺼서 $를 글자 그대로 (2026-12-01) */
  mathEnabled?: boolean;
  /** 아주대 모두가 볼 수 있나(🔍 공개 과목 담기에 뜬다). 새 과목은 꺼짐 — 주인이 공개 신청 → 관리자 승인 (2026-12-08) */
  published?: boolean;
  /** 공개 신청 중이면 신청 시각 (서버가 정하는 칸). 승인 · 거절 · 취소하면 비운다 */
  publishRequestedAt?: IsoDateTime;
  /** 관리자가 공개를 내렸다 — 주인이 다시 신청 못 한다(서버가 정하는 칸) */
  publishLocked?: boolean;
  /** 남의 과목이면 만든 사람 닉네임 (과목 목록에만, 서버가 채운다) */
  ownerName?: string;
  /** 이 과목이 든 자유 그룹 (2026-12-12 역할 층). 그룹 사람은 공개 승인 없이 읽는다. 서버가 정하는 칸 — 주인이 setSubjectGroup으로만 바꾼다 */
  groupId?: Id;
  /**
   * 나는 이 과목에서 무엇인가 (서버가 목록 · 스냅숏에 채운다, 2026-12-12 역할 층):
   * owner 주인 — 전부 · editor 함께 만드는 사람 — 고치기(🪄 · 목차 · 글 · 시험), 주인 일(지우기 · 공개 · 정보 · 사람)은 못 함 ·
   * group 그룹 사람 — 읽기 · public 공개 과목을 담아 봄 — 읽기. 화면은 이걸로 ✎ · 🪄를 보이고, 서버가 고칠 때마다 다시 검사한다
   */
  myRole?: SubjectRole;
  createdAt: IsoDateTime;
};

/** 기본 시간표에서 벗어나는 날: 휴강(cancel) · 보강(extra) · 그날만 시간 변경(change) */
export type ClassEvent = {
  id: Id;
  subjectId: Id;
  date: IsoDate;
  kind: 'cancel' | 'extra' | 'change';
  startTime?: string; // extra·change: "HH:mm"
  endTime?: string;
  createdAt: IsoDateTime;
};

export type ExamType = 'open-book' | 'closed-book' | 'undecided';

export type Exam = {
  id: Id;
  subjectId: Id;
  name: string; // "중간", "기말"
  date?: IsoDateTime; // 시작 시각 (timeTbd면 그 날 0시 — 날짜만 의미 있음)
  endDate?: IsoDateTime; // 끝 시각
  timeTbd?: boolean; // 날짜는 알지만 시간(시작·끝)은 아직 모름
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
  createdAt?: IsoDateTime; // 시험 범위 자동(그 시험 전에 들어온 단원)에 쓴다
  /** 장 노드: 이 장의 원본 범위(교재 쪽·강의노트). 전사본 → 그 주 강의노트 → 장 계산에 쓴다 */
  sources?: SourceRef[];
};

/** 출처 한 곳: 자료의 from~through쪽 (through 없으면 한 쪽). 누르면 그 원본 쪽을 띄운다 */
export type SourceRef = { materialId: Id; from: number; through?: number };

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
  /** 쪽별 글자. 무거워서 스냅숏에는 없고 DataPort.getMaterialPages로 읽는다 */
  pages?: MaterialPage[];
  pageChars?: number[]; // 쪽마다 글자 수 (스캔본 판정·쪽 범위 나누기)
  storagePath?: string; // 원본 파일. 없으면 글자만 있다
  /** 큰 원본(45MB 넘음)은 쪽 범위 조각으로 나눠 `${storagePath}.1`, `.2` …에 둔다 */
  fileParts?: { from: number; through: number }[];
  week?: number; // 몇 주차 자료인가 (강의노트)
  /** 책에 찍힌 쪽 = PDF 쪽 − pageOffset. 출처(SourceRef)는 책에 찍힌 쪽으로 적고, 원본을 열 때 PDF 쪽으로 바꾼다 */
  pageOffset?: number;
  /** @deprecated v2부터 쓰지 않는다 — 단계 진행은 계산한다. 사이트 🪄 왕복(core/roundtrip)만 아직 쓴다 */
  appliedThrough?: number;
  appliedAt?: IsoDateTime; // 끝까지 반영된 시각. 없으면 다음 📋 복사에 (이어서) 들어간다
  createdAt: IsoDateTime;
};

/**
 * 쪽 하나의 글. 글자 PDF·md·txt는 올릴 때 뽑은 글(page·text만). 글자 0자 PDF는 🪄에서 브라우저 글자 인식으로 채운다(DECISIONS 2026-12-08):
 * ocr 'strip' = 쪽 머리·꼬리 띠만 읽음(장·쪽 번호 찾기), 'full' = 쪽 전체.
 * low = 확신이 낮은 낱말 [줄, 줄 안 글자 자리, 낱말], noise = 그림 속 잡음 줄 번호 — 만들기 zip의 교정 목록이 되고, 받은 교정을 넣으면 빠진다.
 */
export type MaterialPage = { page: number; text: string; ocr?: 'strip' | 'full'; low?: [number, number, string][]; noise?: number[] };

export type Asset = {
  id: Id;
  subjectId: Id;
  key: string; // 과목 안에서 고유. "ab12_fig_1"(AI 그림 자리), "img_…"(직접 붙임)
  storagePath: string; // Storage 경로. '' = 아직 비어 있는 그림 자리(캡처를 붙이면 채워진다)
  caption?: string; // 그림 자리 안내 문구 "세포막 단면도 (강의노트 3p)"
};

// ───────────────────────────────────────────────────────────
// 4. 리치 콘텐츠 — 항목 · 펫쌤 설명 · 포스트잇이 같은 구조 (v2, 2026-11-13)
// ───────────────────────────────────────────────────────────

/**
 * concept    = 필기 항목(▸) 하나. 한 unit에 여러 개, position 순서. 리비전에 출처 쪽(sources)
 * supplement = 펫쌤 설명(듣기 설명). anchorBlockId 항목 바로 아래에 보이고 🎧가 읽는다. AI가 기본으로 쓰고 수업 전사본이 있으면 보정(note.lectureDate)
 * bridge     = 단원 브릿지(펫쌤 "들어가며"). 단원 맨 앞, 🎧가 먼저 읽는다
 * postit     = 내 생각
 * speech     = v1 옛 과목용(숨긴 구어체). 새로 만들지 않고 읽기만 한다
 * game       = 🎮 게임 글(core/workflow/game.ts). 장 노드 · 단원 노드 · 개념 블록(anchorBlockId)마다 하나. 학습 화면은 보지 않는다
 */
export type BlockKind = 'concept' | 'supplement' | 'postit' | 'bridge' | 'speech' | 'game';

/** 펫쌤 설명의 종류: explain = 풀어 설명, emphasis = 수업에서 강조한 것 */
/**
 * 펫쌤 목소리 (2026-11-14 세 쌤): ttak = 딱쌤(기본, 짧고 또렷한 존댓말), dajeong = 다정쌤(묻고 기다리는 존댓말), yaya = 야야쌤(친구 반말).
 * 수업 강조(emphasis)와 🪄 사이트 AI가 쓴 설명은 목소리 없이 — 고른 쌤의 설명이 없는 자리에 대신 보인다.
 * 옛 목소리 값('hype')은 화면에 내지 않는다.
 */
export type PetVoice = 'ttak' | 'dajeong' | 'yaya';
export const PET_VOICES: readonly PetVoice[] = ['ttak', 'dajeong', 'yaya'];
export const DEFAULT_VOICE: PetVoice = 'ttak';
export const isPetVoice = (v: unknown): v is PetVoice => typeof v === 'string' && (PET_VOICES as readonly string[]).includes(v);
/**
 * lecture = 🪄 v3 "MM/DD 수업" 블록(2026-11-16): 쌤마다 말투로 교수님이 그날 하신 말씀. lectureDate 필수, star = 교수님이 시험·중요라고 직접 말한 것(⭐).
 * 기본 설명(explain)과 따로 쌓이고, 장을 다시 반영해도 작업대에 보관한 글로 다시 붙는다.
 */
export type SupplementNote = { style: 'explain' | 'emphasis' | 'lecture'; lectureDate?: IsoDate; voice?: PetVoice; star?: true; group?: undefined };
/** 항목(concept) 꾸밈: group = 이 항목부터 시작하는 소주제 문장(강의노트의 > 줄). 다음 group이 나올 때까지 같은 소주제. 없으면 소주제 없이 이어진다 */
export type ConceptNote = { group: string; style?: undefined; lectureDate?: undefined; voice?: undefined; star?: undefined };

export type ContentBlock = {
  id: Id;
  nodeId: Id; // kind='unit'인 노드 (game 장 머리만 장 노드)
  kind: BlockKind;
  position: string; // 같은 unit 안의 순서
  currentRevisionId: Id;
  /** supplement·postit: 붙는 항목(concept 블록). 없으면 unit 전체에 붙는다 */
  anchorBlockId?: Id;
  /** supplement: 설명 종류·수업 날짜·목소리, concept: 소주제 (DB는 같은 note jsonb 칸) */
  note?: SupplementNote | ConceptNote;
  /** concept: 결과 파일의 항목 키(▸ a08). 장을 다시 반영할 때 같은 키 = 같은 블록(id 유지 → 펜·포스트잇·내 화면 글·문제가 그대로) */
  itemKey?: string;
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
  /** 출처 쪽 (concept 항목). 고치면 새 리비전에 함께 남는다 */
  sources?: SourceRef[];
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
  /** 🎙 녹음 알림: started = "녹음 시작했어요"를 누름, none = "이번엔 녹음 없음"(더 재촉하지 않음) */
  recording?: 'started' | 'none';
  createdAt: IsoDateTime;
};

// ───────────────────────────────────────────────────────────
// 6. 문제 — 콘텐츠
// ───────────────────────────────────────────────────────────

/** ox·mc3·mc5는 choices로 자동 채점, short는 정답을 보고 자기 채점 (D5) */
export type QuizFormat = 'ox' | 'mc3' | 'mc5' | 'short';
export type QuizSource = 'ai' | 'past-exam';
export type QuizShare = 'private' | 'requested' | 'shared' | 'rejected';
/** 내가 만든 문제 저장 입력 (id·과목·단원은 서버가 정한다) */
export type MyQuizInput = Pick<Quiz, 'format' | 'question' | 'choices' | 'answerIndex' | 'explanation' | 'contentHash'> & { blockIds: Id[] };
/** 접속 상태: 화면에 보이던 곳 (관리 화면 "지금 ○○ 보는 중") */
export type PresenceWhere = { subjectId?: Id; subjectName?: string; nodeId?: Id; nodeLabel?: string; view?: string };
/** 접속 현황 한 줄: 닉네임 · 보는 과목 · 단원 (못 보는 과목이면 둘 다 null, 2026-12-13) */
export type PresencePerson = { nickname: string; subject: string | null; unit: string | null; me: boolean };
/** 관리 화면: 🚩 신고된 문제 */
export type QuizReport = { id: Id; quizId: Id; message: string; createdAt: IsoDateTime;
  quiz: Pick<Quiz, 'id' | 'subjectId' | 'format' | 'question' | 'choices' | 'answerIndex' | 'explanation' | 'retired'> & { subjectName?: string };
  reporter: { name: string; nickname: string | null; email: string } | null; author: { name: string; nickname: string | null; email: string } | null };
/** 관리 화면: 공유 신청된 문제 */
export type QuizRequest = Pick<Quiz, 'id' | 'subjectId' | 'nodeId' | 'format' | 'question' | 'choices' | 'answerIndex' | 'explanation' | 'createdAt'> & { subjectName?: string; author: { name: string; email: string } | null };

export const QUIZ_FORMAT_LABEL: Record<QuizFormat, string> = {
  ox: 'OX',
  mc3: '3지선다',
  mc5: '5지선다',
  short: '단답',
};

export type QuizChoice = {
  text: string;
  explanation: string; // 채점 후에만 공개
  /** 이 선지를 골랐을 때 다시 볼 항목(concept 블록) */
  reviewBlockId?: Id;
};

export type Quiz = {
  id: Id;
  subjectId: Id;
  nodeId: Id; // 대표 unit
  coveredNodeIds: Id[]; // 이 문제가 덮는 unit 전체 (nodeId 포함). 숙련도는 모두에 반영
  /** 이 문제가 묻는 항목(concept 블록). "개념 N개 중 M개 문제 있음" 계산에 쓴다. v1 문제는 없다 */
  blockIds?: Id[];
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
  /** 내가 만드는 문제: 만든 사람(없으면 공식 = 관리자 워크플로) */
  authorId?: Id;
  /** private = 나만, requested = 공유 신청, shared = 모두, rejected = 거절(나만). 공식은 shared */
  share?: QuizShare;
  /** 몇 번째 문제집인지 (같은 작성자 안에서, 1부터). 한 번에 올린 묶음 = 한 문제집. 없으면 1 — 화면엔 "WingWing I"처럼 */
  book?: number;
  createdAt: IsoDateTime;
};

// ───────────────────────────────────────────────────────────
// 7. 문제 — 사용자 기록 (콘텐츠와 분리, Fork 시 복사하지 않음)
// ───────────────────────────────────────────────────────────

/** 선지를 고를 때마다 1행 추가. 고치지 않는다.
 *  한 번 푸는 동안 고른 행들은 solveId가 같다(틀리고 다시 고른 것도). 그 풀이의 결과는 첫 고름으로 정한다(core/solve). */
export type QuizAttempt = {
  id: Id;
  userId: Id;
  quizId: Id;
  /** 한 번 푼 것 묶기. 11-15 전 기록은 행마다 자기 id(= 풀이 하나에 한 줄) */
  solveId: Id;
  selectedChoice: number | null; // short는 null
  isCorrect: boolean; // short는 자기 채점 결과
  /** 이 고름 전에 이 풀이에서 컨닝(펫쌤 누름)했나. 첫 고름에 true면 맞아도 △ */
  peeked: boolean;
  at: IsoDateTime;
  contentHash: string; // 풀 당시 문제의 해시. 지금 문제와 다르면 그 기록은 감춘다
};

/** 풀이 하나의 결과(계산값, 저장 안 함): o 첫 고름 맞음 · peek 컨닝하고 맞음(△) · x 첫 고름 틀림(고쳐 맞혀도 x) */
export type SolveResult = 'o' | 'peek' | 'x';

export type QuizUserState = {
  userId: Id;
  quizId: Id;
  bookmarked: boolean;
  updatedAt: IsoDateTime;
};

/** 연습장 한 장. 풀 때마다 새 장이 쌓인다 (id는 화면이 만든 UUID, 쓰는 동안 같음) */
export type QuizMemo = {
  id: Id;
  userId: Id;
  quizId: Id;
  text: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
};

/** 펜툴 표시(형광펜·밑줄). 사용자 기록이라 콘텐츠(리비전)와 섞지 않는다.
 *  위치(offset) 대신 문구(quote)와 "블록 안에서 몇 번째 같은 문구인지"(occurrence)로 기억한다 —
 *  글이 고쳐져도 같은 문구가 남아 있으면 다시 칠하고, 사라지면 조용히 안 보인다. */
export type MarkStyle = 'highlight' | 'underline';
export type MarkColor = 'yellow' | 'green' | 'blue' | 'pink';
/** 문제 글 안 펜 자리: q = 질문, e = 전체 해설, c<n> = n번(0부터) 선지 글, x<n> = n번 선지 해설 */
export type QuizPart = 'q' | 'e' | `c${number}` | `x${number}`;
export type TextMark = {
  id: Id;
  userId: Id;
  subjectId: Id;
  /** 개념 글(블록)에 칠했으면 blockId, 문제 글에 칠했으면 quizId + quizPart — 둘 중 하나만 있다 */
  blockId?: Id;
  quizId?: Id;
  quizPart?: QuizPart;
  quote: string;
  occurrence: number;
  style: MarkStyle;
  color: MarkColor;
  createdAt: IsoDateTime;
};

/** 내 화면 글: 누구 과목이든 글을 나만 고쳐 본다 (user_text_edits). 사용자 기록이라 콘텐츠(리비전)와 섞지 않는다.
 *  블록 글(blockId → markdown) 또는 목차 이름(nodeId → label) 중 하나. 원래 글이 바뀌어도 내 것이 그대로 보인다.
 *  과목 주인의 ✏️도 같다 (2026-12-02) — 공식 글은 🪄 반영으로만 바뀐다 */
export type TextEdit = {
  id: Id;
  userId: Id;
  subjectId: Id;
  blockId?: Id;
  nodeId?: Id;
  text: string;
  updatedAt: IsoDateTime;
};
/** ✏️ 내 버전 하나 (user_text_edit_versions): 저장할 때마다 DB가 쌓는다. 한 자리에 최근 100개, 나만 본다 */
export type TextEditVersion = { id: Id; blockId?: Id; nodeId?: Id; text: string; createdAt: IsoDateTime };
/** 고칠 자리 하나 */
export type TextEditTarget = { blockId: Id; nodeId?: never } | { nodeId: Id; blockId?: never };

/** 내 포스트잇 = 개인 메모. 사용자 기록이라 콘텐츠(블록)와 섞지 않는다 — 다른 사람에게 안 보인다 (user_notes) */
export type UserNote = {
  id: Id;
  userId: Id;
  subjectId: Id;
  nodeId?: Id; // 붙인 단원
  blockId?: Id;
  /** 펜툴로 고른 문구에 붙였으면: 본문 점선 밑줄 자리 (TextMark와 같은 방식) */
  quote?: string;
  occurrence?: number;
  markdown: string;
  /** 붙인 그림의 Storage 경로 "<subject_id>/notes/<user_id>/<uuid>" (서버가 정한다). 과목 그림(assets)과 섞지 않는다 */
  mediaPaths?: string[];
  /** 종이 색 (펜과 같은 4가지). 없으면 노랑 */
  color?: MarkColor;
  /** 놓은 자리 (PC·폰 어디서나 같은 문단 옆). 없으면 붙인 문구·단원 제목 옆 */
  place?: NotePlace;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
};

/**
 * 포스트잇을 놓은 자리 — 화면 폭이 달라도(PC·폰) 같은 문단 옆에 오도록 비율로 적는다.
 * 접힌 아이콘의 왼쪽 위 = 펼친 종이의 왼쪽 위.
 * node: 기준 단원 상자. x·y: 그 상자의 폭·높이에 대한 비율(상자 밖 여백이면 0보다 작거나 1보다 크다).
 * block·by: 가장 가까운 본문 블록과 그 블록 높이에 대한 비율 — 글줄이 접혀 상자 높이가 달라져도 세로를 문단에 맞춘다. 블록이 없어지면 y를 쓴다.
 * w·h: 손으로 늘린 종이 크기(본문 px). 없으면 자동 — 폭은 표에 맞춰, 높이는 글에 맞춰. 좁은 화면(폰)에서는 칸 폭까지만 그린다.
 */
export type NotePlace = { node: Id; x: number; y: number; block?: Id; by?: number; w?: number; h?: number };

/** 포스트잇이 붙은 본문 자리 (펜툴로 고른 문구) */
export type NoteAnchor = { blockId: Id; quote: string; occurrence: number };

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

/** 직접 수정·포스트잇에 쓰는 본문 초안 */
export type ContentDraft = {
  markdown: string;
  mediaKeys: string[];
};

/**
 * 구분자 텍스트(.txt) 형식으로 받은 답 (src/core/roundtrip/textFormat.ts). JSON 대신 이 형식을 쓴다.
 * 원문을 그대로 남겨 무엇이 반영됐는지 다시 볼 수 있게 한다.
 */
export type TextPayload = {
  protocol: typeof PROTOCOL;
  requestId: string; // 앱이 붙이는 "tx_xxxx"
  action: 'APPLY_TEXT';
  mode: 'auto' | 'material' | 'lecture' | 'quiz';
  text: string;
  /** 📋 한 번에: 이 답에 담긴 강의노트·수업 기록 → 반영 완료로 (되돌리면 다시 대기) */
  materialIds?: Id[];
  lectureSessionIds?: Id[];
  /** 큰 교재를 쪽 범위로 나눠 담았을 때: 이번에 담은 쪽 (되돌리면 from 앞으로) */
  materialProgress?: { id: Id; from: number; through: number; done: boolean }[];
  lectureSessionId?: Id; // 🪄 마술봉: 이 날짜 기록을 반영 완료로 (되돌리면 다시 대기)
};

/** 적용 기록. 한 번에 되돌릴 수 있게 만든 것을 모두 남긴다. */
export type AIApplyJob = {
  id: Id;
  subjectId: Id;
  requestId: string;
  action: 'APPLY_TEXT';
  payload: TextPayload;
  /** retiredQuizzes: 덮어쓰기로 은퇴시킨 기존 문제 — 되돌리면 다시 살린다 */
  createdIds: {
    nodes: Id[]; blocks: Id[]; revisions: Id[]; quizzes: Id[]; assets: Id[]; retiredQuizzes?: Id[];
    /** 다시 반영(있던 단원·블록을 옮기거나 뺌)이면 true — 되돌리기를 받지 않는다(DB) */
    merged?: boolean;
    /** 빼려 했지만 누군가의 펜·포스트잇·내 화면 글이 달려 남긴 블록·단원 (DB가 적는다) */
    kept?: { blocks: Id[]; nodes: Id[] };
    /** 이 반영 뒤 항목 키 → 블록 id */
    keys?: Record<string, Id>;
  };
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
  quizMemos?: QuizMemo[]; // 현재 사용자 것만 (12-03 전에 배포된 서버는 안 보낸다)
  lectures: LectureSession[];
  classEvents: ClassEvent[];
  /** 문제를 만든 사람들의 닉네임 (✍️ 표시) — 실명은 오지 않는다 */
  authors?: { id: Id; nickname: string }[];
};

/** 홈 카드 · 달력에 필요한 것만 (과목 전체 스냅숏은 과목을 열 때 받는다 — 홈이 과목마다 약 480kB를 받아 느렸다, 2026-12-01) */
// lectures의 전사본 · 수업 메모는 비어 있다(넣었으면 "…"). 저장할 때는 스냅숏의 것을 쓴다
export type SubjectCalendar = Pick<SubjectSnapshot, 'subject' | 'exams' | 'lectures' | 'classEvents'>;

/**
 * 홈 요약 (GET /api/subjects/home-stats, 2026-12-11): 과목마다 지금 쓰는 문제의 id · 해시와 내 풀이 줄.
 * 과목 전체를 받지 않고 홈에서 푼 수 · 틀린 수 · 날짜별 풀이를 세려고. 저장하는 값이 아니다. 셈은 src/core/homeStats
 */
export type HomeSubjectStats = { subjectId: Id; quizzes: Pick<Quiz, 'id' | 'contentHash'>[]; attempts: QuizAttempt[] };
/** 이어서 공부하기에 쓸 이름: 지난번 보던 단원과 그 윗단원 */
export type HomeUnit = { id: Id; subjectId: Id; label: string; parentLabel?: string };
export type HomeStats = { subjects: HomeSubjectStats[]; units: HomeUnit[] };

/** 붙여넣은 페이로드를 DB에 넣을 행으로 바꾼 결과. 순수 함수(planApply)가 만들고 DataPort.applyPlan이 한 번에 넣는다. */
export type ApplyPlan = {
  job: AIApplyJob;
  nodes: TreeNodeRow[];
  summaryUpdates: { nodeId: Id; oneLineSummary: string }[];
  blocks: ContentBlock[];
  revisions: BlockRevision[];
  blockPointers: { blockId: Id; currentRevisionId: Id }[]; // 기존 블록의 현재 리비전 교체
  quizzes: Quiz[];
  /** 빈 그림 자리: 그림 파일 없이 Asset 행만 만든다(storagePath ''). 사용자가 캡처를 붙이면 채운다 */
  slots?: { id: Id; key: string; caption: string; source?: string }[]; // source = 답 안의 키(fig_1) — 같이 받은 그림 파일과 짝짓기
  /** 문제 덮어쓰기: 범위의 기존 문제를 은퇴시킨다(지우지 않는다) */
  retireQuizIds?: Id[];
  lectureAppliedId?: Id;
  appliedMaterialIds?: Id[];
  appliedLectureIds?: Id[];
  materialProgress?: { id: Id; from: number; through: number; done: boolean }[];
  /** 다시 반영: 있던 단원의 부모·순서·이름·종류를 바꾼다 (id 유지. 끝단↔다른 종류는 바꾸지 않는다) */
  nodeUpdates?: { id: Id; parentId: Id | null; position: string; kind: TreeNodeRow['kind']; label: string; sources?: SourceRef[] }[];
  /** 다시 반영: 있던 블록을 다른 단원·순서로 옮기거나 키·소주제를 바꾼다 (id 유지 → 달린 기록이 따라온다) */
  blockUpdates?: { id: Id; nodeId: Id; position: string; itemKey?: string; note?: ContentBlock['note'] }[];
  /** 다시 반영에서 빠진 블록·단원. DB는 누군가의 기록이 달린 것은 지우지 않고 남긴다 */
  removeBlockIds?: Id[];
  removeNodeIds?: Id[];
};
