/**
 * DataPort — UI가 데이터에 접근하는 유일한 길. mock(IndexedDB)과 Supabase가 같은 계약을 구현한다.
 * 소유: Lead. 메서드를 바꾸거나 추가하려면 `제안:`.
 */
import type { TextEdit, TextEditTarget, TextEditVersion, MyQuizInput, PresencePerson, PresenceWhere, QuizReport, QuizRequest, QuizShare, UserNote, NoteAnchor, NotePlace, MarkColor,
  AIApplyJob,
  ApplyPlan,
  Asset,
  BlockRevision,
  ClassEvent,
  SubjectCalendar,
  HomeStats,
  ContentBlock,
  ContentDraft,
  Exam,
  Id,
  LectureSession,
  Material,
  MaterialKind,
  Quiz,
  QuizAttempt,
  QuizMemo,
  QuizUserState,
  MaterialPage,
  Subject,
  SubjectSnapshot,
  TextMark,
} from '../types/schema';

/** 본문(지문 · 선지 · 해설)이 아직 없는 문제. 숙련도 · 문제집 묶음 · 시험 범위를 세는 칸만 */
export type QuizSummary = Pick<Quiz,
  'id' | 'subjectId' | 'nodeId' | 'coveredNodeIds' | 'blockIds' | 'format' | 'source' | 'pastExamLabel' | 'book' | 'authorId' | 'share' | 'retired' | 'contentHash' | 'createdAt'>;
/** 문제 본문. id로 QuizSummary에 붙인다 (src/data/quizBodies) */
export type QuizBody = Pick<Quiz, 'id' | 'contentHash' | 'question' | 'assetKey' | 'choices' | 'answerIndex' | 'acceptedAnswers' | 'explanation'>;
/** 문제를 뺀 나머지 — 개념 · 목차 · 필기처럼 문제 본문이 필요 없는 화면이 받는 모양 */
export type SnapshotBase = Omit<SubjectSnapshot, 'quizzes'>;
/** 과목 화면이 먼저 받는 것 — 문제는 본문 없이, lectures는 비워 온다(과목 화면은 수업 기록을 쓰지 않는다) */
export type StudySnapshot = SnapshotBase & { quizzes: QuizSummary[] };

/** 과목 정보에서 고칠 수 있는 칸 */
type SubjectFields = 'name' | 'schedule' | 'termYear' | 'termSeason' | 'termStart' | 'termEnd' | 'code' | 'section' | 'professor' | 'sortOrder' | 'published' | 'penEnabled' | 'mathEnabled';
export type NewSubjectInput = Pick<Subject, 'name' | 'schedule'> & Partial<Pick<Subject, SubjectFields>> & {
    exams?: Omit<Exam, 'id' | 'subjectId'>[];
  };

export type SubjectPatch = Partial<Pick<Subject, SubjectFields>>;
/** 🔍 공개 과목 담기 판의 한 줄: 지금 공개된 남의 과목 + 만든 사람 닉네임 + 내가 담았는지 (2026-12-08) */
export type PublicSubject = Pick<Subject, 'id' | 'name' | 'ownerId' | 'createdAt'> & Partial<Pick<Subject, 'code' | 'section' | 'professor' | 'termYear' | 'termSeason'>> & {
  ownerName: string;
  added: boolean;
};
/** 과목을 고치는 사람 한 줄 — 주인(owner) 또는 함께 만드는 사람(editor). 닉네임만 (2026-12-12 역할 층) */
export type SubjectMember = { userId: Id; nickname: string; role: 'owner' | 'editor' };
/** 자유 그룹 — 만든 사람이 담당. 든 과목은 그룹 사람 모두가 읽는다 (2026-12-12 역할 층) */
export type StudyGroup = {
  id: Id;
  name: string;
  leaderId: Id;
  isLeader: boolean;
  members: { userId: Id; nickname: string; leader: boolean }[];
  subjects: { id: Id; name: string; ownerId: Id; ownerName: string }[];
};
/** 포스트잇 고치기: 안 준 칸은 그대로 */
export type NotePatch = { markdown?: string; mediaPaths?: string[]; color?: MarkColor; place?: NotePlace };

/**
 * ▶ 이어서 — 사람 · 과목 · 유형(ox · mc3 · mc5)마다 한 줄 (quiz_resume, 6단계). 폰에서 풀던 걸 PC에서 이어 간다.
 * 문제집 · 묶음은 화면이 정한 글자(features/subject/quiz/books.ts) — 화면이 읽을 때 다시 검사한다.
 */
