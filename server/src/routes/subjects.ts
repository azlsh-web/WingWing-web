/**
 * 열람(읽기) + 자기 기록. 모두 승인된 사용자만 (isAuthenticated → requireApproved).
 * - 과목: 주인이거나 공개(published)한 과목만 (access.ts)
 * - 기록: user_id = req.auth.id 로만 쓰고 읽는다
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireRead } from '../access.js';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { Filters, Repo, Row } from '../types.js';
import { idParam, parse, uuid } from './validate.js';

const markBody = z.object({
  id: uuid.optional(),
  block_id: uuid,
  quote: z.string().min(1).max(2000),
  occurrence: z.number().int().min(0),
  style: z.enum(['highlight', 'underline']),
  color: z.enum(['yellow', 'green', 'blue', 'pink']),
});
const attemptBody = z.object({
  quiz_id: uuid,
  selected_choice: z.number().int().nullable(),
  is_correct: z.boolean(),
  content_hash: z.string().min(1).max(200),
});
const quizStateBody = z.object({ bookmarked: z.boolean().optional(), feedback_memo: z.string().max(20000).nullable().optional() });
const noteBody = z.object({ node_id: uuid.nullable().optional(), block_id: uuid.nullable().optional(), markdown: z.string().min(1).max(20000) });
const signBody = z.object({ path: z.string().min(1).max(500), download: z.string().max(300).optional() });

/** 주인이 아닌 사람에게는 빼는 칸: 수업 기록(전사본)·🪄 적용 이력은 주인 것 */
const OWNER_ONLY_KEYS = ['lectures'];

