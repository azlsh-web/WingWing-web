/**
 * 관리자: 자료(교재·강의노트 원본)와 그림. 파일은 서버가 정한 경로의 "서명 업로드 URL"로 브라우저가 Storage에 직접 올린다
 * (45MB 원본이 서버를 거치지 않게). 순서: ① 올릴 곳 받기 → ② 브라우저가 올리기 → ③ 행 저장
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireOwn, requireOwnRow } from '../access.js';
import { HttpError } from '../errors.js';
import { need, type Guards } from '../middlewares/auth.js';
import type { Repo, Row } from '../types.js';
import { fields, idParam, parse } from './validate.js';

/** 자료 목록에 쓰는 칸 (쪽 글자 pages는 크므로 뺀다) */
const MATERIAL_COLUMNS = 'id, subject_id, name, kind, page_count, page_chars, storage_path, file_parts, applied_through, applied_at, created_at';
const materialBase = (subjectId: string, id: string) => `${subjectId}/materials/${id}`;
/** 큰 원본은 쪽 범위 조각(.1 .2 …) */
const materialPaths = (base: string, parts: number) => (parts > 0 ? Array.from({ length: parts }, (_, i) => `${base}.${i + 1}`) : [base]);

export function adminFileRoutes(repo: Repo, { isAuthenticated, requireAdmin }: Guards) {
  const r = Router();
  r.use(isAuthenticated, requireAdmin);

  // ── 자료
  // ① 올릴 곳: 새 자료 id와 조각 수만큼 서명 업로드 URL
  r.post('/subjects/:id/materials/upload-urls', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const { parts } = parse(z.object({ parts: z.number().int().min(0).max(200) }), req.body, '올릴 곳');
    const id = crypto.randomUUID();
    const uploads = await Promise.all(materialPaths(materialBase(s.id, id), parts).map((p) => repo.uploadUrl(p, false)));
    res.json({ id, uploads });
  });

  // ③ 행 저장. 파일 경로는 서버가 정한다(id로부터) — 본문의 storage_path는 믿지 않는다
  r.post('/subjects/:id/materials', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const id = idParam(req.body?.id, '자료 id');
    const { has_file, ...rest } = fields(req.body, '자료');
    delete rest.storage_path;
    const row: Row = { ...rest, id, subject_id: s.id, storage_path: has_file === true ? materialBase(s.id, id) : null };
    res.status(201).json({ material: (await repo.insert('materials', [row], { select: MATERIAL_COLUMNS }))[0] });
  });

  r.get('/materials/:id/pages', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'materials', id);
    const { from, to } = parse(z.object({ from: z.coerce.number().int().min(1).default(1), to: z.coerce.number().int().min(1).optional() }), req.query, '쪽');
    const row = (await repo.find('materials', { id }, { select: 'pages' }))[0] as { pages?: { page: number; text: string }[] } | undefined;
    res.json({ pages: (row?.pages ?? []).filter((p) => p.page >= from && (to === undefined || p.page <= to)) });
  });

  r.delete('/materials/:id', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    await requireOwnRow(repo, auth, 'materials', id);
    const row = (await repo.find('materials', { id }, { select: 'storage_path, file_parts' }))[0] as { storage_path: string | null; file_parts: unknown[] | null } | undefined;
    await repo.remove('materials', { id });
    if (row?.storage_path) await repo.removeFiles(materialPaths(row.storage_path, row.file_parts?.length ?? 0)).catch(() => {});
    res.status(204).end();
  });

  // ── 그림
  // ① 새 그림 올릴 곳 (id·경로는 서버가 정한다)
  r.post('/subjects/:id/assets/upload-url', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const id = crypto.randomUUID();
    res.json({ id, ...(await repo.uploadUrl(`${s.id}/${id}`, false)) });
  });
  // ③ 그림 행
  r.post('/subjects/:id/assets', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const id = idParam(req.body?.id, '그림 id');
    const meta = parse(z.object({ key: z.string().min(1).max(200), caption: z.string().max(2000).optional() }), req.body, '그림');
    try {
      res.status(201).json({ asset: (await repo.insert('assets', [{ ...meta, id, subject_id: s.id, storage_path: `${s.id}/${id}` }]))[0] });
    } catch (e) {
      await repo.removeFiles([`${s.id}/${id}`]).catch(() => {}); // 행을 못 넣었으면 파일도 치운다
      if (e instanceof HttpError && /duplicate/i.test(e.message)) throw new HttpError(409, 'duplicate', `그림 키 ${meta.key}가 이미 있습니다.`);
      throw e;
    }
  });
  // 빈 그림 자리에 파일 넣기: ① 덮어쓰기 업로드 URL → ② 올리기 → ③ 경로 기록
  r.post('/assets/:id/fill-url', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    const sid = await requireOwnRow(repo, auth, 'assets', id);
    res.json(await repo.uploadUrl(`${sid}/${id}`, true));
  });
  r.post('/assets/:id/filled', async (req, res) => {
    const auth = need(req.auth);
    const id = idParam(req.params.id);
    const sid = await requireOwnRow(repo, auth, 'assets', id);
    res.json({ asset: (await repo.update('assets', { id }, { storage_path: `${sid}/${id}` }))[0] });
  });

  // 올리다 실패한 파일 치우기 (내 과목 폴더만)
  r.post('/subjects/:id/files/remove', async (req, res) => {
    const auth = need(req.auth);
    const s = await requireOwn(repo, auth, idParam(req.params.id));
    const { paths } = parse(z.object({ paths: z.array(z.string().min(1).max(500)).max(500) }), req.body, '지울 파일');
    if (paths.some((p) => !p.startsWith(`${s.id}/`) || p.includes('..'))) throw new HttpError(403, 'forbidden', '이 과목의 파일이 아닙니다.');
    await repo.removeFiles(paths);
    res.status(204).end();
  });

  return r;
}
