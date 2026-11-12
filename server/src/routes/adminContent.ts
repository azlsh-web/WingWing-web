/**
 * 관리자 쓰기 — 기능별 엔드포인트 (화면 → 등록 요청(API) → DB).
 * 순서는 늘 같다: requireAdmin → "내 과목인가"(access.ts) → DB. 주인·과목 칸은 서버가 채운다.
 * 콘텐츠 칸(과목 정보·시험·수업 기록)의 세부 모양은 DB 제약이 검사한다 — Lead가 콘텐츠 구조를 바꾸는 중이라 서버가 열을 하나하나 묶지 않는다.
 * 여러 행을 한 번에 바꾸는 일(🪄 반영·되돌리기·목차 삭제·리비전·포스트잇)은 원래 DB 함수를 "그 관리자로"(run_as_user) 부른다.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireOwn, requireOwnRow } from '../access.js';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { Repo, Row } from '../types.js';
import { fields, idParam, parse, uuid } from './validate.js';

const one = (rows: Row[], what: string) => {
  if (!rows[0]) throw new HttpError(404, 'not_found', `${what}: 찾지 못했습니다.`);
  return rows[0];
};

export function adminContentRoutes(repo: Repo, { isAuthenticated, requireAdmin }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireAdmin);

  // ── 과목
  r.post('/subjects', async (req, res) => {
    const auth = need(req.auth);
    const { exams, ...rest } = fields(req.body, '과목');
    const subject = one(await repo.insert('subjects', [{ ...rest, owner_id: auth.id }]), '과목');
    const examRows = parse(z.array(z.record(z.string(), z.unknown())).optional(), exams, '시험') ?? [];
    if (examRows.length) await repo.insert('exams', examRows.map((e) => ({ ...fields(e, '시험'), subject_id: subject.id })));
    res.status(201).json({ subject });
  });

  // 과목 정보·공개(published) 바꾸기
  r.patch('/subjects/:id', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    res.json({ subject: one(await repo.update('subjects', { id: s.id }, fields(req.body, '과목 고치기')), '과목') });
  });

  r.delete('/subjects/:id', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const files = await repo.find('assets', { subject_id: s.id }, { select: 'storage_path' });
    await repo.remove('subjects', { id: s.id });
    await repo.removeFiles(files.map((a) => String(a.storage_path ?? '')).filter((p) => p && !p.startsWith('data:'))).catch(() => {});
    res.status(204).end();
  });

  r.put('/subjects/order', async (req, res) => {
    const auth = need(req.auth);
    const { ids } = parse(z.object({ ids: z.array(uuid).max(200) }), req.body, '과목 순서');
    for (const id of ids) await requireOwn(repo, auth, id);
    await Promise.all(ids.map((id, i) => repo.update('subjects', { id }, { sort_order: i })));
    res.status(204).end();
  });

  // ── 시험 · 달력 (같은 모양: 과목에 달린 행 하나 넣기/고치기/지우기)
  for (const [path, table, what] of [['exams', 'exams', '시험'], ['class-events', 'class_events', '달력']] as const) {
    r.post(`/subjects/:id/${path}`, async (req, res) => {
      const auth = need(req.auth);
      const s = await requireOwn(repo, auth, idParam(req.params.id));
      const id = req.body?.id === undefined ? undefined : idParam(req.body.id, `${what} id`);
      const row = fields(req.body, what);
      if (id) {
        if ((await requireOwnRow(repo, auth, table, id)) !== s.id) throw new HttpError(400, 'bad_request', `${what}: 다른 과목의 것입니다.`);
        res.json({ row: one(await repo.update(table, { id }, row), what) });
      } else {
        res.status(201).json({ row: one(await repo.insert(table, [{ ...row, subject_id: s.id }]), what) });
      }
    });
    r.delete(`/${path}/:id`, async (req, res) => {
      const auth = need(req.auth);
      const id = idParam(req.params.id);
      await requireOwnRow(repo, auth, table, id);
      await repo.remove(table, { id });
      res.status(204).end();
    });
  }

  // ── 목차
  r.patch('/nodes/:id', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'nodes', id);
    const { label } = parse(z.object({ label: z.string().trim().min(1).max(300) }), req.body, '제목');
    await repo.update('nodes', { id }, { label });
    res.status(204).end();
  });
  r.delete('/nodes/:id', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'nodes', id);
    await repo.rpcAs(auth.id, 'delete_node', { p_node_id: id }); // 아래 노드·블록까지, 기록 있는 문제는 retired
    res.status(204).end();
  });

  // ── 블록: 직접 고치기·되돌리기(리비전), 포스트잇, 지우기
  r.get('/blocks/:id/revisions', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'content_blocks', id);
    res.json({ revisions: await repo.find('block_revisions', { block_id: id }, { order: [{ col: 'created_at', ascending: false }] }) });
  });
  r.post('/blocks/:id/revisions', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'content_blocks', id);
    const body = parse(
      z.object({ markdown: z.string().max(200_000), media_keys: z.array(z.string().max(200)).max(500), source: z.enum(['user-edit', 'restore']), base_revision_id: uuid }),
      req.body,
      '저장',
    );
    const revision = await repo.rpcAs(auth.id, 'save_revision', {
      p_block_id: id, p_markdown: body.markdown, p_media_keys: body.media_keys, p_source: body.source, p_base_revision_id: body.base_revision_id,
    });
    res.status(201).json({ revision });
  });
  r.post('/nodes/:id/postits', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'nodes', id);
    const body = parse(z.object({ markdown: z.string().max(200_000), media_keys: z.array(z.string().max(200)).max(500) }), req.body, '포스트잇');
    const block = await repo.rpcAs(auth.id, 'create_postit', { p_node_id: id, p_markdown: body.markdown, p_media_keys: body.media_keys });
    res.status(201).json({ block });
  });
  r.delete('/blocks/:id', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'content_blocks', id);
    await repo.remove('content_blocks', { id });
    res.status(204).end();
  });

  // ── 문제: 지우는 대신 retired (기록이 달린 문제는 지우지 않는다)
  r.post('/quizzes/:id/retire', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'quizzes', id);
    await repo.update('quizzes', { id }, { retired: true });
    res.status(204).end();
  });

  // ── 수업 기록 (전사본·녹음 상태)
  r.post('/subjects/:id/lectures', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const id = req.body?.id === undefined ? undefined : idParam(req.body.id, '수업 기록 id');
    const row = fields(req.body, '수업 기록');
    if (id) {
      if ((await requireOwnRow(repo, auth, 'lecture_sessions', id)) !== s.id) throw new HttpError(400, 'bad_request', '수업 기록: 다른 과목의 것입니다.');
      res.json({ lecture: one(await repo.update('lecture_sessions', { id }, row), '수업 기록') });
    } else {
      res.status(201).json({ lecture: one(await repo.insert('lecture_sessions', [{ ...row, subject_id: s.id }]), '수업 기록') });
    }
  });
  r.delete('/lectures/:id', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'lecture_sessions', id);
    await repo.remove('lecture_sessions', { id });
    res.status(204).end();
  });

  // ── 🪄 반영 · 되돌리기 · 기록
  // ApplyPlan 모양은 src/core(planApply)와 apply_plan DB 함수가 정한다. 서버는 과목 주인만 확인하고 그대로 넘긴다
  r.post('/subjects/:id/apply', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const { p } = parse(z.object({ p: z.object({ job: z.object({ subject_id: uuid }).loose() }).loose() }), req.body, '반영');
    if (p.job.subject_id !== s.id) throw new HttpError(400, 'bad_request', '반영: 다른 과목의 계획입니다.');
    res.json({ job: await repo.rpcAs(auth.id, 'apply_plan', { p }) });
  });
  r.post('/apply-jobs/:id/undo', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'ai_apply_jobs', id);
    const paths = ((await repo.rpcAs(auth.id, 'undo_apply_job', { p_job_id: id })) as string[] | null) ?? [];
    await repo.removeFiles(paths.filter(Boolean)).catch(() => {}); // 그 반영이 만든 그림 파일. 빈 그림 자리는 파일이 없다
    res.status(204).end();
  });
  r.get('/subjects/:id/apply-jobs', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    res.json({ jobs: await repo.find('ai_apply_jobs', { subject_id: s.id }, { order: [{ col: 'applied_at', ascending: false }] }) });
  });

  return r;
}