export type ResumeFormat = 'ox' | 'mc3' | 'mc5';
/** 문제 패널에서 고른 값 (고른 단계까지만) */
export type QuizPickState = { scopeIds: Id[]; book?: string; bucket?: string; openBook?: boolean };
/** 풀던 자리: 시작할 때 고른 값 + 정해진 문제 순서 + 지금 문제 */
export type QuizRunState = { scopeIds: Id[]; book: string; bucket: string; openBook: boolean; order: Id[]; quizId: Id };
export type QuizResumeRow = { format: ResumeFormat; pick?: QuizPickState; run?: QuizRunState; runAt?: string; updatedAt: string };
/** 저장: 준 칸만 바꾼다. run: null = 다 풀어서 이어 갈 것이 없다 */
export type QuizResumePatch = { pick?: QuizPickState; run?: QuizRunState | null };

/**
 * 요금제 (무료 · 플러스 · 프로). 숫자는 서버(server/src/config/plans.ts) 한 곳에만 있고 화면은 받은 값으로 그린다.
 * mock은 서버가 없어 같은 값을 따로 들고 있다(data/mock/billing.ts — 테스트가 두 표를 견준다).
 */
export type PlanId = 'free' | 'plus' | 'pro';
export type PlanInfo = { id: PlanId; name: string; /** 30일 이용권 값(원) */ price: number; /** AI에게 물어보기 하루 횟수 */ aiPerDay: number; /** 과목 하나의 용량(MB) */ storageMb: number; /** 만들 수 있는 과목 수 */ subjects: number };
export type Billing = {
  plans: PlanInfo[];
  /** 이용권 하나의 길이(일) */
  passDays: number;
  /** 지금 내 요금제와 끝나는 때(무료는 null) */
  current: { plan: PlanId; endsAt: string | null };
  /** AI에게 물어보기: 서버에 키가 있는가(없으면 "준비 중") · 오늘 쓴 횟수 · 하루 한도 */
  ai: { ready: boolean; usedToday: number; limit: number };
  /** 테스트 결제: 서버에 테스트 결제 키가 있는가(없으면 "준비 중"). mock = 서버 없이 흐름만 보는 가짜 결제 */
  pay: { ready: boolean; mock?: boolean };
};
/** 살 수 있는 요금제 (무료는 사지 않는다) */
export type PaidPlanId = Exclude<PlanId, 'free'>;
/**
 * 결제 주문 — 금액은 서버가 정한다(화면은 요금제 이름만 보낸다). 이 값으로 결제창을 연다.
 * mock: true면 결제창이 없다 — 화면이 바로 성공 화면으로 간다(서버 없이 흐름을 볼 때).
 */
export type PayOrder = { orderId: string; orderName: string; amount: number; customerKey: string; mock?: boolean };
/** 결제창에서 돌아온 값 (성공 주소에 붙어 온다) */
export type PayReturn = { paymentKey: string; orderId: string; amount: number };
/** 승인 결과: 지금 내 요금제와 끝나는 때. already = 이미 켜져 있던 주문(새로 고침) */
export type PayResult = { plan: PlanId; endsAt: string | null; already: boolean };
/** AI 답이 끝났을 때: 오늘 남은 횟수 · 하루 한도 · 수업 자료를 근거로 했는가 · 근거로 쓴 개념 블록 */
export type AskDone = { remaining: number; limit: number; grounded: boolean; sourceBlockIds: Id[] };

export interface DataPort {
  currentUserId(): Promise<Id>;

  // 요금제 · AI에게 물어보기
  getBilling(): Promise<Billing>;
  /**
   * 답을 확인한 문제 하나에 대해 묻는다(질문 300자까지). 답은 조각으로 흘러오고 onText가 조각마다 불린다.
   * 문제 · 내가 고른 답 · 근거 글은 서버가 DB에서 찾는다 — 화면은 문제 id와 질문만 보낸다. 답은 저장하지 않는다.
   * 실패하면 던진다(횟수는 깎이지 않는다). signal로 도중에 그만둘 수 있다.
   */
  askQuiz(quizId: Id, question: string, onText: (text: string) => void, signal?: AbortSignal): Promise<AskDone>;
  /** 30일 이용권 주문을 만든다. 테스트 결제만 — 실제 돈은 움직이지 않는다 */
  startPayment(plan: PaidPlanId): Promise<PayOrder>;
  /** 결제창에서 돌아온 값을 서버에 넘겨 승인한다. 서버가 주문의 금액과 견준다. 같은 값을 두 번 보내도 이용권은 한 번만 켜진다 */
  confirmPayment(input: PayReturn): Promise<PayResult>;

