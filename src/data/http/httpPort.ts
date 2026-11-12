/**
 * DataPort의 Express API 구현. 업무 데이터는 모두 Express API(server/)로 간다 — 브라우저는 로그인과 파일 올리기(서명 URL)만 Supabase에 직접.
 * - 1단계: 열람(과목 목록·스냅숏·그림/원본 주소)과 자기 기록(풀이·메모·펜)
 * - 2단계: 관리자 쓰기. 서버는 RPC·행을 얇게 넘기기만 하므로, 콘텐츠 모양(행 ↔ 타입)은 여기와 supabase 포트가 같은 규칙(rows.ts)으로 다룬다
 * 열람자가 고치기를 부르면 서버까지 가지 않고 바로 막는다 (서버 403 · RLS도 어차피 막는다).
 */
import type { Role } from '../../types/auth';
import type {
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
  QuizUserState,
  Subject,
  TextMark,
} from '../../types/schema';
import type { DataPort } from '../port';
import { MAX_ORIGINAL, snapshotFromRaw } from '../supabase';
import { fromRow, fromRows, toRow } from '../supabase/rows';
import type { Api } from './api';

type Row = Record<string, unknown>;
const URL_TTL_MS = 55 * 60 * 1000; // 서버 서명 URL은 1시간 → 조금 일찍 새로 받는다
const MATERIAL_COLUMNS = 'id, subject_id, name, kind, page_count, page_chars, storage_path, file_parts, applied_through, applied_at, created_at';

export const READ_ONLY_MESSAGE = '열람 계정은 내용을 고칠 수 없어요. 풀이·펜 표시만 저장돼요.';

/** 서명 업로드 URL의 토큰으로 Storage에 직접 올린다 (큰 원본이 서버를 거치지 않게) */
export type Uploader = (path: string, token: string, blob: Blob) => Promise<void>;

