/**
 * 🪄 v3 반영 (docs/MAGIC_V3.md, L5 1단계) — 검사를 통과한 결과만 넣는다.
 *   가공 결과: 쪽 글·찍힌 쪽은 작업대에, AI가 자른 그림은 받은 파일 그대로 그림으로 올린다(사이트가 다시 자르지 않는다).
 *   만들기 결과: 장은 지금 반영 경로(applyChapter) 그대로. 수업 블록은 장과 따로 — 수업 날짜·장마다 반영 하나.
 * 장을 다시 반영하면 DB가 개념을 지우면서 거기 붙은 수업 블록도 함께 지운다(anchor on delete cascade).
 * 그래서 수업 블록 글은 작업대(lectureNotes)에 보관하고, 장을 반영할 때마다 그 장의 수업 블록을 다시 붙인다(syncLectures).
 */
import { positionBetween } from '../../../core/position';
import type { DataPort } from '../../../data/port';
import type { AIApplyJob, ApplyPlan, BlockRevision, ContentBlock, Id, LectureSession, Material, SubjectSnapshot } from '../../../types/schema';
import { PROTOCOL } from '../../../types/schema';
import { applyChapter, type ChapterCheck } from './apply';
import type { MakeCheck } from './makeresult';
import { mergeRead, type ReadCheck } from './readresult';
import type { LectureNote, Workbench } from './workbench';
import { buildRevisionPlan } from './revise';

type Step = (s: string) => void;

// ───────── 가공 결과 ─────────

/**
 * 가공 결과 반영: 받은 쪽을 합치고(장·쪽 차이는 처음부터 다시 계산), 받은 그림 파일을 새 이름으로 올린다.
 * images = 결과 zip 안 그림 파일 (zip 안 이름 → 파일). 검사가 정한 이름(그림/c1-03.png)으로 찾는다.
 */
export async function applyRead(port: DataPort, snap: SubjectSnapshot, wb: Workbench, got: ReadCheck, materials: Material[], images: Record<string, Blob>, onStep: Step = () => {}): Promise<Workbench> {
  if (got.rejected) throw new Error(got.rejected);
  const { processed, renamed } = mergeRead(wb.processed, got, materials);
  const byName = (file: string) => images[file] ?? Object.entries(images).find(([n]) => n.endsWith(`/${file}`))?.[1];
  const figures = [...processed.figures];
  for (const g of got.figures) {
    const key = renamed[`${g.materialId}:${g.pdfPage}:${g.name}`]!;
    const blob = byName(g.file);
    if (!blob) throw new Error(`그림 ${g.name}의 파일을 zip에서 찾지 못했어요`);
    onStep(`그림 ${key} 올리는 중…`);
    // 같은 쪽을 다시 가공해 같은 이름이 나오면 그 그림 자리에 새 파일을 넣는다
    const had = snap.assets.find((a) => a.key === key);
    const asset = had ? await port.fillAsset(had, blob) : await port.uploadAsset({ subjectId: snap.subject.id, key, blob, caption: g.alt });
    const i = figures.findIndex((f) => f.key === key);
    if (i >= 0) figures[i] = { ...figures[i]!, assetId: asset.id };
  }
  // 맡겨 둔 zip의 결과를 받았으니 "결과 기다리는 중"을 지운다
  const next: Workbench = { ...wb, processed: { ...processed, figures } };
  delete next.sent;
  return next;
}

// ───────── 만들기 결과 ─────────

/** skipped = 틀려서 건너뛴 장·수업, 붙일 항목이 없어 못 붙인 수업 블록 */
export type MakeApplied = { chapters: string[]; lectures: string[]; skipped: string[] };

/**
 * 만들기 결과 반영: 오류 없는 장만 반영하고, 오류 없는 수업의 블록을 보관한 뒤 장마다 다시 붙인다.
 * 틀린 장·수업은 건너뛰고(skipped) 다음 할 일로 남는다.
 */
