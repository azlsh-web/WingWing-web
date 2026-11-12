/**
 * 열람(읽기) + 자기 기록. 모두 승인된 사용자만.
 * DB는 사용자 토큰으로 부른다 → RLS가 "공개한 과목만 · 내 기록만"을 한 번 더 막는다.
 */
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { Services } from '../types.js';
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

export function subjectRoutes(services: Services, { isAuthenticated, requireApproved }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireApproved);
  const db = (token: string) => services.forUser(token);

  // 관리자는 자기 과목 전부, 열람자는 공개한 과목만 (RLS가 공개·승인을 다시 확인)
  r.get('/subjects', async (req, res) => {
    const auth = need(req.auth);
    const admin = auth.role === 'admin';
    const rows = await db(auth.token).listSubjects(admin ? { ownerId: auth.id } : { publishedOnly: true });
    res.json({ subjects: rows });
  });

  r.get('/subjects/:id/snapshot', async (req, res) => {
    const auth = need(req.auth);
    const snap = await db(auth.token).getSnapshot(idParam(req.params.id));
    if (!snap) throw new HttpError(404, 'not_found', '과목을 찾지 못했습니다.');
    res.json({ snapshot: snap });
  });

  // 그림·원본 파일 서명 URL. 경로 첫 폴더가 그 과목이어야 한다 (Storage RLS도 같은 걸 본다)
  r.post('/subjects/:id/signed-url', async (req, res) => {
    const auth = need(req.auth);
    const subjectId = idParam(req.params.id);
    const { path, download } = parse(signBody, req.body, '파일 주소');
    if (!path.startsWith(`${subjectId}/`) || path.includes('..')) throw new HttpError(403, 'forbidden', '이 과목의 파일이 아닙니다.');
    const url = await db(auth.token).signFile(path, download);
    res.json({ url: url ?? '' });
  });

  // 펜 표시
  r.get('/subjects/:id/marks', async (req, res) => {
    const auth = need(req.auth);
    res.json({ marks: await db(auth.token).listMarks(idParam(req.params.id)) });
  });
  r.post('/subjects/:id/marks', async (req, res) => {
    const auth = need(req.auth);
    const body = parse(markBody, req.body, '펜 표시');
    const row = { ...body, id: body.id ?? crypto.randomUUID(), subject_id: idParam(req.params.id), user_id: auth.id };
    res.status(201).json({ mark: await db(auth.token).addMark(row) });
  });
  r.delete('/marks', async (req, res) => {
    const auth = need(req.auth);
    const { ids } = parse(z.object({ ids: z.array(uuid).max(500) }), req.body, '펜 표시 지우기');
    await db(auth.token).deleteMarks(ids);
    res.status(204).end();
  });

  // 문제 풀이 (시도마다 한 줄, 고치지 않는다)
  r.post('/attempts', async (req, res) => {
    const auth = need(req.auth);
    const body = parse(attemptBody, req.body, '풀이');
    res.status(201).json({ attempt: await db(auth.token).addAttempt({ ...body, user_id: auth.id }) });
  });

  // 북마크·메모
  r.put('/quiz-states/:quizId', async (req, res) => {
    const auth = need(req.auth);
    const body = parse(quizStateBody, req.body, '문제 메모');
    const row = { ...body, quiz_id: idParam(req.params.quizId), user_id: auth.id };
    res.json({ state: await db(auth.token).saveQuizState(row) });
  });

  // 내 포스트잇 (user_notes)
  r.get('/subjects/:id/notes', async (req, res) => {
    const auth = need(req.auth);
    res.json({ notes: await db(auth.token).listNotes(idParam(req.params.id)) });
  });
  r.post('/subjects/:id/notes', async (req, res) => {
    const auth = need(req.auth);
    const body = parse(noteBody, req.body, '포스트잇');
    res.status(201).json({ note: await db(auth.token).createNote({ ...body, subject_id: idParam(req.params.id), user_id: auth.id }) });
  });
  r.patch('/notes/:id', async (req, res) => {
    const auth = need(req.auth);
    const { markdown } = parse(noteBody.pick({ markdown: true }), req.body, '포스트잇');
    const note = await db(auth.token).updateNote(idParam(req.params.id), markdown);
    if (!note) throw new HttpError(404, 'not_found', '포스트잇을 찾지 못했습니다.');
    res.json({ note });
  });
  r.delete('/notes/:id', async (req, res) => {
    const auth = need(req.auth);
    await db(auth.token).deleteNote(idParam(req.params.id));
    res.status(204).end();
  });

  return r;
}