  // 과목·시험
  listSubjects(): Promise<Subject[]>;
  createSubject(input: NewSubjectInput): Promise<Subject>;
  updateSubject(id: Id, patch: SubjectPatch): Promise<Subject>;
  deleteSubject(id: Id): Promise<void>;
  saveExam(exam: Omit<Exam, 'id'> & { id?: Id }): Promise<Exam>;
  deleteExam(id: Id): Promise<void>;
  /** 🔍 공개 과목 담기: 담을 수 있는 과목(남의 공개 과목) · 담기 · 빼기. 홈(listSubjects)은 내 과목 + 담은 과목 */
  listPublicSubjects(): Promise<PublicSubject[]>;
  setShelf(subjectId: Id, on: boolean): Promise<void>;
  /** 공개 신청(on) · 신청 취소(off). 공개된 과목을 내리는 건 updateSubject({ published: false }). 관리자 본인 과목은 신청 = 바로 공개 */
  requestPublish(subjectId: Id, on: boolean): Promise<Subject>;
  /** 함께 만드는 사람 (2026-12-12 역할 층): 목록은 주인 · 함께 만드는 사람이 본다. 넣기는 주인이 이메일로, 빼기는 주인 · 본인(나가기) */
  listSubjectMembers(subjectId: Id): Promise<SubjectMember[]>;
  addSubjectMember(subjectId: Id, email: string): Promise<SubjectMember>;
  removeSubjectMember(subjectId: Id, userId: Id): Promise<void>;
  /** 내 과목을 내가 든 그룹에 넣기 · 빼기(null) — 주인만 */
  setSubjectGroup(subjectId: Id, groupId: Id | null): Promise<void>;
  /** 자유 그룹: 내가 든 그룹 · 만들기(만든 사람 = 담당) · 지우기(담당) · 사람 넣기(담당, 이메일) · 빼기(담당 · 본인) · 과목 빼기(담당) */
  listGroups(): Promise<StudyGroup[]>;
  createGroup(name: string): Promise<StudyGroup>;
  deleteGroup(groupId: Id): Promise<void>;
  addGroupMember(groupId: Id, email: string): Promise<void>;
  removeGroupMember(groupId: Id, userId: Id): Promise<void>;
  removeGroupSubject(groupId: Id, subjectId: Id): Promise<void>;
  /** 1열·2열 순서: 이 순서대로 sortOrder를 0, 1, 2…로 */
  reorderSubjects(ids: Id[]): Promise<void>;
  // 달력: 휴강·보강·시간 변경
  saveClassEvent(input: Omit<ClassEvent, 'id' | 'createdAt'> & { id?: Id }): Promise<ClassEvent>;
  deleteClassEvent(id: Id): Promise<void>;

  /** 과목 하나를 그리는 데 필요한 전부 (attempts·quizStates는 현재 사용자 것만) */
  getSnapshot(subjectId: Id): Promise<SubjectSnapshot>;
  /** 과목 화면용: getSnapshot에서 문제 본문과 수업 기록을 뺀 것. 본문은 getQuizBodies로 뒤이어 받는다 */
  getStudySnapshot(subjectId: Id): Promise<StudySnapshot>;
  /** 보이는 문제의 본문 (getSnapshot과 같은 거르기) */
  getQuizBodies(subjectId: Id): Promise<QuizBody[]>;
  /** 홈 카드 · 달력: 보이는 과목마다 과목 · 시험 · 수업 일정 · 수업 기록(내 과목만). 요청 한 번 */
  listSubjectCalendars(): Promise<SubjectCalendar[]>;
  /**
   * 홈 요약: 보이는 과목마다 지금 쓰는 문제(id · 해시)와 내 풀이 줄, 그리고 unitIds(지난번 보던 단원)의 이름. 요청 한 번.
   * 본인 기록만 온다. 셈은 화면이 src/core로 한다(푼 수 · 틀린 수 · 날짜별 풀이)
   */
  getHomeStats(unitIds: Id[]): Promise<HomeStats>;

  // 목차 직접 편집 (AI는 추가만 하고, 이름 변경·삭제는 사용자가 한다)
  renameNode(id: Id, label: string): Promise<void>;
  /** 같은 부모(null = 최상위) 아래 형제 전부의 새 순서 — 홈의 과목 순서처럼 통째로 */
  reorderNodes(subjectId: Id, parentId: Id | null, ids: Id[]): Promise<void>;
  deleteNode(id: Id): Promise<void>; // 아래 노드·블록까지. 기록이 있는 문제는 retired 처리

