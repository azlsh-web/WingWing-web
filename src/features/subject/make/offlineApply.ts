import { checkUpload, readResult } from '../../../core';
import type { DataPort } from '../../../data/port';
import type { Id } from '../../../types/schema';
import { applyChapter, usedFigures } from './apply';
import type { OfflineResult } from './OfflineMake';
import { chapterNumber, OFFLINE_PETS } from './offlineGeneration';
import { assignShorts } from './process';
import type { Workbench } from './workbench';

export async function applyOfflineDraft(port: DataPort, subjectId: Id, wb: Workbench, result: OfflineResult, onStep: (s: string) => void): Promise<Workbench> {
  const { draft, sources } = result;
  const snap = await port.getSnapshot(subjectId);
  const n = chapterNumber(draft.chapter);
  if (snap.nodes.some((node) => node.kind === 'chapter' && chapterNumber(node.label) === n)) {
    throw new Error('같은 장이 이미 있어요. ZIP으로 받아 검토해 주세요.');
  }
  if (draft.report.errors.length) throw new Error('검사 오류를 확인해 주세요.');

  const noteName = `${draft.chapter} 로컬 강의노트.md`;
  let note = snap.materials.find((m) => m.kind === 'slides' && m.name === noteName);
  if (note && (await port.getMaterialPages(note.id))[0]?.text !== sources.notes) {
    note = undefined;
  }
  if (!note) {
    const file = new File([sources.notes], noteName, { type: 'text/markdown' });
    checkUpload(file, 'material');
    onStep('강의노트 저장 중');
    note = await port.createMaterial({ subjectId, name: noteName, kind: 'slides', pageCount: 1, pages: [{ page: 1, text: sources.notes }], file });
  }
  const materials = [...snap.materials.filter((m) => m.id !== note.id), note];
  const processed = assignShorts(wb.processed, materials);
  const short = processed.materials[note.id]!.short;
  const ranges = { [short]: { from: 1, through: 1 } };
  const skeleton = draft.files['뼈대.md']!.replace(/^(#.+|▸\s+\S+) \{노트 1\}$/gm, `$1 {${short} 1}`);
  const pets = { ttak: draft.files[OFFLINE_PETS.ttak], dajeong: draft.files[OFFLINE_PETS.dajeong], yaya: draft.files[OFFLINE_PETS.yaya] };
  const files: Record<string, string> = { ...draft.files, '뼈대.md': skeleton };
  const { parsed, report } = readResult({ skeleton, pets, quizzes: files['문제.md'] }, { materials: ranges, figures: draft.figures.map((f) => f.key), lectureDates: [] });
  if (report.errors.length) throw new Error('반영할 강의노트의 검사 오류를 확인해 주세요.');

  const used = usedFigures(files);
  const figures = [...processed.figures];
  for (const figure of sources.figures) {
    if (!used.has(figure.key)) continue;
    const type = checkUpload(figure.file, 'image');
    onStep(`그림 ${figure.number} 저장 중`);
    const caption = used.get(figure.key) ?? `그림 ${figure.number}`;
    const asset = snap.assets.find((item) => item.key === figure.key)
      ?? await port.uploadAsset({ subjectId, key: figure.key, blob: new Blob([figure.file], { type }), caption });
    if (!figures.some((item) => item.key === figure.key)) figures.push({ key: figure.key, chapter: draft.chapter, material: short, pdfPage: 1, assetId: asset.id, caption });
  }

  const chapter = draft.chapter;
  const next = { ...wb, processed: {
    ...processed,
    figures,
    readIds: [...new Set([...processed.readIds, note.id])],
    chapters: { ...processed.chapters, [chapter]: { key: chapter, title: draft.title.replace(/^\d+장\s*/, ''), ranges, noteId: note.id, make: true, lectures: [] } },
  } };
  return applyChapter(port, next, { chapter, got: Object.keys(files), missing: [], files, lectures: [], report, parsed }, materials, onStep, '로컬 생성');
}