export function subjectRoutes(repo: Repo, { isAuthenticated, requireApproved }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireApproved);

  async function quizSubject(quizId: string): Promise<string> {
    const q = (await repo.find('quizzes', { id: quizId }, { select: 'subject_id' }))[0];
    if (!q) throw new HttpError(404, 'not_found', '문제를 찾지 못했습니다.');
    return String(q.subject_id);
  }

  // 관리자: 내 과목 전부 · 열람자: 공개한 과목
  r.get('/subjects', async (req, res) => {
    const auth = need(req.auth);
    const filters: Filters = auth.role === 'admin' ? { owner_id: auth.id } : { published: true };
    const rows = await repo.find('subjects', filters, { order: [{ col: 'sort_order' }, { col: 'created_at' }] });
    res.json({ subjects: rows });
  });

  // get_snapshot을 "이 사람으로" 부른다 → 풀이·메모는 이 사람 것만 (DB 함수가 auth.uid()로 거른다)
  r.get('/subjects/:id/snapshot', async (req, res) => {
    const auth = need(req.auth);
    const subject = await requireRead(repo, auth, idParam(req.params.id));
    const snap = (await repo.rpcAs(auth.id, 'get_snapshot', { p_subject_id: subject.id })) as Row | null;
    if (!snap) throw new HttpError(404, 'not_found', '과목을 찾지 못했습니다.');
    if (subject.owner_id !== auth.id) for (const k of OWNER_ONLY_KEYS) snap[k] = [];
    res.json({ snapshot: snap });
  });

  // 그림·원본 파일 서명 URL. 경로 첫 폴더 = 과목 id, 그 과목을 읽을 수 있어야 한다
  r.post('/subjects/:id/signed-url', async (req, res) => {
    const auth = need(req.auth);
    const subject = await requireRead(repo, auth, idParam(req.params.id));
    const { path, download } = parse(signBody, req.body, '파일 주소');
    if (!path.startsWith(`${subject.id}/`) || path.includes('..')) throw new HttpError(403, 'forbidden', '이 과목의 파일이 아닙니다.');
    if (subject.owner_id !== auth.id && path.startsWith(`${subject.id}/lectures/`)) throw new HttpError(403, 'forbidden', '수업 녹음은 주인만 받을 수 있습니다.');
    res.json({ url: (await repo.signUrl(path, download)) ?? '' });
  });

  // 펜 표시
  r.get('/subjects/:id/marks', async (req, res) => {
    const auth = need(req.auth);
    const subject = await requireRead(repo, auth, idParam(req.params.id));
    res.json({ marks: await repo.find('text_marks', { user_id: auth.id, subject_id: subject.id }) });
  });
  r.post('/subjects/:id/marks', async (req, res) => {
    const auth = need(req.auth);
    const subject = await requireRead(repo, auth, idParam(req.params.id));
    const body = parse(markBody, req.body, '펜 표시');
    const row = { ...body, id: body.id ?? crypto.randomUUID(), subject_id: subject.id, user_id: auth.id };
    res.status(201).json({ mark: (await repo.insert('text_marks', [row]))[0] });
  });
  r.delete('/marks', async (req, res) => {
    const auth = need(req.auth);
    const { ids } = parse(z.object({ ids: z.array(uuid).max(500) }), req.body, '펜 표시 지우기');
    if (ids.length) await repo.remove('text_marks', { user_id: auth.id, id: ids });
    res.status(204).end();
  });

  // 문제 풀이 (시도마다 한 줄, 고치지 않는다)
  r.post('/attempts', async (req, res) => {
    const auth = need(req.auth);
    const body = parse(attemptBody, req.body, '풀이');
    await requireRead(repo, auth, await quizSubject(body.quiz_id));
    res.status(201).json({ attempt: (await repo.insert('quiz_attempts', [{ ...body, user_id: auth.id }]))[0] });
  });

  // 북마크·메모 (안 보낸 칸은 이전 값을 지킨다)
  r.put('/quiz-states/:quizId', async (req, res) => {
    const auth = need(req.auth);
    const quizId = idParam(req.params.quizId);
    const body = parse(quizStateBody, req.body, '문제 메모');
    await requireRead(repo, auth, await quizSubject(quizId));
    const prev = (await repo.find('quiz_user_state', { user_id: auth.id, quiz_id: quizId }))[0];
    const next = {
      user_id: auth.id,
      quiz_id: quizId,
      bookmarked: body.bookmarked ?? prev?.bookmarked ?? false,
      feedback_memo: body.feedback_memo !== undefined ? body.feedback_memo : (prev?.feedback_memo ?? null),
      updated_at: new Date().toISOString(),
    };
    res.json({ state: (await repo.insert('quiz_user_state', [next], { upsert: true }))[0] });
  });

  // 내 포스트잇 (user_notes)
  r.get('/subjects/:id/notes', async (req, res) => {
    const auth = need(req.auth);
    const subject = await requireRead(repo, auth, idParam(req.params.id));
    res.json({ notes: await repo.find('user_notes', { user_id: auth.id, subject_id: subject.id }, { order: [{ col: 'created_at' }] }) });
  });
  r.post('/subjects/:id/notes', async (req, res) => {
    const auth = need(req.auth);
    const subject = await requireRead(repo, auth, idParam(req.params.id));
    const body = parse(noteBody, req.body, '포스트잇');
    res.status(201).json({ note: (await repo.insert('user_notes', [{ ...body, subject_id: subject.id, user_id: auth.id }]))[0] });
  });
  r.patch('/notes/:id', async (req, res) => {
    const auth = need(req.auth);
    const { markdown } = parse(noteBody.pick({ markdown: true }), req.body, '포스트잇');
    const [note] = await repo.update('user_notes', { id: idParam(req.params.id), user_id: auth.id }, { markdown, updated_at: new Date().toISOString() });
    if (!note) throw new HttpError(404, 'not_found', '포스트잇을 찾지 못했습니다.');
    res.json({ note });
  });
  r.delete('/notes/:id', async (req, res) => {
    const auth = need(req.auth);
    await repo.remove('user_notes', { id: idParam(req.params.id), user_id: auth.id });
    res.status(204).end();
  });

  return r;
}
