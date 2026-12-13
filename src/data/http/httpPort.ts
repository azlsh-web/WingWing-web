/**
 * DataPort의 Express API 구현 (src/services/api.ts의 subjectAPI·adminAPI). 업무 데이터는 모두 Express API(server/)로 간다 —
 * 브라우저는 로그인과 파일 올리기(서버가 준 서명 업로드 URL)만 Supabase에 직접.
 * - 열람(과목 목록·스냅숏·그림/원본 주소)과 자기 기록(풀이·메모·펜)
 * - 관리자 쓰기(기능별 엔드포인트). 행 ↔ 타입은 rows.ts, 스냅숏은 snapshot.ts
 */
import type { UserType } from '../../types/auth';
import type {
  PresenceWhere,
  QuizReport,
  QuizRequest,
  UserNote,
  AIApplyJob,
  Asset,
  BlockRevision,
  ClassEvent,
  ContentBlock,
  Exam,
  Id,
  LectureSession,
  Material,
  QuizAttempt,
  QuizMemo,
  QuizUserState,
  Subject,
  TextEdit,
  TextEditVersion,
  TextMark,
} from '../../types/schema';
import { ApiError, adminAPI, billingAPI, groupAPI, subjectAPI } from '../../services/api';
import type { DataPort, PublicSubject, QuizBody, StudyGroup, SubjectMember } from '../port';
import { MAX_ORIGINAL, calendarFromRaw, homeStatsFromRaw, snapshotFromRaw } from './snapshot';
import { fromRow, fromRows, toRow } from './rows';
import { checkUpload } from '../../core/uploadPolicy';
import { shrinkImage } from './shrinkImage';
import { resumeAPI } from './resumeApi';

/** 그룹 한 줄: 안쪽 목록(사람 · 과목)도 snake_case라 fromRow(맨 바깥만)로는 모자란다 */
function groupFromRow(row: Record<string, unknown>): StudyGroup {
  const g = fromRow<Omit<StudyGroup, 'members' | 'subjects'>>(row);
  return {
    ...g,
    members: fromRows<StudyGroup['members'][number]>((row.members ?? []) as Record<string, unknown>[]),
    subjects: fromRows<StudyGroup['subjects'][number]>((row.subjects ?? []) as Record<string, unknown>[]),
  };
}

const URL_TTL_MS = 55 * 60 * 1000; // 서버 서명 URL은 1시간 → 조금 일찍 새로 받는다

export const READ_ONLY_MESSAGE = '열람 계정은 내용을 고칠 수 없어요. 풀이·펜 표시만 저장돼요.';

/** 서명 업로드 URL의 토큰으로 Storage에 직접 올린다 (큰 원본이 서버를 거치지 않게) */
/** contentType은 checkUpload가 정한 값 — Storage 버킷이 이 형식만 받는다 */
export type Uploader = (path: string, token: string, blob: Blob, contentType: string) => Promise<void>;

