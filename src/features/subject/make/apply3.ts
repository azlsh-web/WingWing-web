/**
 * 🪄 v3 반영 (docs/MAGIC_V3.md, L5 1단계) — 검사를 통과한 결과만 넣는다.
 *   가공 결과: 쪽 글·찍힌 쪽은 작업대에. 그림은 AI가 자른 파일이 있으면 그것, 없으면 사이트가 쪽을 그려 자리로 자른다(2026-12-08).
 *   만들기 결과: 장은 지금 반영 경로(applyChapter) 그대로 — 쪽 PDF에서 AI가 고른 그림(그림.json)은 그때 사이트가 자른다.
 *   새 전사본은 따로 블록을 만들지 않고 그 장 세 쌤 설명에 녹아 온다(2026-12-09) — 설명을 다시 받은 장은 예전 수업 블록을 거둔다.
 * 장을 다시 반영해도 같은 항목은 같은 블록이라 수업 블록도 그대로 붙어 있다(2026-12-08 buildMergePlan).
 * 수업 블록 글은 작업대(lectureNotes)에 보관하고, 장을 반영할 때마다 그 장의 수업 블록을 보관한 글에 맞춘다(syncLectures — 같은 블록은 id 유지).
 */
import type { DataPort } from '../../../data/port';
import type { Id, LectureSession, Material, SubjectSnapshot } from '../../../types/schema';
import { applyChapter, type ChapterCheck } from './apply';
import type { MakeCheck } from './makeresult';
import { mergeRead, type ReadCheck } from './readresult';
import { canvasBlob, cropBox, renderPage } from './pdfpages';
import type { Workbench } from './workbench';
import { lectureCovers } from './todo';
import { selectedChapters } from './generation';
import { buildLectureMerge, lectureIdsOf } from '../../../core';
import { lecturePrefix } from './lectureblocks';

export { lecturePrefix };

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
    // AI가 자른 그림이 있으면 그것, 없으면 사이트가 쪽을 그려 자리 숫자로 자른다 (2026-12-08 사용자 Q2 b)
    let blob = g.file ? byName(g.file) : undefined;
    if (!blob) {
      const m = materials.find((x) => x.id === g.materialId);
      if (!m) throw new Error(`그림 ${g.name}: 자료를 찾지 못했어요`);
      onStep(`그림 ${key} 자르는 중…`);
      blob = await canvasBlob(cropBox(await renderPage(port, m, g.pdfPage), g.box));
    }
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

/** skipped = 틀려서 건너뛴 장, 예전 수업 블록 중 붙일 항목이 없어 못 붙인 것 · lectures = 반영한 장에서 읽은 것으로 친 전사본 */
export type MakeApplied = { chapters: string[]; lectures: string[]; skipped: string[] };

/**
 * 만들기 결과 반영: 오류 없는 장만 반영한다. 틀린 장은 건너뛰고(skipped) 다음 할 일로 남는다.
 * 새 전사본은 반영한 장만큼 읽은 것으로 친다 — 틀린 장은 다음 zip에서 그 전사본과 함께 다시 간다.
 */
export async function applyMake(port: DataPort, subjectId: Id, wb: Workbench, check: MakeCheck, materials: Material[], sessions: LectureSession[], onStep: Step = () => {}): Promise<{ wb: Workbench; done: MakeApplied }> {
  if (check.rejected) throw new Error(check.rejected);
  const done: MakeApplied = { chapters: [], lectures: [], skipped: [] };
  let next = wb;
  for (const r of check.chapters) {
    if (r.missing.length || !r.parsed || !r.report || r.report.errors.length) { done.skipped.push(r.chapter); continue; }
    onStep(`${r.chapter} 반영하는 중…`);
    // 설명을 다시 받은 장: 교수님 말은 설명에 녹아 있다 — 따로 붙던 수업 블록은 보관 글에서 빼서 반영 때 거둔다(syncLectures)
    if (!r.parts || r.parts.includes('설명')) next = { ...next, lectureNotes: dropChapterNotes(next.lectureNotes, r.chapter) };
    // 이미 있는 장도 같은 길 — applyChapter가 그 장 위에 겹친다(같은 키 = 같은 블록). 처음 만든 장만 장 이름을 개념 박스 이름으로
    const again = !!next.applied[r.chapter];
    // 쪽 PDF에서 AI가 고른 그림: 가공 데이터에 더해 두면 장 반영(ensureFigures)이 쓰인 것만 그 쪽·자리로 잘라 올린다
    if (r.figures?.length) {
      const keys = new Set(r.figures.map((f) => f.key));
      next = { ...next, processed: { ...next.processed, figures: [...next.processed.figures.filter((f) => !keys.has(f.key)), ...r.figures] } };
    }
    const c: ChapterCheck = { chapter: r.chapter, got: Object.keys(r.files), files: r.files, lectures: again ? next.processed.chapters[r.chapter]?.lectures ?? [] : [], report: r.report, parsed: r.parsed, missing: [], ...(r.parts ? { parts: r.parts } : {}) };
    const r2 = await reflectChapter(port, next, c, materials, sessions, onStep, subjectId);
    // 장 이름은 처음엔 파일 첫 쪽 제목 — 만든 개념 박스의 장 이름으로 바꾼다 ("1장 Linux 명령어와 Vim" → "Linux 명령어와 Vim")
    const label = r.parsed.chapters[0]?.label.replace(/^\d+장\s*/, '').trim();
    const ch = r2.wb.processed.chapters[r.chapter];
    next = label && ch && !again ? { ...r2.wb, processed: { ...r2.wb.processed, chapters: { ...r2.wb.processed.chapters, [r.chapter]: { ...ch, title: label } } } } : r2.wb;
    done.skipped.push(...r2.skipped);
    done.chapters.push(r.chapter);
    if (next.learning) { const pending = { ...next.learning.pending }; delete pending[r.chapter]; next = { ...next, learning: { ...next.learning, pending } }; }
  }
  // 새 전사본: 반영한 장에서 읽은 것으로 — 그 수업이 다룬 장을 모두 반영하면 끝
  const seen = new Set(next.processed.lecturesSeen ?? []);
  const lectureScopes = { ...next.processed.lectureScopes };
  const all = selectedChapters(next);
  for (const d of check.lectures) {
    const got = done.chapters.filter((c) => lectureCovers(next.processed, c, d));
    if (!got.length) continue;
    lectureScopes[d] = [...new Set([...(lectureScopes[d] ?? []), ...got])];
    if (all.filter((c) => lectureCovers(next.processed, c, d)).every((c) => lectureScopes[d]!.includes(c))) seen.add(d);
    done.lectures.push(d);
  }
  next = { ...next, processed: { ...next.processed, lecturesSeen: [...seen].sort(), lectureScopes } };
  return { wb: next, done };
}