export async function applyMake(port: DataPort, subjectId: Id, wb: Workbench, check: MakeCheck, materials: Material[], sessions: LectureSession[], onStep: Step = () => {}): Promise<{ wb: Workbench; done: MakeApplied }> {
  if (check.rejected) throw new Error(check.rejected);
  const done: MakeApplied = { chapters: [], lectures: [], skipped: [] };
  let next = wb;
  // 수업 블록을 먼저 보관해 둔다 — 장 반영이 끝날 때 그 장의 블록이 함께 붙는다
  const notes = { ...(next.lectureNotes ?? {}) };
  const seen = new Set(next.processed.lecturesSeen ?? []);
  const lectureScopes = { ...next.processed.lectureScopes };
  for (const l of check.lectures) {
    if (l.errors.length) { done.skipped.push(`${l.date} 수업`); continue; }
    const scope = check.scope ?? [...new Set(l.blocks.map((b) => b.chapter))];
    notes[l.date] = [...(notes[l.date] ?? []).filter((b) => !scope.includes(b.chapter)), ...l.blocks];
    lectureScopes[l.date] = [...new Set([...(lectureScopes[l.date] ?? []), ...scope])];
    if (Object.keys(next.processed.chapters).filter((c) => next.processed.chapters[c]!.make !== false).every((c) => lectureScopes[l.date]!.includes(c))) seen.add(l.date);
    done.lectures.push(l.date);
  }
  next = { ...next, lectureNotes: notes, processed: { ...next.processed, lecturesSeen: [...seen].sort(), lectureScopes } };

  for (const r of check.chapters) {
    if (r.missing.length || !r.parsed || !r.report || r.report.errors.length) { done.skipped.push(r.chapter); continue; }
    onStep(`${r.chapter} 반영하는 중…`);
    if (next.applied[r.chapter]) {
      const { renames, ...plan } = buildRevisionPlan({ snap: await port.getSnapshot(subjectId), wb: next, chapter: r.chapter, parsed: r.parsed, parts: r.parts ?? ['개념', '설명', '문제'], now: new Date().toISOString() });
      await port.applyPlan(plan);
      for (const rename of renames) await port.renameNode(rename.id, rename.label);
      next = { ...next, results: { ...next.results, [r.chapter]: r.files } };
      if (next.learning) { const pending = { ...next.learning.pending }; delete pending[r.chapter]; next = { ...next, learning: { ...next.learning, pending } }; }
      done.chapters.push(r.chapter);
      continue;
    }
    const c: ChapterCheck = { chapter: r.chapter, got: Object.keys(r.files), files: r.files, lectures: [], report: r.report, parsed: r.parsed, missing: [] };
    const r2 = await reflectChapter(port, next, c, materials, sessions, onStep);
    // 장 이름은 처음엔 파일 첫 쪽 제목 — 만든 개념 박스의 장 이름으로 바꾼다 ("1장 Linux 명령어와 Vim" → "Linux 명령어와 Vim")
    const label = r.parsed.chapters[0]?.label.replace(/^\d+장\s*/, '').trim();
    const ch = r2.wb.processed.chapters[r.chapter];
    next = label && ch ? { ...r2.wb, processed: { ...r2.wb.processed, chapters: { ...r2.wb.processed.chapters, [r.chapter]: { ...ch, title: label } } } } : r2.wb;
    done.skipped.push(...r2.skipped);
    done.chapters.push(r.chapter);
    if (next.learning) { const pending = { ...next.learning.pending }; delete pending[r.chapter]; next = { ...next, learning: { ...next.learning, pending } }; }
  }
  // 이번에 새로 만들지 않은 장(이미 있던 장)에 붙는 수업 블록
  const touched = new Set(done.lectures.flatMap((d) => notes[d]!.map((b) => b.chapter)));
  for (const c of touched) if (!done.chapters.includes(c)) done.skipped.push(...(await syncLectures(port, subjectId, next, c, sessions, onStep)));
  return { wb: next, done };
}

/** 장 하나 반영 = 그 장의 수업 블록 떼기 → 장 다시 반영(applyChapter) → 보관한 수업 블록 다시 붙이기 */
export async function reflectChapter(port: DataPort, wb: Workbench, check: ChapterCheck, materials: Material[], sessions: LectureSession[], onStep: Step = () => {}): Promise<{ wb: Workbench; skipped: string[] }> {
  const subjectId = materials[0]?.subjectId ?? '';
  await undoLectureJobs(port, subjectId, check.chapter);
  const next = await applyChapter(port, wb, check, materials, onStep);
  return { wb: next, skipped: await syncLectures(port, subjectId, next, check.chapter, sessions, onStep) };
}

/** 수업 블록 반영 요청 id 머리: 장마다, 수업 날짜마다 하나 */
export const lecturePrefix = (chapter: string, date?: string) => `lec:${chapter}:${date ? `${date}:` : ''}`;

async function undoLectureJobs(port: DataPort, subjectId: Id, chapter: string) {
  for (const j of await port.listApplyJobs(subjectId)) if (j.requestId.startsWith(lecturePrefix(chapter)) && !j.undoneAt) await port.undoApplyJob(j.id);
}