export function createHttpPort(opts: { userId: () => Promise<Id>; role?: () => UserType | null; upload: Uploader; subjects?: typeof subjectAPI; admin?: typeof adminAPI; resume?: typeof resumeAPI; billing?: typeof billingAPI }): DataPort {
  const { userId, role, upload, subjects: S = subjectAPI, admin: A = adminAPI, resume: R = resumeAPI, billing: B = billingAPI } = opts;
  const urlCache = new Map<string, { url: string; at: number }>();

  async function signed(subjectId: Id, path: string, download?: string): Promise<string> {
    const key = `${path}|${download ?? ''}`;
    const hit = urlCache.get(key);
    if (hit && Date.now() - hit.at < URL_TTL_MS) return hit.url;
    const url = download ? await S.signedUrl(subjectId, path, download).catch(() => '') : await batched(subjectId, path);
    if (url) urlCache.set(key, { url, at: Date.now() });
    return url;
  }

  // 그림 URL은 잠깐 모아 한 번에 받는다 — 과목을 열면 그림마다(수십 장) 서버를 부르던 것을 요청 하나로 (2026-12-01)
  const waiting = new Map<Id, Map<string, ((url: string) => void)[]>>();
  function batched(subjectId: Id, path: string): Promise<string> {
    return new Promise((resolve) => {
      let paths = waiting.get(subjectId);
      if (!paths) {
        paths = new Map();
        waiting.set(subjectId, paths);
        setTimeout(() => void flush(subjectId), 15);
      }
      paths.set(path, [...(paths.get(path) ?? []), resolve]);
    });
  }
  /** 300개 묶음을 동시에 보내고 온 것부터 돌려준다 (차례로 8번이 다 끝나야 첫 그림이 떴다, 2026-12-14) */
  async function flush(subjectId: Id) {
    const paths = waiting.get(subjectId)!;
    waiting.delete(subjectId);
    const list = [...paths.keys()];
    // 묶음 요청이 실패하면 한 장씩 — 묶음끼리는 차례로 (여러 묶음이 함께 실패해 수천 번을 한꺼번에 부르지 않게)
    let line: Promise<unknown> = Promise.resolve();
    const oneByOne = (part: string[]) => {
      const job = line.then(async () => Object.fromEntries(await Promise.all(part.map(async (p) => [p, await S.signedUrl(subjectId, p).catch(() => '')] as const))));
      line = job;
      return job;
    };
    const parts = Array.from({ length: Math.ceil(list.length / 300) }, (_, i) => list.slice(i * 300, (i + 1) * 300));
    await Promise.all(parts.map(async (part) => {
      // 서버가 아직 옛 버전(배포 중)이면 한 장씩
      const urls: Record<string, string> = await S.signedUrls(subjectId, part).catch(() => oneByOne(part));
      for (const p of part) for (const done of paths.get(p)!) done(urls[p] ?? '');
    }));
  }
  const forget = (path: string) => {
    for (const k of urlCache.keys()) if (k.startsWith(`${path}|`)) urlCache.delete(k);
  };

  /** 빈 값으로 지우는 것도 반영되게 undefined 대신 null */
  const withNulls = (obj: object) => Object.fromEntries(Object.entries(toRow(obj)).map(([k, v]) => [k, v ?? null]));

  // 접속 상태: 보는 곳이 바뀌면 바로(15초에 한 번까지), 화면이 열려 있는 동안 1분마다
  let where: PresenceWhere | null = null;
  let lastSent = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const send = (force = false) => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (!force && Date.now() - lastSent < 15_000) return;
    lastSent = Date.now();
    void S.presence(where).catch(() => {});
  };
  function reportPresence(w: PresenceWhere | null) {
    const changed = JSON.stringify(w) !== JSON.stringify(where);
    where = w;
    if (changed) send(true);
    if (!timer && typeof window !== 'undefined') {
      timer = setInterval(() => send(true), 60_000);
      document.addEventListener('visibilitychange', () => send());
    }
  }

  /**
   * 만들기 요청(풀이 한 줄 · 포스트잇)은 화면이 줄의 id를 정해 보낸다 → 응답을 못 받아(끊김 · 30초 넘김) 다시 보내도 서버에는 한 줄.
   * 그래서 못 받았을 때 같은 id로 한 번만 더 보낸다. 서버가 답한 오류(4xx · 5xx)는 다시 보내지 않는다.
   */
  const sendOnce = async <T,>(send: (id: string) => Promise<T>): Promise<T> => {
    const id = crypto.randomUUID();
    try {
      return await send(id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) return send(id);
      throw e;
    }
  };

  // ── 열람 · 자기 기록 (승인된 사람 누구나)
  const reader: Pick<DataPort, 'currentUserId' | 'listSubjects' | 'getSnapshot' | 'getStudySnapshot' | 'getQuizBodies' | 'listSubjectCalendars' | 'getHomeStats' | 'getAssetUrl' | 'getMaterialFileUrl' | 'listMarks' | 'addMark' | 'deleteMarks' | 'listTextEdits' | 'saveTextEdit' | 'deleteTextEdit' | 'listTextEditVersions' | 'listNotes' | 'addNote' | 'updateNote' | 'deleteNote' | 'uploadNoteImage' | 'getNoteImageUrl' | 'addMyQuizzes' | 'setMyQuizShare' | 'retireMyQuiz' | 'reportQuiz' | 'addAttempt' | 'saveQuizUserState' | 'saveQuizMemo' | 'deleteQuizMemo' | 'reportPresence' | 'listPresence' | 'listQuizResume' | 'saveQuizResume' | 'listPublicSubjects' | 'setShelf' | 'listGroups' | 'createGroup' | 'deleteGroup' | 'addGroupMember' | 'removeGroupMember' | 'removeGroupSubject' | 'getBilling' | 'askQuiz' | 'startPayment' | 'confirmPayment'> = {
    reportPresence,
    listPresence: () => S.online(),
    currentUserId: userId,
    listSubjects: async () => fromRows<Subject>(await S.listSubjects()),
    getSnapshot: async (subjectId) => snapshotFromRaw(await S.getSnapshot(subjectId)),
    // 과목 화면: 글 먼저, 문제 본문은 뒤이어 (2026-12-14). 실패하면 화면이 getSnapshot으로 대신 받는다 (DataProvider)
    getStudySnapshot: async (subjectId) => snapshotFromRaw(await S.getStudySnapshot(subjectId)),
    getQuizBodies: async (subjectId) => fromRows<QuizBody>(await S.getQuizBodies(subjectId)),
    // 🔍 공개 과목 담기 — 내 홈에만 (2026-12-08)
    listPublicSubjects: async () => fromRows<PublicSubject>(await S.listPublic()),
    setShelf: async (subjectId, on) => { await (on ? S.addShelf(subjectId) : S.removeShelf(subjectId)); },
    // 자유 그룹 — 볼 수 있는 사람 누구나 (2026-12-12 역할 층)
    listGroups: async () => ((await groupAPI.list()) as Record<string, unknown>[]).map(groupFromRow),
    createGroup: async (name) => groupFromRow({ members: [], subjects: [], is_leader: true, ...(await groupAPI.create(name)) }),
    deleteGroup: (id) => groupAPI.remove(id),
    addGroupMember: async (id, email) => { await groupAPI.addMember(id, email); },
    removeGroupMember: (id, userId) => groupAPI.removeMember(id, userId),
    removeGroupSubject: (id, subjectId) => groupAPI.removeSubject(id, subjectId),
    // 서버가 아직 새 주소를 모르면(배포 사이 몇 분) 그대로 실패한다 — 홈은 숫자 칸만 비우고 과목은 그대로 보여 준다
    // 단원 id는 UUID만 보낸다 (옛 값 · 깨진 값이 섞이면 서버가 요청 전체를 400으로 돌려보낸다)
    getHomeStats: async (unitIds) => homeStatsFromRaw(await S.homeStats(unitIds.filter((id) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))), await userId()),
    async listSubjectCalendars() {
      try {
        return (await S.calendars()).map(calendarFromRaw);
      } catch (e) {
        // 서버(Render)가 화면(Vercel)보다 늦게 배포되는 몇 분 동안은 새 주소가 없다 → 예전처럼 과목마다 전체를 받는다
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        const subjects = fromRows<Subject>(await S.listSubjects());
        return Promise.all(subjects.map(async (x) => {
          const { subject, exams, lectures, classEvents } = snapshotFromRaw(await S.getSnapshot(x.id));
          return { subject, exams, lectures, classEvents };
        }));
      }
    },
    async getAssetUrl(asset: Asset) {
      if (!asset.storagePath) return '';
      if (asset.storagePath.startsWith('data:')) return asset.storagePath;
      return signed(asset.subjectId, asset.storagePath);
    },
    async getMaterialFileUrl(material, part = 0) {
      if (!material.storagePath) return '';
      const path = material.fileParts?.length ? `${material.storagePath}.${part + 1}` : material.storagePath;
      return signed(material.subjectId, path, material.name);
    },
    listMarks: async (subjectId) => fromRows<TextMark>(await S.listMarks(subjectId)),
    // 내 포스트잇: 열람자도 쓴다(서버 requireApproved, user_id는 서버가 정한다)
    listTextEdits: async (subjectId) => fromRows<TextEdit>(await S.listTextEdits(subjectId)),
    saveTextEdit: async (subjectId, target, text) => fromRow<TextEdit>(await S.saveTextEdit(subjectId, { ...toRow(target), text })),
    deleteTextEdit: (subjectId, target) => S.deleteTextEdit(subjectId, toRow(target)),
    listTextEditVersions: async (subjectId, target) => fromRows<TextEditVersion>(await S.listTextEditVersions(subjectId, target)),
    listNotes: async (subjectId) => fromRows<UserNote>(await S.listNotes(subjectId)),
    addNote: async ({ subjectId, nodeId, markdown, anchor, mediaPaths, color, place }) => fromRow<UserNote>(await sendOnce((id) => S.createNote(subjectId, { id, node_id: nodeId, markdown, ...(mediaPaths?.length && { media_paths: mediaPaths }), ...(color && { color }), ...(place && { place }), ...(anchor && { block_id: anchor.blockId, quote: anchor.quote, occurrence: anchor.occurrence }) }))),
    updateNote: async (id, { markdown, mediaPaths, color, place }) => fromRow<UserNote>(await S.updateNote(id, { ...(markdown !== undefined && { markdown }), ...(mediaPaths && { media_paths: mediaPaths }), ...(color && { color }), ...(place && { place }) })),
    // 포스트잇 그림: 서버가 정한 내 폴더 경로로 바로 올린다 (과목 그림 assets와 따로)
    async uploadNoteImage(subjectId, original) {
      checkUpload(original, 'image');
      const blob = await shrinkImage(original);
      const type = checkUpload(blob, 'image');
      const spot = await S.noteUploadUrl(subjectId);
      await upload(spot.path, spot.token, blob, type);
      return spot.path;
    },
    getNoteImageUrl: (subjectId, path) => signed(subjectId, path),
    deleteNote: async (id) => { await S.deleteNote(id); },
    // 내 문제: 열람자도 (서버가 만든 사람·과목을 확인)
    addMyQuizzes: async (subjectId, quizzes) => (await S.addMyQuizzes(subjectId, quizzes.map((q) => ({ ...toRow(q), answer_index: q.answerIndex })))).ids,
    setMyQuizShare: (quizId, share) => S.setMyQuizShare(quizId, share),
    retireMyQuiz: (quizId) => S.retireMyQuiz(quizId),
    reportQuiz: (quizId, message) => S.reportQuiz(quizId, message),
    addMark: async (input) => fromRow<TextMark>(await S.addMark(input.subjectId, toRow(input))),
    deleteMarks: async (ids) => {
      if (ids.length) await S.deleteMarks(ids);
    },
    addAttempt: async (input) => fromRow<QuizAttempt>(await sendOnce((id) => S.addAttempt({ id, ...toRow(input) }))),
    saveQuizUserState: async ({ quizId, ...rest }) => fromRow<QuizUserState>(await S.saveQuizState(quizId, toRow(rest))),
    saveQuizMemo: async ({ id, quizId, text }) => fromRow<QuizMemo>(await S.saveQuizMemo(id, { quiz_id: quizId, text })),
    deleteQuizMemo: async (id) => { await S.deleteQuizMemo(id); },
    // ▶ 이어서: 열람자도 (내 것만 — 서버가 user_id를 정한다)
    listQuizResume: (subjectId) => R.list(subjectId),
    saveQuizResume: (subjectId, format, patch) => R.save(subjectId, format, patch),
    getBilling: () => B.get(),
    askQuiz: (quizId, question, onText, signal) => B.ask(quizId, question, onText, signal),
    startPayment: (plan) => B.order(plan),
    confirmPayment: (input) => B.confirm(input),
  };

  // ── 관리자 쓰기: 기능별 엔드포인트. 같은 동작을 mock 포트도 한다
  const writer: Omit<DataPort, keyof typeof reader> = {
    async createSubject({ exams = [], ...rest }) {
      return fromRow<Subject>(await A.createSubject({ ...toRow(rest), exams: exams.map(toRow) }));
    },
    async updateSubject(id, patch) {
      return fromRow<Subject>(await A.updateSubject(id, withNulls(patch)));
    },
    async requestPublish(id, on) {
      return fromRow<Subject>(await (on ? A.requestPublish(id) : A.cancelPublishRequest(id)));
    },
    deleteSubject: (id) => A.deleteSubject(id),
    listSubjectMembers: async (id) => fromRows<SubjectMember>(await A.listMembers(id)),
    addSubjectMember: async (id, email) => fromRow<SubjectMember>(await A.addMember(id, email)),
    removeSubjectMember: (id, userId) => A.removeMember(id, userId),
    setSubjectGroup: async (id, groupId) => { await A.setGroup(id, groupId); },
    reorderSubjects: (ids) => A.reorderSubjects(ids),
    async saveExam(exam) {
      return fromRow<Exam>(await A.saveExam(exam.subjectId, toRow(exam)));
    },
    deleteExam: (id) => A.deleteExam(id),
    async saveClassEvent(input) {
      return fromRow<ClassEvent>(await A.saveClassEvent(input.subjectId, withNulls(input)));
    },
    deleteClassEvent: (id) => A.deleteClassEvent(id),

    renameNode: (id, label) => A.renameNode(id, label),
    reorderNodes: (subjectId, parentId, ids) => A.reorderNodes(subjectId, parentId, ids),
    deleteNode: (id) => A.deleteNode(id),
    async saveRevision({ blockId, draft, source, baseRevisionId }) {
      return fromRow<BlockRevision>(await A.saveRevision(blockId, { markdown: draft.markdown, media_keys: draft.mediaKeys, source, base_revision_id: baseRevisionId }));
    },
    async listRevisions(blockId) {
      return fromRows<BlockRevision>(await A.listRevisions(blockId));
    },
    async createPostit(nodeId, draft) {
      return fromRow<ContentBlock>(await A.createPostit(nodeId, { markdown: draft.markdown, media_keys: draft.mediaKeys }));
    },
    deleteBlock: (id) => A.deleteBlock(id),

    async createMaterial({ file, parts, ...input }) {
      // 큰 원본은 쪽 범위 조각(.1 .2 …), 너무 크면 원본 없이 글자만 — supabase 포트와 같은 규칙
      const blobs = parts?.length ? parts.map((p) => p.blob) : file && file.size <= MAX_ORIGINAL ? [file] : [];
      const types = blobs.map((b) => checkUpload(b, 'material', input.name)); // 올리기 전에 (서버도 다시 본다)
      const { id, uploads } = await A.materialUploadUrls(input.subjectId, parts?.length ?? 0, blobs.reduce((n, b) => n + b.size, 0)); // 크기를 알려 과목 한도를 먼저 본다
      const done: string[] = [];
      try {
        if (blobs.length) {
          for (const [i, u] of uploads.entries()) {
            await upload(u.path, u.token, blobs[i]!, types[i]!);
            done.push(u.path);
          }
        }
        const pages = input.pages ?? [];
        const row = toRow({
          ...input, id, pages, pageChars: pages.map((p) => p.text.length), hasFile: blobs.length > 0,
          fileParts: parts?.length ? parts.map(({ from, through }) => ({ from, through })) : undefined,
        });
        return fromRow<Material>(await A.createMaterial(input.subjectId, row));
      } catch (e) {
        await A.removeFiles(input.subjectId, done).catch(() => {});
        throw e;
      }
    },
    getMaterialPages: (id, from = 1, to) => A.materialPages(id, from, to),
    async saveMaterialPages(id, pages) {
      // 서버는 한 번에 100쪽까지
      for (let i = 0; i < pages.length; i += 100) await A.saveMaterialPages(id, pages.slice(i, i + 100));
    },
    getSubjectStorage: (subjectId) => A.subjectStorage(subjectId),
    deleteMaterial: (id) => A.deleteMaterial(id),

    async uploadAsset({ blob: original, subjectId, key, caption }) {
      checkUpload(original, 'image');
      const blob = await shrinkImage(original);
      const type = checkUpload(blob, 'image');
      const spot = await A.assetUploadUrl(subjectId);
      await upload(spot.path, spot.token, blob, type);
      return fromRow<Asset>(await A.createAsset(subjectId, { id: spot.id, key, caption })); // 행을 못 넣으면 서버가 파일을 치운다
    },
    async fillAsset(asset, original) {
      checkUpload(original, 'image');
      const blob = await shrinkImage(original);
      const type = checkUpload(blob, 'image');
      const spot = await A.assetFillUrl(asset.id);
      await upload(spot.path, spot.token, blob, type);
      forget(spot.path);
      return fromRow<Asset>(await A.assetFilled(asset.id));
    },

    retireQuiz: (id) => A.retireQuiz(id),
    listQuizRequests: async () => fromRows<QuizRequest>(await A.listQuizRequests()),
    reviewQuiz: (id, approve) => A.reviewQuiz(id, approve),
    listQuizReports: async () => fromRows<QuizReport>(await A.listQuizReports()),
    resolveQuizReport: (id, action) => A.resolveQuizReport(id, action),

    async saveLectureSession(input) {
      return fromRow<LectureSession>(await A.saveLecture(input.subjectId, toRow(input)));
    },
    deleteLectureSession: (id) => A.deleteLecture(id),

    async applyPlan(plan) {
      // 인자 모양은 supabase 포트와 같다. 서버는 과목만 확인하고 그대로 apply_plan에 넘긴다
      const p = {
        job: toRow(plan.job),
        nodes: plan.nodes.map(toRow),
        summary_updates: plan.summaryUpdates.map(toRow),
        blocks: plan.blocks.map(toRow),
        revisions: plan.revisions.map(toRow),
        block_pointers: plan.blockPointers.map(toRow),
        quizzes: plan.quizzes.map(toRow),
        slots: plan.slots ?? [],
        retire_quiz_ids: plan.retireQuizIds ?? [],
        lecture_applied_id: plan.lectureAppliedId ?? null,
        applied_material_ids: plan.appliedMaterialIds ?? [],
        applied_lecture_ids: plan.appliedLectureIds ?? [],
        material_progress: plan.materialProgress ?? [],
        node_updates: (plan.nodeUpdates ?? []).map(toRow),
        block_updates: (plan.blockUpdates ?? []).map((u) => ({ ...toRow(u), item_key: u.itemKey ?? null, note: u.note ?? null })),
        remove_block_ids: plan.removeBlockIds ?? [],
        remove_node_ids: plan.removeNodeIds ?? [],
      };
      return fromRow<AIApplyJob>(await A.applyPlan(plan.job.subjectId, p));
    },
    keptOnReapply: (subjectId, blockIds, nodeIds) => A.keptOnReapply(subjectId, { blockIds, nodeIds }),
    undoApplyJob: (jobId) => A.undoApplyJob(jobId), // 그림 파일은 서버가 지운다
    getWorkbench: (subjectId) => A.getWorkbench(subjectId),
    saveWorkbench: (subjectId, data, base) => A.saveWorkbench(subjectId, { data, base }),
    updateMaterial: (id, patch) => A.updateMaterial(id, toRow(patch)),
    async listApplyJobs(subjectId) {
      return fromRows<AIApplyJob>(await A.listApplyJobs(subjectId));
    },
  };

  // role을 넘기면 열람자는 서버에 보내기 전에 막는다 (넘기지 않으면 서버의 requireAdmin 403에 맡긴다)
  const guarded = Object.fromEntries(
    Object.entries(writer).map(([k, fn]) => [
      k,
      (...args: unknown[]) => (!role || role() === 'admin' ? (fn as (...a: unknown[]) => Promise<unknown>)(...args) : Promise.reject(new Error(READ_ONLY_MESSAGE))),
    ]),
  ) as typeof writer;

  return { ...guarded, ...reader };
}
