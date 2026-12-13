/**
 * DataPort의 mock 구현 — 브라우저 IndexedDB에 저장. 서버 없이 MVP를 바로 써 볼 수 있다.
 * 소유: Lead. D2의 Supabase 구현과 같은 동작이어야 한다(계약 테스트).
 */
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';
import type { UserNote,
  AIApplyJob,
  Asset,
  BlockRevision,
  ClassEvent,
  ContentBlock,
  Exam,
  Id,
  LectureSession,
  Material,
  Quiz,
  QuizAttempt,
  QuizMemo,
  QuizUserState,
  TextEdit,
  TextEditVersion,
  TextMark,
  Subject,
  SubjectSnapshot,
  TreeNodeRow,
} from '../../types/schema';
import type { DataPort, QuizResumeRow, StudyGroup, SubjectMember } from '../port';
import { MOCK_USER_ID, createSeed } from './seed';
import { positionsBetween } from '../../core/position';
import { bodyOf, studyOf } from '../quizBodies';
import { examUnitIds } from '../../core/examQuizzes';
import { workbookQuizzes } from '../../core/workbook';
import { BILLING_KEY, MAX_QUESTION, billingOf, doneOf, drip, fakeAnswer, mockConfirm, mockOrder, settle, type MockBillingState } from './billing';

type MockDb = {
  version: 1;
  subjects: Subject[];
  exams: Exam[];
  nodes: TreeNodeRow[];
  blocks: ContentBlock[];
  revisions: BlockRevision[];
  assets: Asset[];
  materials: Material[];
  quizzes: Quiz[];
  attempts: QuizAttempt[];
  quizStates: QuizUserState[];
  quizMemos?: QuizMemo[]; // 나중에 생긴 칸이라 예전 저장본에는 없다
  lectures: LectureSession[];
  jobs: AIApplyJob[];
  classEvents?: ClassEvent[]; // 나중에 생긴 칸이라 예전 저장본에는 없다
  marks?: TextMark[]; // 나중에 생긴 칸이라 예전 저장본에는 없다
  edits?: TextEdit[]; // ✏️ 내 화면 글 (나중에 생긴 칸)
  editVersions?: (TextEditVersion & { subjectId: Id })[]; // 🕘 내 버전 (나중에 생긴 칸)
  notes?: UserNote[]; // 나중에 생긴 칸이라 예전 저장본에는 없다
  shelf?: Id[]; // 🔍 담은 남의 공개 과목 (나중에 생긴 칸)
  // 함께 만드는 사람 · 자유 그룹 (2026-12-12 역할 층, 나중에 생긴 칸). mock엔 사람이 나 하나라 넣은 사람은 이름만 있는 가짜
  members?: (SubjectMember & { subjectId: Id })[];
  groups?: StudyGroup[];
};
/** mock: 이메일 앞 아이디를 닉네임으로 쓰는 가짜 사람 (같은 이메일 = 같은 사람) */
const mockPerson = (email: string) => {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@ajou\.ac\.kr$/.test(e)) throw new Error('그 이메일로 로그인한 아주대 계정이 없어요.');
  return { userId: `mock-${e}`, nickname: e.split('@')[0]! };
};

// ── 다시 반영 (DB apply_plan·mend_quizzes와 같은 규칙, 20261208100000_reapply_keep_ids)
const blockHasRecords = (d: MockDb, id: Id) =>
  (d.marks ?? []).some((m) => m.blockId === id) || (d.notes ?? []).some((n) => n.blockId === id) || (d.edits ?? []).some((e) => e.blockId === id) || (d.editVersions ?? []).some((e) => e.blockId === id);
const nodeHasRecords = (d: MockDb, id: Id) =>
  (d.notes ?? []).some((n) => n.nodeId === id) || (d.edits ?? []).some((e) => e.nodeId === id) || (d.editVersions ?? []).some((e) => e.nodeId === id);
const blockKeeps = (d: MockDb, id: Id) => blockHasRecords(d, id) || d.blocks.some((s) => s.anchorBlockId === id && blockHasRecords(d, s.id));
/** 옮겨진 항목을 묻는 문제는 새 단원으로, 사라진 단원·항목을 가리키는 살아 있는 문제는 숨긴다 → 숨긴 id */
function mendQuizzes(d: MockDb, subjectId: Id, moved: Set<Id>): Id[] {
  const blocks = new Map(d.blocks.map((b) => [b.id, b]));
  const nodes = new Set(d.nodes.map((n) => n.id));
  const cut: Id[] = [];
  for (const q of d.quizzes.filter((x) => x.subjectId === subjectId && !x.retired)) {
    const ids = q.blockIds ?? [];
    const whole = ids.length > 0 && ids.every((id) => blocks.has(id));
    if (whole && (ids.some((id) => moved.has(id)) || !nodes.has(q.nodeId))) {
      q.nodeId = blocks.get(ids[0]!)!.nodeId;
      q.coveredNodeIds = [...new Set(ids.map((id) => blocks.get(id)!.nodeId))];
    }
    if (!nodes.has(q.nodeId) || ids.some((id) => !blocks.has(id))) { q.retired = true; cut.push(q.id); }
  }
  return cut;
}

/** 저장소 추상화: 브라우저는 IndexedDB, 테스트는 메모리 */
export type KeyValueStore = {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
};

export const indexedDbStore: KeyValueStore = { get: idbGet, set: idbSet, del: idbDel };

export function memoryStore(): KeyValueStore {
  const map = new Map<string, unknown>();
  return {
    get: async <T,>(k: string) => map.get(k) as T | undefined,
    set: async (k, v) => void map.set(k, v),
    del: async (k) => void map.delete(k),
  };
}

const DB_KEY = 'wingwing:mock:v1';

/** 11-15 전에 브라우저에 저장된 목 기록: 한 줄 = 풀이 하나(서버 마이그레이션과 같은 규칙) */
function upgrade(d: MockDb): MockDb {
  d.attempts = d.attempts.map((a) => ({ ...a, solveId: a.solveId ?? a.id, peeked: a.peeked ?? false }));
  return d;
}
const blobKey = (assetId: Id) => `wingwing:asset:${assetId}`;
const materialKey = (materialId: Id) => `wingwing:material:${materialId}`;

export type MockPortOptions = { store?: KeyValueStore; seed?: boolean; uuid?: () => Id; now?: () => string; /** 가짜 AI 답의 조각 사이 쉬는 시간(ms). 테스트는 0 */ answerDelayMs?: number };

