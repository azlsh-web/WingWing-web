/**
 * ④ 반영 — 서버 CLI(npm run workflow -- apply)와 같은 순서, 같은 결과 상태(사이트에서 한 것과 같게, cli-equals-site-action):
 *   쓰인 그림 확인(없으면 가공 자리로 잘라 올림) → 같은 장의 앞 반영 되돌리기 → 장 번호 자리 찾기 → buildPlan → apply_plan 한 번(자료·수업 기록 반영 시각 포함)
 * 검사 오류가 하나라도 있으면 반영하지 않는다.
 */
import { buildPlan, type WfParsed, type WfReport } from '../../../core';
import type { DataPort } from '../../../data/port';
import type { Id, Material, SubjectSnapshot } from '../../../types/schema';
import { canvasBlob, cropBox, renderPage } from './pdfpages';
import { requestPrefix, type ProcFigure, type Processed, type Workbench } from './workbench';

/** 검사를 통과한 장 하나 (반영할 것) — files = 결과 파일 이름 → 글 */
export type ChapterCheck = { chapter: string; got: string[]; files: Record<string, string>; lectures: string[]; report: WfReport; parsed: WfParsed; missing: string[] };

const FIG_USE = /!\[([^\]]*)\]\(fig:([^)\s]+)\)/g;

/** 결과 글에서 쓰인 그림 키 → 설명 */
export function usedFigures(files: Record<string, string>): Map<string, string> {
  const used = new Map<string, string>();
  for (const t of Object.values(files)) for (const m of t.matchAll(FIG_USE)) if (!used.has(m[2]!)) used.set(m[2]!, m[1]!);
  return used;
}

const materialOf = (p: Processed, materials: Material[], short: string) => {
  const pm = Object.values(p.materials).find((m) => m.short === short);
  return { m: materials.find((x) => x.id === pm?.materialId), offset: pm?.pageOffset ?? 0 };
};

/** 스캔 그림 하나를 잘라 올린다 → assetId */
export async function uploadCrop(port: DataPort, subjectId: Id, p: Processed, materials: Material[], f: ProcFigure): Promise<Id> {
  const { m } = materialOf(p, materials, f.material);
  if (!m) throw new Error(`그림 ${f.key}: 자료 ${f.material}이 없어요`);
  const page = await renderPage(port, m, f.pdfPage);
  const blob = await canvasBlob(f.box ? cropBox(page, f.box) : page);
  return (await port.uploadAsset({ subjectId, key: f.key, blob, caption: f.caption })).id;
}

/** 쓰인 그림 중 아직 없는 것만 올린다 (이미 있는 키는 그대로 — CLI ensureFigures와 같다) */
async function ensureFigures(port: DataPort, snap: SubjectSnapshot, p: Processed, used: Map<string, string>, materials: Material[], onStep: (s: string) => void): Promise<Processed> {
  const have = new Set(snap.assets.map((a) => a.key));
  let figures = p.figures;
  for (const key of used.keys()) {
    if (have.has(key)) continue;
    const fig = figures.find((f) => f.key === key);
    if (fig) {
      onStep(`그림 ${key} 자르는 중…`);
      const assetId = await uploadCrop(port, snap.subject.id, p, materials, fig);
      figures = figures.map((f) => (f.key === key ? { ...f, assetId } : f));
      continue;
    }
    // v3는 가공 결과를 받을 때 AI가 자른 그림을 모두 올려 둔다 — 여기까지 왔으면 가공 데이터에 없는 키다
    throw new Error(`그림 ${key}가 가공 데이터에 없어요`);
  }
  return { ...p, figures };
}

/** 장 번호 순서로 최상위 자리 (CLI chapterSlot) */
function chapterSlot(snap: SubjectSnapshot, label: string) {
  const num = (s: string) => Number(/^(\d+)/.exec(s)?.[1] ?? Number.NaN);
  const rows = snap.nodes.filter((n) => !n.parentId).sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
  const me = num(label);
  // 날짜별 실습·프로젝트처럼 번호 없는 새 장은 기존 목차 뒤에 둔다.
  if (Number.isNaN(me)) return { afterPosition: rows.at(-1)?.position ?? null, beforePosition: null };
  const before = rows.filter((r) => num(r.label) < me).pop();
  const after = rows.find((r) => num(r.label) > me);
  return { afterPosition: before?.position ?? null, beforePosition: after?.position ?? null };
}

export async function applyChapter(port: DataPort, wb: Workbench, check: ChapterCheck, materials: Material[], onStep: (s: string) => void, note = ''): Promise<Workbench> {
  if (check.report.errors.length) throw new Error(`검사 오류 ${check.report.errors.length}개 — 반영하지 않아요`);
  const { chapter } = check;
  const ch = wb.processed.chapters[chapter]!;
  let snap = await port.getSnapshot(materials[0]?.subjectId ?? '');
  const subjectId = snap.subject.id;
  const processed = await ensureFigures(port, snap, wb.processed, usedFigures(check.files), materials, onStep);

  // 같은 장의 앞 반영은 되돌린다 (요청 id = wf:<장>:<시각>)
  const prefix = requestPrefix(chapter);
  for (const j of await port.listApplyJobs(subjectId)) {
    if (j.requestId.startsWith(prefix) && !j.undoneAt) { onStep(`앞 반영을 되돌리는 중…`); await port.undoApplyJob(j.id); }
  }
  snap = await port.getSnapshot(subjectId);

  const materialIds = Object.fromEntries(Object.values(processed.materials).map((m) => [m.short, m.materialId]));
  const now = new Date().toISOString();
  const plan = buildPlan(check.parsed, {
    subjectId, materialIds, ...chapterSlot(snap, check.parsed.chapters[0]?.label ?? chapter),
    requestId: prefix + now, now, note: `${snap.subject.name} ${chapter} 🪄 반영${note ? ` — ${note}` : ''}`,
  });
  const usedMats = [...Object.keys(ch.ranges).map((s) => materialIds[s]!), ...(ch.noteId ? [ch.noteId] : []), ...(ch.extraIds ?? [])].filter(Boolean);
  onStep('반영하는 중…');
  const job = await port.applyPlan({
    ...plan,
    // 사이트 🪄 반영처럼: 쓴 자료·수업 기록에 반영 시각 (되돌리면 다시 대기)
    appliedMaterialIds: [...new Set(usedMats)],
    appliedLectureIds: snap.lectures.filter((l) => check.lectures.includes(l.date)).map((l) => l.id),
  });
  return {
    ...wb,
    processed: { ...processed, chapters: { ...processed.chapters, [chapter]: { ...ch, lectures: check.lectures } } },
    results: { ...wb.results, [chapter]: check.files },
    applied: { ...wb.applied, [chapter]: { jobId: job.id, at: now, keys: plan.keyToBlockId } },
  };
}