/** 장 하나 반영 = 장 반영·겹치기(applyChapter) → 그 장의 수업 블록을 보관한 글에 맞추기 */
export async function reflectChapter(port: DataPort, wb: Workbench, check: ChapterCheck, materials: Material[], sessions: LectureSession[], onStep: Step = () => {}, subjectId = materials[0]?.subjectId ?? ''): Promise<{ wb: Workbench; skipped: string[] }> {
  const next = await applyChapter(port, wb, check, materials, onStep, '', subjectId);
  return { wb: next, skipped: await syncLectures(port, subjectId, next, check.chapter, sessions, onStep) };
}

/**
 * 장 하나의 수업 블록을 보관한 글에 맞춘다 — 같은 항목·날짜·쌤은 같은 블록(글만 새 리비전), 새 것은 붙이고, 보관한 글에 없는 것은 뺀다
 * (예전엔 앞 반영을 되돌리고 새로 붙여 수업 블록 위 펜이 지워졌다). 장이 아직 반영 안 됐으면 그대로 둔다.
 * 돌려주는 것 = 붙이지 못한 블록 ("1장 a08 10/30")
 */
export async function syncLectures(port: DataPort, subjectId: Id, wb: Workbench, chapter: string, sessions: LectureSession[], onStep: Step = () => {}): Promise<string[]> {
  const keys = wb.applied[chapter]?.keys;
  if (!keys) return [];
  const dates = Object.keys(wb.lectureNotes ?? {}).filter((d) => wb.lectureNotes![d]!.some((b) => b.chapter === chapter)).sort();
  onStep(`${chapter} 수업 블록 맞추는 중…`);
  const snap = await port.getSnapshot(subjectId);
  const lines = dates.flatMap((date) => wb.lectureNotes![date]!.filter((b) => b.chapter === chapter).map((b) => ({ ...b, date })));
  const { skippedKeys, ...plan } = buildLectureMerge({
    subjectId, chapter, now: new Date().toISOString(), keys, blocks: snap.blocks, revisions: snap.revisions, lines,
    lectureIds: lectureIdsOf(sessions, dates), requestPrefix: lecturePrefix(chapter),
  });
  if (plan.blocks.length || plan.revisions.length || plan.blockUpdates?.length || plan.removeBlockIds?.length) await port.applyPlan(plan);
  // 키가 없는 블록: 날짜마다 "장 키 날짜"
  return dates.flatMap((date) => [...new Set(wb.lectureNotes![date]!.filter((b) => b.chapter === chapter && skippedKeys.includes(b.key)).map((b) => b.key))].map((k) => `${chapter} ${k} ${mmdd(date)}`));
}

const mmdd = (date: string) => date.slice(5).replace('-', '/');

/** 보관한 수업 블록에서 장 하나를 뺀다 (빈 날짜는 지운다) */
function dropChapterNotes(notes: Workbench['lectureNotes'], chapter: string): Workbench['lectureNotes'] {
  if (!notes) return notes;
  return Object.fromEntries(Object.entries(notes).map(([d, list]) => [d, list.filter((b) => b.chapter !== chapter)] as const).filter(([, list]) => list.length));
}