/** 장 하나의 수업 블록을 보관한 글로 모두 다시 붙인다 (앞 것은 떼고). 장이 아직 반영 안 됐으면 그대로 둔다. 돌려주는 것 = 붙이지 못한 블록 ("1장 a08 10/30") */
export async function syncLectures(port: DataPort, subjectId: Id, wb: Workbench, chapter: string, sessions: LectureSession[], onStep: Step = () => {}): Promise<string[]> {
  const keys = wb.applied[chapter]?.keys;
  if (!keys) return [];
  const dates = Object.keys(wb.lectureNotes ?? {}).filter((d) => wb.lectureNotes![d]!.some((b) => b.chapter === chapter)).sort();
  await undoLectureJobs(port, subjectId, chapter);
  const skipped: string[] = [];
  for (const date of dates) {
    onStep(`${chapter} ${mmdd(date)} 수업 붙이는 중…`);
    const snap = await port.getSnapshot(subjectId);
    const { skippedKeys, ...plan } = buildLecturePlan({
      subjectId, chapter, date, now: new Date().toISOString(), keys, blocks: snap.blocks,
      notes: wb.lectureNotes![date]!.filter((b) => b.chapter === chapter),
      lectureIds: sessions.filter((s) => s.date === date).map((s) => s.id),
    });
    skipped.push(...skippedKeys.map((k) => `${chapter} ${k} ${mmdd(date)}`));
    if (plan.blocks.length) await port.applyPlan(plan);
  }
  return skipped;
}

const mmdd = (date: string) => date.slice(5).replace('-', '/');

/**
 * 수업 날짜 하나 · 장 하나의 수업 블록 → 반영 계획 (순수 함수).
 * 블록은 붙는 항목과 같은 단원, 그 단원 맨 뒤에 놓는다 — 화면은 항목 아래에 기본 설명 → 수업(날짜 순)으로 모은다.
 * 개념 박스에 없는 키(장을 다시 만들어 키가 바뀐 경우)는 붙이지 않는다.
 */
export function buildLecturePlan(input: {
  subjectId: Id; chapter: string; date: string; now: string;
  /** 항목 키 → 지금 반영된 개념 블록 id */
  keys: Record<string, Id>;
  /** 과목의 지금 블록 (단원·순서를 찾는다) */
  blocks: ContentBlock[];
  notes: LectureNote[];
  lectureIds: Id[];
  newId?: () => Id;
}): ApplyPlan & { skippedKeys: string[] } {
  const newId = input.newId ?? (() => crypto.randomUUID());
  const jobId = newId();
  const requestId = `${lecturePrefix(input.chapter, input.date)}${input.now}`;
  const byId = new Map(input.blocks.map((b) => [b.id, b]));
  const last = new Map<Id, string>();
  for (const b of input.blocks) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  const blocks: ContentBlock[] = [];
  const revisions: BlockRevision[] = [];
  const skippedKeys: string[] = [];
  for (const n of input.notes) {
    const anchor = byId.get(input.keys[n.key] ?? '');
    if (!anchor) { if (!skippedKeys.includes(n.key)) skippedKeys.push(n.key); continue; }
    const id = newId();
    const revId = newId();
    const position = positionBetween(last.get(anchor.nodeId) ?? null, null);
    last.set(anchor.nodeId, position);
    revisions.push({ id: revId, blockId: id, markdown: n.markdown, mediaKeys: [], source: 'lecture', applyJobId: jobId, createdAt: input.now });
    blocks.push({ id, nodeId: anchor.nodeId, kind: 'supplement', position, currentRevisionId: revId, anchorBlockId: anchor.id, note: { style: 'lecture', lectureDate: input.date, voice: n.voice, ...(n.star ? { star: true as const } : {}) } });
  }
  const job: AIApplyJob = {
    id: jobId, subjectId: input.subjectId, requestId, action: 'APPLY_TEXT',
    payload: { protocol: PROTOCOL, requestId, action: 'APPLY_TEXT', mode: 'lecture', text: `${input.chapter} ${input.date} 수업 블록 🪄 반영` },
    createdIds: { nodes: [], blocks: blocks.map((b) => b.id), revisions: revisions.map((r) => r.id), quizzes: [], assets: [] },
    appliedAt: input.now,
  };
  return { job, nodes: [], summaryUpdates: [], blocks, revisions, blockPointers: [], quizzes: [], appliedLectureIds: input.lectureIds, skippedKeys };
}
