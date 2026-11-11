/**
 * DataPort의 Supabase 구현. mock(src/data/mock/mockPort.ts)과 같은 동작을 한다.
 * - 로그인: 회원가입 화면이 아직 없어 익명 로그인으로 시작한다(같은 브라우저면 같은 사용자).
 * - 여러 행을 한 번에 바꾸는 일(적용·되돌리기·노드 삭제·리비전)은 DB 함수(supabase/migrations)가 한 트랜잭션으로 한다.
 * - 그림은 비공개 버킷 assets의 "<subject_id>/<asset_id>"에 두고, 화면에는 서명 URL로 보여 준다.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DataPort } from '../port';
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
  TextMark,
  Subject,
  SubjectSnapshot,
} from '../../types/schema';
import { fromRow, fromRows, toRow } from './rows';

type Row = Record<string, unknown>;
const BUCKET = 'assets';
const URL_TTL = 60 * 60; // 서명 URL 유효 시간(초)
/** 원본 파일 보관 상한 (Supabase 무료 플랜 업로드 한도 50MB보다 조금 작게) */
export const MAX_ORIGINAL = 45 * 1024 * 1024;

export function createSupabasePort(): DataPort {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !key) throw new Error('.env.local에 VITE_SUPABASE_URL과 VITE_SUPABASE_PUBLISHABLE_KEY가 없습니다.');
  const sb: SupabaseClient = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  // 첫 호출 때 한 번만 로그인한다
  let session: Promise<Id> | null = null;
  const uid = () =>
    (session ??= (async () => {
      const { data } = await sb.auth.getSession();
      if (data.session) return data.session.user.id;
      const { data: signed, error } = await sb.auth.signInAnonymously();
      if (error || !signed.user) {
        session = null;
        throw new Error(`로그인하지 못했습니다: ${error?.message ?? '알 수 없는 오류'}`);
      }
      return signed.user.id;
    })());

  /** Supabase 응답에서 데이터를 꺼내고, 오류면 한국어 문장으로 던진다 */
  function ok<T>(res: { data: T; error: { message: string } | null }, what: string): T {
    if (res.error) throw new Error(`${what}: ${res.error.message}`);
    return res.data;
  }

  const urlCache = new Map<Id, string>();

  const port: DataPort = {
    currentUserId: uid,

    async listSubjects() {
      const me = await uid();
      const rows = ok(await sb.from('subjects').select('*').eq('owner_id', me).order('sort_order', { nullsFirst: false }).order('created_at'), '과목 목록');
      return fromRows<Subject>(rows);
    },

    async createSubject(input) {
      await uid();
      const { exams = [], ...rest } = input;
      const subject = fromRow<Subject>(ok(await sb.from('subjects').insert(toRow(rest)).select().single(), '과목 만들기'));
      if (exams.length) ok(await sb.from('exams').insert(exams.map((e) => toRow({ ...e, subjectId: subject.id }))), '시험 저장');
      return subject;
    },

    async updateSubject(id, patch) {
      await uid();
      // 빈 값으로 지우는 것도 반영되게 undefined 대신 null을 보낸다
      const row = Object.fromEntries(Object.entries(toRow(patch)).map(([k, v]) => [k, v ?? null]));
      return fromRow<Subject>(ok(await sb.from('subjects').update(row).eq('id', id).select().single(), '과목 고치기'));
    },

    async deleteSubject(id) {
      await uid();
      const assets = ok(await sb.from('assets').select('storage_path').eq('subject_id', id), '그림 목록') as { storage_path: string }[];
      ok(await sb.from('subjects').delete().eq('id', id), '과목 지우기');
      if (assets.length) await sb.storage.from(BUCKET).remove(assets.map((a) => a.storage_path));
    },

    async saveExam(exam) {
      await uid();
      const row = toRow(exam);
      const res = exam.id ? await sb.from('exams').upsert(row).select().single() : await sb.from('exams').insert(row).select().single();
      return fromRow<Exam>(ok(res, '시험 저장'));
    },

    async reorderSubjects(ids) {
      await uid();
      await Promise.all(ids.map(async (id, i) => ok(await sb.from('subjects').update({ sort_order: i }).eq('id', id), '과목 순서')));
    },

    async saveClassEvent(input) {
      await uid();
      const { id, ...rest } = input;
      const row = Object.fromEntries(Object.entries(toRow(rest)).map(([k, v]) => [k, v ?? null]));
      const res = id
        ? await sb.from('class_events').update(row).eq('id', id).select().single()
        : await sb.from('class_events').insert(row).select().single();
      return fromRow<ClassEvent>(ok(res, '달력 저장'));
    },

    async deleteClassEvent(id) {
      await uid();
      ok(await sb.from('class_events').delete().eq('id', id), '달력 지우기');
    },

    async deleteExam(id) {
      await uid();
      ok(await sb.from('exams').delete().eq('id', id), '시험 지우기');
    },

    async getSnapshot(subjectId) {
      await uid();
      const raw = ok(await sb.rpc('get_snapshot', { p_subject_id: subjectId }), '과목 불러오기') as Record<string, Row[] | Row> | null;
      if (!raw) throw new Error('과목을(를) 찾지 못했습니다.');
      const list = (k: string) => (raw[k] as Row[] | undefined) ?? [];
      const revisions: SubjectSnapshot['revisions'] = {};
      for (const r of fromRows<BlockRevision>(list('revisions'))) revisions[r.blockId] = r;
      return {
        subject: fromRow<Subject>(raw.subject as Row),
        exams: fromRows(list('exams')),
        nodes: fromRows(list('nodes')),
        blocks: fromRows(list('blocks')),
        revisions,
        assets: fromRows(list('assets')),
        materials: fromRows(list('materials')),
        quizzes: fromRows(list('quizzes')),
        attempts: fromRows(list('attempts')),
        quizStates: fromRows(list('quiz_states')),
        lectures: fromRows(list('lectures')),
        classEvents: fromRows(list('class_events')),
      };
    },

    async renameNode(id, label) {
      await uid();
      ok(await sb.from('nodes').update({ label }).eq('id', id), '제목 바꾸기');
    },

    async deleteNode(id) {
      await uid();
      ok(await sb.rpc('delete_node', { p_node_id: id }), '목차 지우기');
    },

    async saveRevision({ blockId, draft, source, baseRevisionId }) {
      await uid();
      const rev = ok(
        await sb.rpc('save_revision', { p_block_id: blockId, p_markdown: draft.markdown, p_media_keys: draft.mediaKeys, p_source: source, p_base_revision_id: baseRevisionId }),
        '저장',
      ) as Row;
      return fromRow<BlockRevision>(rev);
    },

    async listRevisions(blockId) {
      await uid();
      return fromRows<BlockRevision>(ok(await sb.from('block_revisions').select('*').eq('block_id', blockId).order('created_at', { ascending: false }), '버전 기록'));
    },

    async createPostit(nodeId, draft) {
      await uid();
      const block = ok(await sb.rpc('create_postit', { p_node_id: nodeId, p_markdown: draft.markdown, p_media_keys: draft.mediaKeys }), '포스트잇') as Row;
      return fromRow<ContentBlock>(block);
    },

    async deleteBlock(id) {
      await uid();
      ok(await sb.from('content_blocks').delete().eq('id', id), '지우기');
    },

    async createMaterial({ file, parts, ...input }) {
      await uid();
      const id = crypto.randomUUID();
      // 원본은 같은 비공개 버킷에 "<subject_id>/materials/<id>"로. 무료 플랜은 파일 하나 50MB까지라 큰 원본은 조각(.1 .2 …)으로
      const base = `${input.subjectId}/materials/${id}`;
      const uploads: { path: string; blob: Blob }[] = parts?.length
        ? parts.map((p, i) => ({ path: `${base}.${i + 1}`, blob: p.blob }))
        : file && file.size <= MAX_ORIGINAL ? [{ path: base, blob: file }] : [];
      const done: string[] = [];
      try {
        for (const u of uploads) {
          ok(await sb.storage.from(BUCKET).upload(u.path, u.blob, { contentType: u.blob.type || 'application/octet-stream', upsert: false }), '원본 파일 올리기');
          done.push(u.path);
        }
      } catch (e) {
        if (done.length) await sb.storage.from(BUCKET).remove(done);
        throw e;
      }
      const storagePath = uploads.length ? base : undefined;
      const fileParts = parts?.length ? parts.map(({ from, through }) => ({ from, through })) : undefined;
      const pages = input.pages ?? [];
      const res = await sb.from('materials').insert(toRow({ ...input, id, pages, pageChars: pages.map((p) => p.text.length), storagePath, fileParts })).select('id, subject_id, name, kind, page_count, page_chars, storage_path, file_parts, applied_through, applied_at, created_at').single();
      if (res.error && done.length) await sb.storage.from(BUCKET).remove(done);
      return fromRow<Material>(ok(res, '자료 저장'));
    },

    async getMaterialPages(id, from = 1, to = Number.MAX_SAFE_INTEGER) {
      await uid();
      const row = ok(await sb.from('materials').select('pages').eq('id', id).single(), '자료 글자') as { pages: { page: number; text: string }[] };
      return (row.pages ?? []).filter((p) => p.page >= from && p.page <= to);
    },

    async deleteMaterial(id) {
      await uid();
      const row = ok(await sb.from('materials').select('storage_path, file_parts').eq('id', id).maybeSingle(), '자료') as { storage_path: string | null; file_parts: unknown[] | null } | null;
      ok(await sb.from('materials').delete().eq('id', id), '자료 지우기');
      const base = row?.storage_path;
      if (base) await sb.storage.from(BUCKET).remove(row.file_parts?.length ? row.file_parts.map((_, i) => `${base}.${i + 1}`) : [base]);
    },

    async getMaterialFileUrl(material, part = 0) {
      if (!material.storagePath) return '';
      await uid();
      const path = material.fileParts?.length ? `${material.storagePath}.${part + 1}` : material.storagePath;
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, URL_TTL, { download: material.name });
      return error || !data ? '' : data.signedUrl;
    },

    async uploadAsset({ blob, ...meta }) {
      await uid();
      const id = crypto.randomUUID();
      const path = `${meta.subjectId}/${id}`;
      ok(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/webp', upsert: false }), '그림 올리기');
      const res = await sb.from('assets').insert(toRow({ ...meta, id, storagePath: path })).select().single();
      if (res.error) {
        await sb.storage.from(BUCKET).remove([path]); // 행을 못 넣었으면 파일도 치운다
        throw new Error(res.error.message.includes('duplicate') ? `그림 키 ${meta.key}가 이미 있습니다.` : `그림 저장: ${res.error.message}`);
      }
      return fromRow<Asset>(res.data as Row);
    },

    async fillAsset(asset, blob) {
      await uid();
      const path = `${asset.subjectId}/${asset.id}`;
      ok(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/png', upsert: true }), '그림 올리기');
      urlCache.delete(asset.id);
      return fromRow<Asset>(ok(await sb.from('assets').update({ storage_path: path }).eq('id', asset.id).select().single(), '그림 저장'));
    },

    async getAssetUrl(asset) {
      if (!asset.storagePath) return '';
      if (asset.storagePath.startsWith('data:')) return asset.storagePath;
      const cached = urlCache.get(asset.id);
      if (cached) return cached;
      await uid();
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(asset.storagePath, URL_TTL);
      if (error || !data) return '';
      urlCache.set(asset.id, data.signedUrl);
      setTimeout(() => urlCache.delete(asset.id), (URL_TTL - 60) * 1000); // 만료 전에 새로 서명
      return data.signedUrl;
    },

    async retireQuiz(id) {
      await uid();
      ok(await sb.from('quizzes').update({ retired: true }).eq('id', id), '문제 지우기');
    },

    async addAttempt(input) {
      await uid();
      return fromRow<QuizAttempt>(ok(await sb.from('quiz_attempts').insert(toRow(input)).select().single(), '풀이 저장'));
    },

    async listMarks(subjectId) {
      const me = await uid();
      const rows = ok(await sb.from('text_marks').select('*').eq('user_id', me).eq('subject_id', subjectId), '펜 표시 불러오기') as Row[];
      return rows.map((r) => fromRow<TextMark>(r));
    },

    async addMark(input) {
      const me = await uid();
      const row = toRow({ ...input, id: crypto.randomUUID(), userId: me, createdAt: new Date().toISOString() });
      return fromRow<TextMark>(ok(await sb.from('text_marks').insert(row).select().single(), '펜 표시 저장'));
    },

    async deleteMarks(ids) {
      if (!ids.length) return;
      await uid();
      ok(await sb.from('text_marks').delete().in('id', ids), '펜 표시 지우기');
    },

    async saveQuizUserState({ quizId, bookmarked, feedbackMemo }) {
      const me = await uid();
      const prev = ok(await sb.from('quiz_user_state').select('*').eq('user_id', me).eq('quiz_id', quizId).maybeSingle(), '메모 불러오기') as Row | null;
      const before = prev ? fromRow<QuizUserState>(prev) : undefined;
      const next = {
        userId: me,
        quizId,
        bookmarked: bookmarked ?? before?.bookmarked ?? false,
        feedbackMemo: feedbackMemo ?? before?.feedbackMemo ?? null,
        updatedAt: new Date().toISOString(),
      };
      return fromRow<QuizUserState>(ok(await sb.from('quiz_user_state').upsert(toRow(next)).select().single(), '메모 저장'));
    },

    async saveLectureSession(input) {
      await uid();
      const { id, ...rest } = input;
      const res = id
        ? await sb.from('lecture_sessions').update(toRow(rest)).eq('id', id).select().single()
        : await sb.from('lecture_sessions').insert(toRow(rest)).select().single();
      return fromRow<LectureSession>(ok(res, '수업 기록 저장'));
    },

    async deleteLectureSession(id) {
      await uid();
      ok(await sb.from('lecture_sessions').delete().eq('id', id), '수업 기록 지우기');
    },

    async applyPlan(plan) {
      await uid();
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
      return fromRow<AIApplyJob>(ok(await sb.rpc('apply_plan', { p }), '반영') as Row);
    },

    async undoApplyJob(jobId) {
      await uid();
      const paths = (ok(await sb.rpc('undo_apply_job', { p_job_id: jobId }), '되돌리기') as string[] | null) ?? [];
      const files = paths.filter(Boolean); // 빈 그림 자리는 파일이 없다
      if (files.length) await sb.storage.from(BUCKET).remove(files);
    },

    async listApplyJobs(subjectId) {
      await uid();
      return fromRows<AIApplyJob>(ok(await sb.from('ai_apply_jobs').select('*').eq('subject_id', subjectId).order('applied_at', { ascending: false }), '적용 기록'));
    },
  };
  return port;
}