  // 콘텐츠 (직접 수정·되돌리기·포스트잇)
  saveRevision(input: {
    blockId: Id;
    draft: ContentDraft;
    source: 'user-edit' | 'restore';
    baseRevisionId: Id;
  }): Promise<BlockRevision>;
  listRevisions(blockId: Id): Promise<BlockRevision[]>; // 최신이 먼저
  createPostit(nodeId: Id, draft: ContentDraft): Promise<ContentBlock>;
  deleteBlock(id: Id): Promise<void>;

  // 자료·그림
  /** 자료 보관함: 뽑은 글자(pages)와 원본 파일(file)을 함께 저장한다 */
  /** file = 원본 한 덩어리, parts = 큰 원본을 쪽 범위로 나눈 조각들 (둘 중 하나) */
  createMaterial(input: { subjectId: Id; name: string; kind: MaterialKind; pageCount: number; pages?: Material['pages']; file?: Blob; parts?: { from: number; through: number; blob: Blob }[] }): Promise<Material>;
  /** 쪽별 글자 (from~to쪽, 없으면 전부) */
  getMaterialPages(id: Id, from?: number, to?: number): Promise<MaterialPage[]>;
  /** 글자 0자 PDF: 글자 인식으로 읽은 쪽 글·받은 교정을 넣는다 (같은 쪽 번호는 새 것으로). 주인만 */
  saveMaterialPages(id: Id, pages: MaterialPage[]): Promise<void>;
  /** 과목 저장 공간: 쓴 바이트 · 한도(MB, 기본 250 — 관리자가 늘린다). 주인·관리자만 */
  getSubjectStorage(subjectId: Id): Promise<{ usedBytes: number; limitMb: number }>;
  deleteMaterial(id: Id): Promise<void>;
  /** 원본 파일 내려받기용 URL. 원본이 없으면 '' */
  /** 원본 내려받기 주소. part = fileParts의 순번(0부터), 조각이 없으면 무시 */
  getMaterialFileUrl(material: Material, part?: number): Promise<string>;
  uploadAsset(input: {
    subjectId: Id;
    key: string;
    blob: Blob;
    caption?: string;
  }): Promise<Asset>;
  /** 빈 그림 자리(storagePath '')나 기존 그림에 파일을 넣는다. 캡처를 붙여 넣을 때 쓴다 */
  fillAsset(asset: Asset, blob: Blob): Promise<Asset>;
  /** 화면에 쓸 URL (Supabase는 서명 URL, mock은 object URL). 빈 자리면 '' */
  getAssetUrl(asset: Asset): Promise<string>;

  // 펜툴 (형광펜·밑줄) — 현재 사용자 것만
  listMarks(subjectId: Id): Promise<TextMark[]>;
  addMark(input: Omit<TextMark, 'id' | 'userId' | 'createdAt'>): Promise<TextMark>;
  deleteMarks(ids: Id[]): Promise<void>;

  // 내 포스트잇 (개인 메모, user_notes) — 현재 사용자 것만
  /** ✏️ 내 화면 글 (누구 과목이든 나만 고쳐 본다) */
  listTextEdits(subjectId: Id): Promise<TextEdit[]>;
  saveTextEdit(subjectId: Id, target: TextEditTarget, text: string): Promise<TextEdit>;
  /** 🕘에서 '원래 글'로 (내 것을 걷어 공식 글을 다시 본다). 내 버전들은 남는다 */
  deleteTextEdit(subjectId: Id, target: TextEditTarget): Promise<void>;
  /** 🕘 내 버전 (최신이 먼저). saveTextEdit 할 때마다 저절로 쌓인다 */
  listTextEditVersions(subjectId: Id, target: TextEditTarget): Promise<TextEditVersion[]>;
  listNotes(subjectId: Id): Promise<UserNote[]>;
  addNote(input: { subjectId: Id; nodeId: Id; markdown: string; anchor?: NoteAnchor; mediaPaths?: string[]; color?: MarkColor; place?: NotePlace }): Promise<UserNote>;
  /** 안 준 칸은 그대로. mediaPaths에서 빠진 그림은 파일도 지운다 */
  updateNote(id: Id, patch: NotePatch): Promise<UserNote>;
  /** 포스트잇 그림 올리기 → Storage 경로. 경로를 addNote·updateNote의 mediaPaths에 넣어야 메모에 붙는다 */
  uploadNoteImage(subjectId: Id, blob: Blob): Promise<string>;
  /** 포스트잇 그림 화면용 URL. 못 받으면 '' */
  getNoteImageUrl(subjectId: Id, path: string): Promise<string>;
  deleteNote(id: Id): Promise<void>;

  // 문제
  retireQuiz(id: Id): Promise<void>;