export function createHttpPort(opts: { api: Api; userId: () => Promise<Id>; role: () => Role | null; upload: Uploader }): DataPort {
  const { api, userId, role, upload } = opts;
  const urlCache = new Map<string, { url: string; at: number }>();

  async function signed(subjectId: Id, path: string, download?: string): Promise<string> {
    const key = `${path}|${download ?? ''}`;
    const hit = urlCache.get(key);
    if (hit && Date.now() - hit.at < URL_TTL_MS) return hit.url;
    const url = await api.signedUrl(subjectId, path, download).catch(() => '');
    if (url) urlCache.set(key, { url, at: Date.now() });
    return url;
  }
  const forget = (path: string) => {
    for (const k of urlCache.keys()) if (k.startsWith(`${path}|`)) urlCache.delete(k);
  };

  async function put(path: string, blob: Blob, upsert = false) {
    const { token } = await api.uploadUrl(path, upsert);
    await upload(path, token, blob);
  }

  /** 빈 값으로 지우는 것도 반영되게 undefined 대신 null */
  const withNulls = (obj: object) => Object.fromEntries(Object.entries(toRow(obj)).map(([k, v]) => [k, v ?? null]));
  const one = (rows: Row[]) => rows[0] as Row;

  // ── 열람 · 자기 기록 (승인된 사람 누구나)
  const reader: Pick<DataPort, 'currentUserId' | 'listSubjects' | 'getSnapshot' | 'getAssetUrl' | 'getMaterialFileUrl' | 'listMarks' | 'addMark' | 'deleteMarks' | 'addAttempt' | 'saveQuizUserState'> = {
    currentUserId: userId,
    listSubjects: () => api.listSubjects<Subject>(),
    getSnapshot: async (subjectId) => snapshotFromRaw(await api.snapshot(subjectId)),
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
    listMarks: (subjectId) => api.listMarks<TextMark>(subjectId),
    addMark: (input) => api.addMark<TextMark>(input.subjectId, input),
    deleteMarks: async (ids) => {
      if (ids.length) await api.deleteMarks(ids);
    },
    addAttempt: (input) => api.addAttempt<QuizAttempt>(input),
    saveQuizUserState: ({ quizId, ...rest }) => api.saveQuizState<QuizUserState>(quizId, rest),
  };

  // ── 관리자 쓰기 (2단계). supabase 포트(src/data/supabase/index.ts)와 같은 동작
  const writer: Omit<DataPort, keyof typeof reader> = {
    async createSubject(input) {
      const { exams = [], ...rest } = input;
      const subject = fromRow<Subject>(one(await api.insertRows('subjects', toRow(rest))));
      if (exams.length) await api.insertRows('exams', exams.map((e) => toRow({ ...e, subjectId: subject.id })));
      return subject;
    },
    async updateSubject(id, patch) {
      return fromRow<Subject>(await api.updateRow('subjects', id, withNulls(patch)));
    },
    async deleteSubject(id) {
      const assets = await api.rows('assets', { subject_id: id, select: 'storage_path' });
      await api.deleteRow('subjects', id);
      await api.removeFiles(assets.map((a) => String(a.storage_path ?? '')).filter((p) => p && !p.startsWith('data:'))).catch(() => {});
    },
    async saveExam(exam) {
      return fromRow<Exam>(one(await api.insertRows('exams', toRow(exam), { upsert: !!exam.id })));
    },
    async deleteExam(id) {
      await api.deleteRow('exams', id);
    },
    async reorderSubjects(ids) {
      await Promise.all(ids.map((id, i) => api.updateRow('subjects', id, { sort_order: i })));
    },
    async saveClassEvent({ id, ...rest }) {
      const row = withNulls(rest);
      return fromRow<ClassEvent>(id ? await api.updateRow('class_events', id, row) : one(await api.insertRows('class_events', row)));
    },
    async deleteClassEvent(id) {
      await api.deleteRow('class_events', id);
    },

    async renameNode(id, label) {
      await api.updateRow('nodes', id, { label });
    },
    async deleteNode(id) {
      await api.rpc('delete_node', { p_node_id: id });
    },
    async saveRevision({ blockId, draft, source, baseRevisionId }) {
      const rev = await api.rpc<Row>('save_revision', { p_block_id: blockId, p_markdown: draft.markdown, p_media_keys: draft.mediaKeys, p_source: source, p_base_revision_id: baseRevisionId });
      return fromRow<BlockRevision>(rev);
    },
    async listRevisions(blockId) {
      return fromRows<BlockRevision>(await api.rows('block_revisions', { block_id: blockId, order: 'created_at.desc' }));
    },
    async createPostit(nodeId, draft) {
      return fromRow<ContentBlock>(await api.rpc<Row>('create_postit', { p_node_id: nodeId, p_markdown: draft.markdown, p_media_keys: draft.mediaKeys }));
    },
    async deleteBlock(id) {
      await api.deleteRow('content_blocks', id);
    },

    async createMaterial({ file, parts, ...input }) {
      const id = crypto.randomUUID();
      // 원본은 "<subject_id>/materials/<id>", 큰 원본은 조각(.1 .2 …) — supabase 포트와 같은 경로
      const base = `${input.subjectId}/materials/${id}`;
      const uploads = parts?.length
        ? parts.map((p, i) => ({ path: `${base}.${i + 1}`, blob: p.blob }))
        : file && file.size <= MAX_ORIGINAL ? [{ path: base, blob: file }] : [];
      const done: string[] = [];
      try {
        for (const u of uploads) {
          await put(u.path, u.blob);
          done.push(u.path);
        }
        const pages = input.pages ?? [];
        const row = toRow({
          ...input, id, pages, pageChars: pages.map((p) => p.text.length),
          storagePath: uploads.length ? base : undefined,
          fileParts: parts?.length ? parts.map(({ from, through }) => ({ from, through })) : undefined,
        });
        return fromRow<Material>(one(await api.insertRows('materials', row, { select: MATERIAL_COLUMNS })));
      } catch (e) {
        await api.removeFiles(done).catch(() => {});
        throw e;
      }
    },
    async getMaterialPages(id, from = 1, to = Number.MAX_SAFE_INTEGER) {
      const row = (await api.rows('materials', { id, select: 'pages' }))[0] as { pages?: { page: number; text: string }[] } | undefined;
      return (row?.pages ?? []).filter((p) => p.page >= from && p.page <= to);
    },
    async deleteMaterial(id) {
      const row = (await api.rows('materials', { id, select: 'storage_path, file_parts' }))[0] as { storage_path: string | null; file_parts: unknown[] | null } | undefined;
      await api.deleteRow('materials', id);
      const base = row?.storage_path;
      if (base) await api.removeFiles(row.file_parts?.length ? row.file_parts.map((_, i) => `${base}.${i + 1}`) : [base]).catch(() => {});
    },

    async uploadAsset({ blob, ...meta }) {
      const id = crypto.randomUUID();
      const path = `${meta.subjectId}/${id}`;
      await put(path, blob);
      try {
        return fromRow<Asset>(one(await api.insertRows('assets', toRow({ ...meta, id, storagePath: path }))));
      } catch (e) {
        await api.removeFiles([path]).catch(() => {}); // 행을 못 넣었으면 파일도 치운다
        throw e instanceof Error && e.message.includes('duplicate') ? new Error(`그림 키 ${meta.key}가 이미 있습니다.`) : e;
      }
    },
    async fillAsset(asset, blob) {
      const path = `${asset.subjectId}/${asset.id}`;
      await put(path, blob, true);
      forget(path);
      return fromRow<Asset>(await api.updateRow('assets', asset.id, { storage_path: path }));
    },

    async retireQuiz(id) {
      await api.updateRow('quizzes', id, { retired: true });
    },

    async saveLectureSession({ id, ...rest }) {
      const row = toRow(rest);
      return fromRow<LectureSession>(id ? await api.updateRow('lecture_sessions', id, row) : one(await api.insertRows('lecture_sessions', row)));
    },
    async deleteLectureSession(id) {
      await api.deleteRow('lecture_sessions', id);
    },

    async applyPlan(plan) {
      // 인자 모양은 supabase 포트와 같다. 서버는 그대로 apply_plan에 넘긴다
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
      };
      return fromRow<AIApplyJob>(await api.rpc<Row>('apply_plan', { p }));
    },
    async undoApplyJob(jobId) {
      const paths = (await api.rpc<string[] | null>('undo_apply_job', { p_job_id: jobId })) ?? [];
      await api.removeFiles(paths.filter(Boolean)).catch(() => {}); // 빈 그림 자리는 파일이 없다
    },
    async listApplyJobs(subjectId) {
      return fromRows<AIApplyJob>(await api.rows('ai_apply_jobs', { subject_id: subjectId, order: 'applied_at.desc' }));
    },
  };

  // 열람자는 서버에 보내기 전에 막는다
  const guarded = Object.fromEntries(
    Object.entries(writer).map(([k, fn]) => [
      k,
      (...args: unknown[]) => (role() === 'admin' ? (fn as (...a: unknown[]) => Promise<unknown>)(...args) : Promise.reject(new Error(READ_ONLY_MESSAGE))),
    ]),
  ) as typeof writer;

  return { ...guarded, ...reader };
}