export function createMockPort(options: MockPortOptions = {}): DataPort & { reset(): Promise<void> } {
  const store = options.store ?? indexedDbStore;
  const uuid = options.uuid ?? (() => crypto.randomUUID());
  const now = options.now ?? (() => new Date().toISOString());
  const fresh = (): MockDb => ({
    version: 1,
    ...(options.seed === false
      ? { subjects: [], exams: [], nodes: [], blocks: [], revisions: [], assets: [], materials: [], quizzes: [], attempts: [], quizStates: [], lectures: [] }
      : createSeed()),
    jobs: [],
  });

  let loaded: Promise<MockDb> | null = null;
  const db = () => (loaded ??= store.get<MockDb>(DB_KEY).then(async (d) => {
    if (d) return upgrade(d);
    const first = fresh();
    // 로컬에서 생명과학 집중모드를 보는 길: npx vite --mode bio. 배포 빌드에서는 이 줄이 통째로 빠진다
    if (import.meta.env.MODE === 'bio' && first.subjects[0]) {
      const { bioSubject, bioNewSubject } = await import('./bioFixture');
      const subject = { ...first.subjects[0], id: '00000000-0000-4000-8000-100000000002', name: '생명과학' };
      const fresh = { ...first.subjects[0], id: '00000000-0000-4000-8000-100000000003', name: '생명과학 NEW' };
      for (const [s, bio] of [[fresh, bioNewSubject(fresh.id)], [subject, bioSubject(subject.id)]] as const) {
        first.subjects.unshift(s);
        first.nodes.push(...bio.nodes); first.blocks.push(...bio.blocks); first.revisions.push(...bio.revisions); first.quizzes.push(...bio.quizzes);
      }
    }
    return first;
  }));
  const save = async () => store.set(DB_KEY, await db());
  const urlCache = new Map<Id, string>();

  /** 쓰기 작업: 수정 후 저장. 실패하면 메모리 상태도 되돌리기 위해 복사본에서 작업한다. */
  async function write<T>(fn: (d: MockDb) => T): Promise<T> {
    const current = await db();
    const draft = structuredClone(current);
    const result = fn(draft);
    Object.assign(current, draft);
    await save();
    return result;
  }

  const must = <T,>(value: T | undefined, what: string): T => {
    if (value === undefined) throw new Error(`${what}을(를) 찾지 못했습니다.`);
    return value;
  };

  const descendants = (d: MockDb, id: Id): Set<Id> => {
    const out = new Set<Id>([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of d.nodes) {
        if (n.parentId && out.has(n.parentId) && !out.has(n.id)) {
          out.add(n.id);
          grew = true;
        }
      }
    }
    return out;
  };

  /** 기록이 있는 문제는 은퇴, 없으면 삭제 */
  const removeQuizzes = (d: MockDb, ids: Set<Id>) => {
    const attempted = new Set(d.attempts.map((a) => a.quizId));
    d.quizzes = d.quizzes
      .filter((q) => !ids.has(q.id) || attempted.has(q.id))
      .map((q) => (ids.has(q.id) ? { ...q, retired: true } : q));
  };

  const port: DataPort & { reset(): Promise<void> } = {
    async reset() {
      loaded = Promise.resolve(fresh());
      await save();
    },

    async currentUserId() {
      return MOCK_USER_ID;
    },

    async listSubjects() {
      // 서버와 같게: 내 과목(1열 순서 → 만든 순서) 다음에 남의 공개 과목 전부 (담지 않아도 뜬다, 2026-12-13)
      const d = await db();
      const order = (a: Subject, b: Subject) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || a.createdAt.localeCompare(b.createdAt);
      return [
        ...d.subjects.filter((s) => s.ownerId === MOCK_USER_ID).sort(order).map((s) => ({ ...s, myRole: 'owner' as const })),
        ...d.subjects.filter((s) => s.ownerId !== MOCK_USER_ID && s.published).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((s) => ({ ...s, myRole: 'public' as const })),
      ];
    },

    async listPublicSubjects() {
      const d = await db();
      const shelf = new Set(d.shelf ?? []);
      return d.subjects.filter((s) => s.ownerId !== MOCK_USER_ID && s.published)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((s) => ({ id: s.id, name: s.name, ownerId: s.ownerId, createdAt: s.createdAt, code: s.code, section: s.section, professor: s.professor, termYear: s.termYear, termSeason: s.termSeason, ownerName: s.ownerName ?? '익명', added: shelf.has(s.id) }));
    },

    setShelf: (subjectId, on) =>
      write((d) => {
        const rest = (d.shelf ?? []).filter((id) => id !== subjectId);
        d.shelf = on ? [...rest, subjectId] : rest;
      }),

    async listSubjectMembers(subjectId) {
      const d = await db();
      const s = must(d.subjects.find((x) => x.id === subjectId), '과목');
      return [{ userId: s.ownerId, nickname: '나', role: 'owner' as const }, ...(d.members ?? []).filter((m) => m.subjectId === subjectId).map((m) => ({ userId: m.userId, nickname: m.nickname, role: m.role }))];
    },
    addSubjectMember: (subjectId, email) =>
      write((d) => {
        const p = mockPerson(email);
        const m = { subjectId, ...p, role: 'editor' as const };
        d.members = [...(d.members ?? []).filter((x) => !(x.subjectId === subjectId && x.userId === p.userId)), m];
        return { userId: m.userId, nickname: m.nickname, role: m.role };
      }),
    removeSubjectMember: (subjectId, userId) => write((d) => void (d.members = (d.members ?? []).filter((m) => !(m.subjectId === subjectId && m.userId === userId)))),
    setSubjectGroup: (subjectId, groupId) =>
      write((d) => {
        const s = must(d.subjects.find((x) => x.id === subjectId), '과목');
        s.groupId = groupId ?? undefined;
        for (const g of d.groups ?? []) g.subjects = g.subjects.filter((x) => x.id !== subjectId);
        const g = (d.groups ?? []).find((x) => x.id === groupId);
        if (g) g.subjects.push({ id: s.id, name: s.name, ownerId: s.ownerId, ownerName: '나' });
      }),
    listGroups: async () => structuredClone((await db()).groups ?? []),
    createGroup: (name) =>
      write((d) => {
        const g: StudyGroup = { id: uuid(), name: name.trim(), leaderId: MOCK_USER_ID, isLeader: true, members: [{ userId: MOCK_USER_ID, nickname: '나', leader: true }], subjects: [] };
        d.groups = [...(d.groups ?? []), g];
        return g;
      }),
    deleteGroup: (groupId) =>
      write((d) => {
        d.groups = (d.groups ?? []).filter((g) => g.id !== groupId);
        for (const s of d.subjects) if (s.groupId === groupId) s.groupId = undefined;
      }),
    addGroupMember: (groupId, email) =>
      write((d) => {
        const g = must((d.groups ?? []).find((x) => x.id === groupId), '그룹');
        const p = mockPerson(email);
        if (!g.members.some((m) => m.userId === p.userId)) g.members.push({ ...p, leader: false });
      }),
    removeGroupMember: (groupId, userId) =>
      write((d) => {
        const g = must((d.groups ?? []).find((x) => x.id === groupId), '그룹');
        g.members = g.members.filter((m) => m.userId !== userId);
      }),
    removeGroupSubject: (groupId, subjectId) =>
      write((d) => {
        const g = must((d.groups ?? []).find((x) => x.id === groupId), '그룹');
        g.subjects = g.subjects.filter((x) => x.id !== subjectId);
        const s = d.subjects.find((x) => x.id === subjectId);
        if (s?.groupId === groupId) s.groupId = undefined;
      }),

    // mock엔 관리자가 없다 — 신청 칸만 바꾼다 (승인은 서버에서만)
    requestPublish: (id, on) =>
      write((d) => {
        const s = must(d.subjects.find((x) => x.id === id), '과목');
        if (on && s.publishLocked) throw new Error('관리자가 공개를 내린 과목이에요.');
        if (!s.published) s.publishRequestedAt = on ? now() : undefined;
        return s;
      }),

    createSubject: (input) =>
      write((d) => {
        const { exams = [], ...fields } = input;
        const subject: Subject = { ...fields, id: uuid(), ownerId: MOCK_USER_ID, createdAt: now() };
        d.subjects.push(subject);
        for (const e of exams) d.exams.push({ ...e, id: uuid(), subjectId: subject.id });
        return subject;
      }),

    updateSubject: (id, patch) =>
      write((d) => {
        const s = must(d.subjects.find((x) => x.id === id), '과목');
        // 서버와 같게: 공개는 신청 → 승인, 주인은 내리기만 (내리면 신청도 비운다)
        if (patch.published === true) throw new Error('공개는 공개 신청 → 관리자 승인으로 돼요.');
        if (patch.published === false) s.publishRequestedAt = undefined;
        Object.assign(s, patch);
        return s;
      }),

    deleteSubject: (id) =>
      write((d) => {
        const nodeIds = new Set(d.nodes.filter((n) => n.subjectId === id).map((n) => n.id));
        const blockIds = new Set(d.blocks.filter((b) => nodeIds.has(b.nodeId)).map((b) => b.id));
        const quizIds = new Set(d.quizzes.filter((q) => q.subjectId === id).map((q) => q.id));
        d.subjects = d.subjects.filter((s) => s.id !== id);
        d.exams = d.exams.filter((e) => e.subjectId !== id);
        d.nodes = d.nodes.filter((n) => !nodeIds.has(n.id));
        d.blocks = d.blocks.filter((b) => !blockIds.has(b.id));
        d.revisions = d.revisions.filter((r) => !blockIds.has(r.blockId));
        d.assets = d.assets.filter((a) => a.subjectId !== id);
        d.materials = d.materials.filter((m) => m.subjectId !== id);
        d.quizzes = d.quizzes.filter((q) => !quizIds.has(q.id));
        d.attempts = d.attempts.filter((a) => !quizIds.has(a.quizId));
        d.quizStates = d.quizStates.filter((s) => !quizIds.has(s.quizId));
        d.quizMemos = (d.quizMemos ?? []).filter((m) => !quizIds.has(m.quizId));
        d.lectures = d.lectures.filter((l) => l.subjectId !== id);
        d.jobs = d.jobs.filter((j) => j.subjectId !== id);
      }),

    saveExam: (exam) =>
      write((d) => {
        const saved: Exam = { ...exam, id: exam.id ?? uuid() };
        d.exams = [...d.exams.filter((e) => e.id !== saved.id), saved];
        return saved;
      }),

    reorderSubjects: (ids) =>
      write((d) => {
        ids.forEach((id, i) => { const s = d.subjects.find((x) => x.id === id); if (s) s.sortOrder = i; });
      }),

    saveClassEvent: (input) =>
      write((d) => {
        const prev = input.id ? (d.classEvents ?? []).find((c) => c.id === input.id) : undefined;
        const next: ClassEvent = { ...prev, ...input, id: input.id ?? uuid(), createdAt: prev?.createdAt ?? now() };
        d.classEvents = [...(d.classEvents ?? []).filter((c) => c.id !== next.id), next];
        return next;
      }),

    deleteClassEvent: (id) => write((d) => void (d.classEvents = (d.classEvents ?? []).filter((c) => c.id !== id))),

    deleteExam: (id) => write((d) => void (d.exams = d.exams.filter((e) => e.id !== id))),

    async listSubjectCalendars() {
      const subjects = await port.listSubjects();
      return Promise.all(subjects.map(async (s) => {
        const { subject, exams, lectures, classEvents } = await port.getSnapshot(s.id);
        return { subject, exams, lectures, classEvents };
      }));
    },

    // 홈 요약: 서버(home.service)와 같은 모양 — 지금 쓰는 문제의 id · 해시 + 내 풀이 줄 + 단원 이름.
    // 문제는 문제집과 같은 정의(core workbookQuizzes · 시험 범위)로 거른다 — 홈 숫자와 문제집 숫자가 같게
    async getHomeStats(unitIds) {
      const d = await db();
      const subjects = await port.listSubjects();
      const shown = new Set(subjects.map((s) => s.id));
      const subjectOf = new Map(d.quizzes.map((q) => [q.id, q.subjectId]));
      const nodeById = new Map(d.nodes.map((n) => [n.id, n]));
      const scopeOf = (subjectId: Id) => examUnitIds(d.nodes.filter((n) => n.subjectId === subjectId), d.exams.filter((e) => e.subjectId === subjectId));
      return structuredClone({
        subjects: subjects.map((s) => ({
          subjectId: s.id,
          quizzes: workbookQuizzes(d.quizzes.filter((q) => q.subjectId === s.id), scopeOf(s.id)).map((q) => ({ id: q.id, contentHash: q.contentHash })),
          attempts: d.attempts.filter((a) => subjectOf.get(a.quizId) === s.id && a.userId === MOCK_USER_ID),
        })),
        units: unitIds.flatMap((id) => {
          const n = nodeById.get(id);
          if (!n || !shown.has(n.subjectId)) return [];
          const parent = n.parentId ? nodeById.get(n.parentId) : undefined;
          return [{ id: n.id, subjectId: n.subjectId, label: n.label, ...(parent ? { parentLabel: parent.label } : {}) }];
        }),
      });
    },

    // 과목 화면의 나눠 받기 — 서버처럼 본문을 뺀 채로 줘서, 본문 없이 쓰는 곳이 mock에서도 드러난다
    getStudySnapshot: async (subjectId) => studyOf(await port.getSnapshot(subjectId)),
    getQuizBodies: async (subjectId) => (await port.getSnapshot(subjectId)).quizzes.map(bodyOf),

    async getSnapshot(subjectId) {
      const d = await db();
      const subject = must(d.subjects.find((s) => s.id === subjectId), '과목');
      const nodes = d.nodes.filter((n) => n.subjectId === subjectId);
      const nodeIds = new Set(nodes.map((n) => n.id));
      const blocks = d.blocks.filter((b) => nodeIds.has(b.nodeId));
      const revById = new Map(d.revisions.map((r) => [r.id, r]));
      const revisions: SubjectSnapshot['revisions'] = {};
      for (const b of blocks) {
        const r = revById.get(b.currentRevisionId);
        if (r) revisions[b.id] = r;
      }
      const quizzes = d.quizzes.filter((q) => q.subjectId === subjectId);
      const quizIds = new Set(quizzes.map((q) => q.id));
      return structuredClone({
        subject: { ...subject, myRole: subject.ownerId === MOCK_USER_ID ? 'owner' as const : 'public' as const },
        exams: d.exams.filter((e) => e.subjectId === subjectId),
        nodes,
        blocks,
        revisions,
        assets: d.assets.filter((a) => a.subjectId === subjectId),
        // 쪽별 글자는 무거워서 스냅숏에 넣지 않는다 (Supabase와 같게)
        materials: d.materials.filter((m) => m.subjectId === subjectId).map(({ pages: _p, ...m }) => ({ ...m, pageChars: m.pageChars ?? (_p ?? []).map((p) => p.text.length) })),
        quizzes,
        attempts: d.attempts.filter((a) => quizIds.has(a.quizId) && a.userId === MOCK_USER_ID),
        quizStates: d.quizStates.filter((s) => quizIds.has(s.quizId) && s.userId === MOCK_USER_ID),
        quizMemos: (d.quizMemos ?? []).filter((m) => quizIds.has(m.quizId) && m.userId === MOCK_USER_ID),
        lectures: d.lectures.filter((l) => l.subjectId === subjectId),
        classEvents: (d.classEvents ?? []).filter((c) => c.subjectId === subjectId),
      });
    },

    renameNode: (id, label) =>
      write((d) => {
        must(d.nodes.find((n) => n.id === id), '노드').label = label;
      }),

    reorderNodes: (subjectId, parentId, ids) =>
      write((d) => {
        const keys = positionsBetween(null, null, ids.length);
        ids.forEach((id, i) => {
          const n = must(d.nodes.find((x) => x.id === id && x.subjectId === subjectId && (x.parentId ?? null) === parentId), '노드');
          n.position = keys[i]!;
        });
      }),

    deleteNode: (id) =>
      write((d) => {
        const ids = descendants(d, id);
        const blockIds = new Set(d.blocks.filter((b) => ids.has(b.nodeId)).map((b) => b.id));
        d.nodes = d.nodes.filter((n) => !ids.has(n.id));
        d.blocks = d.blocks.filter((b) => !blockIds.has(b.id));
        d.revisions = d.revisions.filter((r) => !blockIds.has(r.blockId));
        removeQuizzes(d, new Set(d.quizzes.filter((q) => ids.has(q.nodeId)).map((q) => q.id)));
      }),

    saveRevision: ({ blockId, draft, source, baseRevisionId }) =>
      write((d) => {
        const block = must(d.blocks.find((b) => b.id === blockId), '블록');
        // 출처는 고쳐 만든 원래 리비전에서 이어받는다 (DB 트리거 keep_revision_sources와 같음)
        const sources = d.revisions.find((r) => r.id === baseRevisionId)?.sources;
        const rev: BlockRevision = { id: uuid(), blockId, markdown: draft.markdown, mediaKeys: draft.mediaKeys, source, baseRevisionId, createdAt: now(), ...(sources?.length ? { sources } : {}) };
        d.revisions.push(rev);
        block.currentRevisionId = rev.id;
        return rev;
      }),

    async listRevisions(blockId) {
      return (await db()).revisions.filter((r) => r.blockId === blockId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    createPostit: (nodeId, draft) =>
      write((d) => {
        const node = must(d.nodes.find((n) => n.id === nodeId), '노드');
        if (node.kind !== 'unit') throw new Error('포스트잇은 끝단(unit)에만 붙일 수 있습니다.');
        const last = d.blocks.filter((b) => b.nodeId === nodeId).map((b) => b.position).sort().at(-1);
        const rev: BlockRevision = { id: uuid(), blockId: uuid(), markdown: draft.markdown, mediaKeys: draft.mediaKeys, source: 'user-edit', createdAt: now() };
        const block: ContentBlock = { id: rev.blockId, nodeId, kind: 'postit', position: `${last ?? 'a'}z`, currentRevisionId: rev.id };
        d.blocks.push(block);
        d.revisions.push(rev);
        return block;
      }),

    deleteBlock: (id) =>
      write((d) => {
        d.blocks = d.blocks.filter((b) => b.id !== id);
        d.revisions = d.revisions.filter((r) => r.blockId !== id);
      }),

    async createMaterial({ file, parts, ...input }) {
      const id = uuid();
      if (parts?.length) for (const [i, p] of parts.entries()) await store.set(`${materialKey(id)}.${i + 1}`, p.blob);
      else if (file) await store.set(materialKey(id), file);
      const kept = !!(parts?.length || file);
      return write((d) => {
        const m: Material = {
          ...input, id, pageChars: (input.pages ?? []).map((p) => p.text.length),
          ...(kept ? { storagePath: `mock://material/${id}` } : {}),
          ...(parts?.length ? { fileParts: parts.map(({ from, through }) => ({ from, through })) } : {}),
          createdAt: now(),
        };
        d.materials.push(m);
        return m;
      });
    },

    // 로컬 흉내: 그 과목 자료 원본 크기만 더한다 (그림·포스트잇 그림은 빼도 충분하다)
    async getSubjectStorage(subjectId) {
      let usedBytes = 0;
      for (const m of (await db()).materials.filter((x) => x.subjectId === subjectId && x.storagePath)) {
        const keys = m.fileParts?.length ? m.fileParts.map((_, i) => `${materialKey(m.id)}.${i + 1}`) : [materialKey(m.id)];
        for (const k of keys) usedBytes += (await store.get<Blob>(k))?.size ?? 0;
      }
      return { usedBytes, limitMb: 250 };
    },

    async getMaterialPages(id, from = 1, to = Infinity) {
      const m = must((await db()).materials.find((x) => x.id === id), '자료');
      return (m.pages ?? []).filter((p) => p.page >= from && p.page <= to);
    },

    saveMaterialPages: (id, pages) =>
      write((d) => {
        const m = must(d.materials.find((x) => x.id === id), '자료');
        const byPage = new Map((m.pages ?? []).map((p) => [p.page, p]));
        for (const p of pages) byPage.set(p.page, p);
        m.pages = [...byPage.values()].sort((a, b) => a.page - b.page);
      }),

    async deleteMaterial(id) {
      const m = (await db()).materials.find((x) => x.id === id);
      await write((d) => void (d.materials = d.materials.filter((x) => x.id !== id)));
      await store.del(materialKey(id));
      for (let i = 1; i <= (m?.fileParts?.length ?? 0); i++) await store.del(`${materialKey(id)}.${i}`);
    },

    async getMaterialFileUrl(material, part = 0) {
      if (!material.storagePath) return '';
      const blob = await store.get<Blob>(material.fileParts?.length ? `${materialKey(material.id)}.${part + 1}` : materialKey(material.id));
      return blob ? URL.createObjectURL(blob) : '';
    },

    // 포스트잇 그림: 경로를 그대로 IndexedDB 키로 쓴다
    async uploadNoteImage(subjectId, blob) {
      const path = `${subjectId}/notes/${MOCK_USER_ID}/${uuid()}`;
      await store.set(path, blob);
      return path;
    },
    async getNoteImageUrl(_subjectId, path) {
      const blob = await store.get<Blob>(path);
      return blob ? URL.createObjectURL(blob) : '';
    },

    async uploadAsset({ blob, ...meta }) {
      const asset: Asset = { ...meta, id: uuid(), storagePath: `mock://${meta.subjectId}/${meta.key}` };
      await store.set(blobKey(asset.id), blob);
      return write((d) => {
        if (d.assets.some((a) => a.subjectId === asset.subjectId && a.key === asset.key)) {
          throw new Error(`그림 키 ${asset.key}가 이미 있습니다.`);
        }
        d.assets.push(asset);
        return asset;
      });
    },

    async fillAsset(asset, blob) {
      urlCache.delete(asset.id);
      await store.set(blobKey(asset.id), blob);
      return write((d) => {
        const a = must(d.assets.find((x) => x.id === asset.id), '그림');
        a.storagePath = `mock://${a.subjectId}/${a.key}`;
        return a;
      });
    },

    async getAssetUrl(asset) {
      if (!asset.storagePath) return '';
      if (asset.storagePath.startsWith('data:')) return asset.storagePath;
      const cached = urlCache.get(asset.id);
      if (cached) return cached;
      const blob = await store.get<Blob>(blobKey(asset.id));
      if (!blob) return '';
      const url = URL.createObjectURL(blob);
      urlCache.set(asset.id, url);
      return url;
    },

    reportPresence: () => {}, // mock은 로그인이 없다
    // 접속 현황: mock은 나 한 사람 (닉네임은 샘플 계정 이름)
    listPresence: async () => [{ nickname: '나', subject: null, unit: null, me: true }],
    reportQuiz: async () => {}, // mock: 신고는 받기만
    listQuizReports: async () => [],
    resolveQuizReport: async () => {},

    // 내 문제 (mock: 로그인 없음 — 만든 사람은 mock 사용자, 승인은 바로 반영)
    addMyQuizzes: (subjectId, quizzes) =>
      write((d) => {
        const unitOf = new Map(d.blocks.map((b) => [b.id, b.nodeId]));
        return quizzes.map((q) => {
          const covered = [...new Set(q.blockIds.map((b) => must(unitOf.get(b), '항목')))];
          const row: Quiz = { ...q, id: uuid(), subjectId, nodeId: covered[0]!, coveredNodeIds: covered, source: 'ai', retired: false, createdAt: now(), authorId: MOCK_USER_ID, share: 'shared' };
          d.quizzes.push(row);
          return row.id;
        });
      }),
    setMyQuizShare: (quizId, share) =>
      write((d) => {
        must(d.quizzes.find((q) => q.id === quizId && q.authorId === MOCK_USER_ID), '내 문제').share = share;
      }),
    retireMyQuiz: (quizId) =>
      write((d) => {
        must(d.quizzes.find((q) => q.id === quizId && q.authorId === MOCK_USER_ID), '내 문제').retired = true;
      }),
    listQuizRequests: async () => (await db()).quizzes.filter((q) => q.share === 'requested' && !q.retired).map((q) => ({ ...q, author: { name: '나', email: 'mock' } })),
    reviewQuiz: (quizId, approve) =>
      write((d) => {
        must(d.quizzes.find((q) => q.id === quizId), '문제').share = approve ? 'shared' : 'rejected';
      }),

    retireQuiz: (id) =>
      write((d) => {
        must(d.quizzes.find((q) => q.id === id), '문제').retired = true;
      }),

    addAttempt: (input) =>
      write((d) => {
        // 서버와 같은 규칙: 한 풀이(solveId)의 줄은 한 문제 것
        if (d.attempts.some((x) => x.solveId === input.solveId && x.quizId !== input.quizId)) throw new Error('다른 풀이의 solveId입니다.');
        const a: QuizAttempt = { ...input, peeked: input.peeked ?? false, id: uuid(), userId: MOCK_USER_ID, at: now() };
        d.attempts.push(a);
        return a;
      }),

    listMarks: async (subjectId) => ((await db()).marks ?? []).filter((m) => m.subjectId === subjectId && m.userId === MOCK_USER_ID),
    addMark: (input) =>
      write((d) => {
        const mark: TextMark = { ...input, id: uuid(), userId: MOCK_USER_ID, createdAt: now() };
        d.marks = [...(d.marks ?? []), mark];
        return mark;
      }),
    deleteMarks: (ids) =>
      write((d) => {
        const gone = new Set(ids);
        d.marks = (d.marks ?? []).filter((m) => !gone.has(m.id));
      }),

    listTextEdits: async (subjectId) => ((await db()).edits ?? []).filter((e) => e.subjectId === subjectId && e.userId === MOCK_USER_ID),
    saveTextEdit: (subjectId, target, text) =>
      write((d) => {
        const same = (e: TextEdit) => e.userId === MOCK_USER_ID && (target.blockId ? e.blockId === target.blockId : e.nodeId === target.nodeId);
        const old = (d.edits ?? []).find(same);
        const edit: TextEdit = { id: old?.id ?? uuid(), userId: MOCK_USER_ID, subjectId, ...target, text, updatedAt: now() };
        d.edits = [...(d.edits ?? []).filter((e) => !same(e)), edit];
        // DB 트리거 keep_text_edit_version과 같음: 바로 앞 버전과 같은 글은 또 쌓지 않는다
        const last = (d.editVersions ?? []).filter((v) => (target.blockId ? v.blockId === target.blockId : v.nodeId === target.nodeId)).at(-1);
        if (last?.text !== text) d.editVersions = [...(d.editVersions ?? []), { id: uuid(), subjectId, ...target, text, createdAt: now() }];
        return edit;
      }),
    deleteTextEdit: (subjectId, target) =>
      write((d) => {
        d.edits = (d.edits ?? []).filter((e) => !(e.userId === MOCK_USER_ID && e.subjectId === subjectId && (target.blockId ? e.blockId === target.blockId : e.nodeId === target.nodeId)));
      }),
    listTextEditVersions: async (subjectId, target) =>
      ((await db()).editVersions ?? []).filter((v) => v.subjectId === subjectId && (target.blockId ? v.blockId === target.blockId : v.nodeId === target.nodeId)).reverse(),
    listNotes: async (subjectId) => ((await db()).notes ?? []).filter((n) => n.subjectId === subjectId && n.userId === MOCK_USER_ID),
    addNote: ({ subjectId, nodeId, markdown, anchor, mediaPaths, color, place }) =>
      write((d) => {
        // DB와 같은 규칙: 글이나 그림 중 하나는 있어야 한다
        if (!markdown && !mediaPaths?.length) throw new Error('빈 포스트잇은 저장하지 않습니다.');
        const note: UserNote = { id: uuid(), userId: MOCK_USER_ID, subjectId, nodeId, ...anchor, markdown, ...(mediaPaths?.length && { mediaPaths }), ...(color && { color }), ...(place && { place }), createdAt: now(), updatedAt: now() };
        d.notes = [...(d.notes ?? []), note];
        return note;
      }),
    updateNote: (id, { markdown, mediaPaths, color, place }) =>
      write((d) => {
        const note = (d.notes ?? []).find((n) => n.id === id && n.userId === MOCK_USER_ID);
        if (!note) throw new Error('포스트잇을 찾지 못했습니다.');
        if (markdown !== undefined) note.markdown = markdown;
        if (color) note.color = color;
        if (place) note.place = place;
        if (mediaPaths) {
          for (const p of note.mediaPaths ?? []) if (!mediaPaths.includes(p)) void store.del(p);
          note.mediaPaths = mediaPaths;
        }
        note.updatedAt = now();
        return { ...note };
      }),
    deleteNote: (id) =>
      write((d) => {
        for (const p of (d.notes ?? []).find((n) => n.id === id)?.mediaPaths ?? []) void store.del(p);
        d.notes = (d.notes ?? []).filter((n) => n.id !== id);
      }),

    saveQuizUserState: ({ quizId, bookmarked }) =>
      write((d) => {
        const prev = d.quizStates.find((s) => s.quizId === quizId && s.userId === MOCK_USER_ID);
        const next: QuizUserState = {
          userId: MOCK_USER_ID,
          quizId,
          bookmarked: bookmarked ?? prev?.bookmarked ?? false,
          updatedAt: now(),
        };
        d.quizStates = [...d.quizStates.filter((s) => s !== prev), next];
        return next;
      }),

    saveQuizMemo: ({ id, quizId, text }) =>
      write((d) => {
        const old = (d.quizMemos ?? []).find((m) => m.id === id && m.userId === MOCK_USER_ID);
        const memo: QuizMemo = { id, quizId, text, userId: MOCK_USER_ID, createdAt: old?.createdAt ?? now(), updatedAt: now() };
        d.quizMemos = [...(d.quizMemos ?? []).filter((m) => m !== old), memo];
        return memo;
      }),
    deleteQuizMemo: (id) =>
      write((d) => {
        d.quizMemos = (d.quizMemos ?? []).filter((m) => !(m.id === id && m.userId === MOCK_USER_ID));
      }),

    saveLectureSession: (input) =>
      write((d) => {
        const prev = input.id ? d.lectures.find((l) => l.id === input.id) : undefined;
        const next: LectureSession = { ...prev, ...input, id: input.id ?? uuid(), createdAt: prev?.createdAt ?? now() };
        d.lectures = [...d.lectures.filter((l) => l.id !== next.id), next];
        return next;
      }),

    deleteLectureSession: (id) => write((d) => void (d.lectures = d.lectures.filter((l) => l.id !== id))),

    applyPlan: (plan) =>
      write((d) => {
        if (d.jobs.some((j) => j.requestId === plan.job.requestId && !j.undoneAt)) {
          throw new Error('이미 적용한 답변입니다.');
        }
        const unitIds = new Set(d.nodes.filter((n) => n.kind === 'unit').map((n) => n.id));
        for (const n of plan.nodes) {
          if (n.parentId && unitIds.has(n.parentId)) throw new Error('끝단(unit) 아래에는 노드를 붙일 수 없습니다.');
        }
        d.nodes.push(...plan.nodes.map((n) => ({ ...n, createdAt: n.createdAt ?? now() })));
        for (const u of plan.nodeUpdates ?? []) {
          const n = must(d.nodes.find((x) => x.id === u.id && x.subjectId === plan.job.subjectId), '노드');
          Object.assign(n, { parentId: u.parentId, position: u.position, kind: u.kind, label: u.label, sources: u.sources ?? [] });
        }
        for (const u of plan.summaryUpdates) {
          const node = d.nodes.find((n) => n.id === u.nodeId);
          if (node) node.oneLineSummary = u.oneLineSummary;
        }
        d.blocks.push(...plan.blocks);
        d.revisions.push(...plan.revisions);
        for (const p of plan.blockPointers) must(d.blocks.find((b) => b.id === p.blockId), '블록').currentRevisionId = p.currentRevisionId;
        const moved = new Set<Id>();
        for (const u of plan.blockUpdates ?? []) {
          const b = must(d.blocks.find((x) => x.id === u.id), '블록');
          Object.assign(b, { nodeId: u.nodeId, position: u.position });
          if (u.itemKey) b.itemKey = u.itemKey; else delete b.itemKey;
          if (u.note) b.note = u.note; else delete b.note;
          moved.add(b.id);
          for (const n of d.notes ?? []) if (n.blockId === b.id) n.nodeId = b.nodeId;
        }
        // 빠진 블록·단원: 기록이 달린 것은 남긴다
        const rmNodes = new Set(plan.removeNodeIds ?? []);
        const cand = d.blocks.filter((b) => (plan.removeBlockIds ?? []).includes(b.id) || rmNodes.has(b.nodeId)).map((b) => b.id);
        const keptB = cand.filter((id) => blockKeeps(d, id));
        keptB.push(...d.blocks.filter((b) => cand.includes(b.id) && keptB.includes(b.anchorBlockId ?? '') && !keptB.includes(b.id)).map((b) => b.id));
        const goneB = new Set(cand.filter((id) => !keptB.includes(id)));
        goneB.forEach((id) => d.blocks.filter((b) => b.anchorBlockId === id).forEach((b) => goneB.add(b.id)));
        d.blocks = d.blocks.filter((b) => !goneB.has(b.id));
        d.revisions = d.revisions.filter((r) => !goneB.has(r.blockId));
        for (let again = true; again;) {
          const before = d.nodes.length;
          d.nodes = d.nodes.filter((n) => !(rmNodes.has(n.id) && !d.nodes.some((c) => c.parentId === n.id) && !d.blocks.some((b) => b.nodeId === n.id) && !nodeHasRecords(d, n.id)));
          again = d.nodes.length !== before;
        }
        const keptN = d.nodes.filter((n) => rmNodes.has(n.id)).map((n) => n.id);
        d.quizzes.push(...plan.quizzes);
        // 빈 그림 자리는 파일 없이 행만 만든다
        for (const s of plan.slots ?? []) {
          if (d.assets.some((a) => a.subjectId === plan.job.subjectId && a.key === s.key)) throw new Error(`그림 키 ${s.key}가 이미 있습니다.`);
          d.assets.push({ id: s.id, subjectId: plan.job.subjectId, key: s.key, storagePath: '', caption: s.caption });
        }
        const assetIds = d.assets
          .filter((a) => a.subjectId === plan.job.subjectId && (plan.slots ?? []).some((s) => s.key === a.key))
          .map((a) => a.id);
        // 문제 덮어쓰기: 범위의 기존 문제를 은퇴시키고, 되돌릴 수 있게 적어 둔다
        const retired = (plan.retireQuizIds ?? []).filter((id) => d.quizzes.some((q) => q.id === id && !q.retired));
        for (const q of d.quizzes) if (retired.includes(q.id)) q.retired = true;
        retired.push(...mendQuizzes(d, plan.job.subjectId, moved));
        const merged = moved.size > 0 || (plan.removeBlockIds ?? []).length > 0 || rmNodes.size > 0 || (plan.nodeUpdates ?? []).length > 0;
        // 📋 한 번에: 이 답에 담긴 강의노트·수업 기록을 반영 완료로
        for (const m of d.materials) if (plan.appliedMaterialIds?.includes(m.id)) m.appliedAt = plan.job.appliedAt;
        for (const p of plan.materialProgress ?? []) {
          const m = d.materials.find((x) => x.id === p.id);
          if (m) { m.appliedThrough = p.through; if (p.done) m.appliedAt = plan.job.appliedAt; }
        }
        for (const l of d.lectures) if (plan.appliedLectureIds?.includes(l.id)) l.appliedAt = plan.job.appliedAt;
        if (plan.lectureAppliedId) must(d.lectures.find((l) => l.id === plan.lectureAppliedId), '수업 기록').appliedAt = plan.job.appliedAt;
        const job: AIApplyJob = { ...plan.job, createdIds: { ...plan.job.createdIds, assets: assetIds, ...(retired.length ? { retiredQuizzes: retired } : {}), merged, kept: { blocks: keptB, nodes: keptN } } };
        d.jobs.push(job);
        return job;
      }),

    async undoApplyJob(jobId) {
      const removedAssets: Id[] = [];
      await write((d) => {
        const job = must(d.jobs.find((j) => j.id === jobId), '적용 기록');
        if (job.undoneAt) return;
        const c = job.createdIds;
        if (c.merged) throw new Error('다시 반영한 기록은 되돌릴 수 없어요. 고친 결과로 다시 반영해 주세요.');
        const sub = new Set(c.nodes);
        for (let grew = true; grew;) { grew = false; for (const n of d.nodes) if (n.parentId && sub.has(n.parentId) && !sub.has(n.id)) { sub.add(n.id); grew = true; } }
        if (d.blocks.some((b) => (c.blocks.includes(b.id) || sub.has(b.nodeId)) && blockHasRecords(d, b.id)) || [...sub].some((id) => nodeHasRecords(d, id)))
          throw new Error('누군가의 펜·포스트잇·내 화면 글이 달려 있어 되돌릴 수 없어요. 고친 결과로 다시 반영해 주세요.');
        const nodes = new Set(c.nodes);
        const blocks = new Set(c.blocks);
        const revs = new Set(c.revisions);
        // 기존 블록에 올린 리비전은 이전 리비전으로 포인터를 되돌린다
        for (const r of d.revisions.filter((x) => revs.has(x.id) && !blocks.has(x.blockId))) {
          const b = d.blocks.find((x) => x.id === r.blockId);
          if (b && b.currentRevisionId === r.id && r.baseRevisionId) b.currentRevisionId = r.baseRevisionId;
        }
        d.revisions = d.revisions.filter((r) => !revs.has(r.id) && !blocks.has(r.blockId));
        d.blocks = d.blocks.filter((b) => !blocks.has(b.id));
        d.nodes = d.nodes.filter((n) => !nodes.has(n.id));
        removeQuizzes(d, new Set(c.quizzes));
        removedAssets.push(...c.assets);
        d.assets = d.assets.filter((a) => !c.assets.includes(a.id));
        for (const q of d.quizzes) if (c.retiredQuizzes?.includes(q.id)) q.retired = false;
        mendQuizzes(d, job.subjectId, new Set());
        const lectureIds = [...(job.payload.lectureSessionIds ?? []), ...(job.payload.lectureSessionId ? [job.payload.lectureSessionId] : [])];
        for (const l of d.lectures) if (lectureIds.includes(l.id)) delete l.appliedAt;
        for (const m of d.materials) if (job.payload.materialIds?.includes(m.id)) delete m.appliedAt;
        for (const p of job.payload.materialProgress ?? []) {
          const m = d.materials.find((x) => x.id === p.id);
          if (m) { delete m.appliedAt; if (p.from > 1) m.appliedThrough = p.from - 1; else delete m.appliedThrough; }
        }
        job.undoneAt = now();
      });
      await Promise.all(removedAssets.map((id) => store.del(blobKey(id))));
    },

    async keptOnReapply(subjectId, blockIds, nodeIds) {
      const d = await db();
      const mine = new Set(d.nodes.filter((n) => n.subjectId === subjectId).map((n) => n.id));
      return {
        blocks: d.blocks.filter((b) => mine.has(b.nodeId) && blockIds.includes(b.id) && blockKeeps(d, b.id)).map((b) => b.id),
        nodes: nodeIds.filter((id) => mine.has(id) && nodeHasRecords(d, id)),
      };
    },

    async listApplyJobs(subjectId) {
      return (await db()).jobs.filter((j) => j.subjectId === subjectId).sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
    },

    // ▶ 이어서: 과목마다 유형별 한 줄 (서버의 quiz_resume와 같은 규칙 — 준 칸만 바꾸고, 마지막 저장이 이긴다). 로그인이 없으니 이 브라우저에만
    async listQuizResume(subjectId) {
      return (await store.get<QuizResumeRow[]>(`quizResume:${subjectId}`)) ?? [];
    },
    async saveQuizResume(subjectId, format, { pick, run }) {
      const rows = (await store.get<QuizResumeRow[]>(`quizResume:${subjectId}`)) ?? [];
      const at = now();
      const prev = rows.find((r) => r.format === format);
      const next: QuizResumeRow = { ...prev, format, updatedAt: at };
      if (pick !== undefined) next.pick = pick;
      if (run !== undefined) {
        if (run) next.run = run; else delete next.run;
        next.runAt = at;
      }
      await store.set(`quizResume:${subjectId}`, [...rows.filter((r) => r.format !== format), next]);
      return next;
    },
    // 🪄 마술봉 작업대: 과목마다 한 덩어리 (서버의 magic_workbench와 같은 규칙 — base가 다르면 실패)
    async getWorkbench(subjectId) {
      return (await store.get<{ data: Record<string, unknown>; updatedAt: string }>(`workbench:${subjectId}`)) ?? { data: {}, updatedAt: null };
    },
    async saveWorkbench(subjectId, data, base) {
      const cur = await store.get<{ updatedAt: string }>(`workbench:${subjectId}`);
      if ((cur?.updatedAt ?? null) !== base) throw new Error('다른 곳에서 먼저 바꿨어요. 새로 고친 뒤 다시 해 주세요.');
      const updatedAt = now();
      await store.set(`workbench:${subjectId}`, { data, updatedAt });
      return { updatedAt };
    },
    // 요금제 · AI에게 물어보기 (가짜 — data/mock/billing.ts). 로그인이 없으니 이 브라우저에만
    async getBilling() {
      return billingOf(settle(await store.get<MockBillingState>(BILLING_KEY), now()));
    },
    async askQuiz(quizId, question, onText, signal) {
      const d = await db();
      const quiz = must(d.quizzes.find((q) => q.id === quizId && !q.retired), '문제');
      const text = question.trim();
      if (!text) throw new Error('질문을 적어 주세요.');
      if (text.length > MAX_QUESTION) throw new Error(`질문은 ${MAX_QUESTION}자까지 적을 수 있어요.`);
      // 서버와 같게: 답을 확인한 문제만 (요청에 정답이 실려 가므로)
      if (!d.attempts.some((a) => a.quizId === quizId && a.userId === MOCK_USER_ID)) throw new Error('답을 확인한 뒤에 물어볼 수 있어요.');
      const state = settle(await store.get<MockBillingState>(BILLING_KEY), now());
      const limit = billingOf(state).ai.limit;
      if (state.used >= limit) throw new Error(`오늘 물어볼 수 있는 횟수(${limit}번)를 다 썼어요. 내일 다시 물어보거나 요금제를 올려 주세요.`);
      // 실패 화면을 볼 수 있게: 질문에 "실패"가 들어 있으면 답을 못 받은 것처럼 (횟수는 깎지 않는다)
      if (text.includes('실패')) throw new Error('지금은 답을 받지 못했어요. 잠시 뒤 다시 물어봐 주세요.');
      const ids = [...new Set([...(quiz.blockIds ?? []), ...quiz.choices.map((c) => c.reviewBlockId).filter((id): id is Id => !!id)])];
      // 서버와 같게: 문제에 이어진 글이 없으면(옛 문제) 그 문제가 나온 단원의 개념 글을 근거로
      const linked = d.blocks.filter((b) => ids.includes(b.id));
      const sources = (linked.length ? linked : d.blocks.filter((b) => b.nodeId === quiz.nodeId && b.kind === 'concept')).slice(0, 8);
      const texts = sources.map((b) => d.revisions.find((r) => r.id === b.currentRevisionId)?.markdown ?? '');
      await drip(fakeAnswer(quiz, texts), onText, options.answerDelayMs ?? 35, signal);
      const next = { ...state, used: state.used + 1 };
      await store.set(BILLING_KEY, next);
      return doneOf(next, sources.map((b) => b.id));
    },
    // 가짜 결제: 결제창 없이 주문 → 승인만 흉내 낸다 (화면이 mock 주문이면 바로 성공 화면으로 간다)
    async startPayment(plan) {
      const made = mockOrder(settle(await store.get<MockBillingState>(BILLING_KEY), now()), plan, `ww_mock_${uuid().replaceAll('-', '')}`);
      await store.set(BILLING_KEY, made.state);
      return made.order;
    },
    async confirmPayment(input) {
      const done = mockConfirm(settle(await store.get<MockBillingState>(BILLING_KEY), now()), input, now());
      await store.set(BILLING_KEY, done.state);
      return { plan: done.state.plan, endsAt: done.state.endsAt, already: done.already };
    },
    updateMaterial: (id, patch) =>
      write((d) => {
        const m = must(d.materials.find((x) => x.id === id), '자료');
        if (patch.pageOffset !== undefined) { if (patch.pageOffset === null) delete m.pageOffset; else m.pageOffset = patch.pageOffset; }
        if (patch.week !== undefined) { if (patch.week === null) delete m.week; else m.week = patch.week; }
      }),
  };
  return port;
}