  // 내가 만드는 문제 — 열람자도. 만든 문제는 나만, 공유 신청 → 관리자 승인이면 모두
  addMyQuizzes(subjectId: Id, quizzes: MyQuizInput[]): Promise<Id[]>;
  setMyQuizShare(quizId: Id, share: Extract<QuizShare, 'requested' | 'private'>): Promise<void>;
  retireMyQuiz(quizId: Id): Promise<void>;
  /** 관리자: 공유 신청 목록 · 승인/거절 */
  listQuizRequests(): Promise<QuizRequest[]>;

  /** 접속 상태 알리기: 보는 곳이 바뀔 때 부르면, 화면이 열려 있는 동안 1분마다 다시 알린다 (mock은 아무것도 안 함) */
  reportPresence(where: PresenceWhere | null): void;
  /** 접속 현황: 지금(2분 30초 안) 접속 중인 사람의 닉네임 · 과목 · 단원 — 아주대 계정 누구나 (2026-12-13) */
  listPresence(): Promise<PresencePerson[]>;
  reviewQuiz(quizId: Id, approve: boolean): Promise<void>;
  /** 🚩 신고: 누구나 · 관리자: 열린 신고 목록과 처리(retire = 문제 내리기, dismiss = 그대로 두고 닫기) */
  reportQuiz(quizId: Id, message: string): Promise<void>;
  listQuizReports(): Promise<QuizReport[]>;
  resolveQuizReport(reportId: Id, action: 'retire' | 'dismiss'): Promise<void>;
  /** 선지를 고를 때마다 한 줄. solveId는 풀이를 시작할 때 화면이 만든 UUID(한 풀이 동안 같음) */
  addAttempt(input: Pick<QuizAttempt, 'quizId' | 'solveId' | 'selectedChoice' | 'isCorrect' | 'peeked' | 'contentHash'>): Promise<QuizAttempt>;
  saveQuizUserState(input: { quizId: Id; bookmarked?: boolean }): Promise<QuizUserState>;
  /** 연습장 한 장 저장(같은 id면 덮어씀). 글은 비어 있지 않아야 한다 */
  saveQuizMemo(input: Pick<QuizMemo, 'id' | 'quizId' | 'text'>): Promise<QuizMemo>;
  deleteQuizMemo(id: Id): Promise<void>;
  /** ▶ 이어서: 이 과목의 내 것 (유형마다 하나, 많아야 셋). 두 기기에서 같이 풀면 마지막에 저장한 쪽이 이긴다 */
  listQuizResume(subjectId: Id): Promise<QuizResumeRow[]>;
  saveQuizResume(subjectId: Id, format: ResumeFormat, patch: QuizResumePatch): Promise<QuizResumeRow>;

  // 수업 기록
  saveLectureSession(
    input: Pick<LectureSession, 'subjectId' | 'date' | 'liveScratchpad' | 'transcriptText'> & Partial<Pick<LectureSession, 'recording'>> & { id?: Id },
  ): Promise<LectureSession>;
  deleteLectureSession(id: Id): Promise<void>;

  // AI 반영 (구분자 텍스트 → ApplyPlan)
  /** 한 번에(트랜잭션) 넣는다. figures는 호출 전에 uploadAsset으로 올려 둔다 */
  applyPlan(plan: ApplyPlan): Promise<AIApplyJob>;
  /** 다시 반영 미리보기: 빼려는 블록·단원 중 누군가의 기록(펜·포스트잇·내 화면 글)이 달려 DB가 남길 것 */
  keptOnReapply(subjectId: Id, blockIds: Id[], nodeIds: Id[]): Promise<{ blocks: Id[]; nodes: Id[] }>;
  undoApplyJob(jobId: Id): Promise<void>;
  listApplyJobs(subjectId: Id): Promise<AIApplyJob[]>; // 최신이 먼저

  // 🪄 마술봉 작업대 (과목 주인만) — 가공 데이터·쓰기로 한 결과 파일. 모양은 features/subject/make/workbench.ts
  getWorkbench(subjectId: Id): Promise<{ data: Record<string, unknown>; updatedAt: string | null }>;
  /** 통째로 저장. base = 마지막으로 읽은 updatedAt — 그 사이 다른 곳에서 바꿨으면 실패한다 */
  saveWorkbench(subjectId: Id, data: Record<string, unknown>, base: string | null): Promise<{ updatedAt: string }>;
  /** 가공에서 알게 된 쪽 보정(책 쪽 = PDF 쪽 − pageOffset)·주차만 고친다 */
  updateMaterial(id: Id, patch: { pageOffset?: number | null; week?: number | null }): Promise<void>;
}
