import type { SourceRef, SubjectSnapshot, TreeNodeRow } from '../../../types/schema';
import { resultFiles } from './generation';
import { assignShorts } from './process';
import type { Workbench } from './workbench';

const voices = { ttak: '딱쌤', dajeong: '다정쌤', yaya: '야야쌤' } as const;
const ordered = <T extends { position: string }>(xs: T[]) => [...xs].sort((a, b) => a.position < b.position ? -1 : a.position > b.position ? 1 : 0);

/** CLI·옛 마술봉으로 만든 내용도 현재 DB에서 복구한다. 학습 기록은 읽거나 보내지 않는다. */
export function recoverPublished(wb: Workbench, snap: SubjectSnapshot): Workbench {
  const p = assignShorts(wb.processed, snap.materials);
  const chapters = { ...p.chapters };
  const results = { ...wb.results };
  const applied = { ...wb.applied };
  const refs = (ss: SourceRef[] = []) => ss.length ? ` {${ss.map((s) => `${p.materials[s.materialId]?.short ?? s.materialId} ${s.from}${s.through ? `-${s.through}` : ''}`).join(', ')}}` : '';
  for (const root of ordered(snap.nodes.filter((n) => n.kind === 'chapter' && !n.parentId))) {
    const chapter = /^(\d+장)/.exec(root.label)?.[1] ?? root.label.replace(/[/\\]/g, '_');
    const known = resultFiles(results[chapter]);
    if (known['개념.md']?.trim() && applied[chapter]?.keys) continue;
    const keys: Record<string, string> = {};
    const nodeIds = new Set<string>();
    const lines: string[] = [];
    const ranges = { ...chapters[chapter]?.ranges };
    const include = (ss: SourceRef[] = []) => { for (const s of ss) {
      const short = p.materials[s.materialId]?.short;
      if (!short) continue;
      const prev = ranges[short];
      ranges[short] = { from: Math.min(prev?.from ?? s.from, s.from), through: Math.max(prev?.through ?? s.from, s.through ?? s.from) };
    } };
    const walk = (node: TreeNodeRow, level: number) => {
      nodeIds.add(node.id); include(node.sources);
      lines.push(`${'#'.repeat(Math.min(level, 6))} ${node.label}${refs(node.sources)}`, '');
      for (const b of ordered(snap.blocks.filter((b) => b.nodeId === node.id && b.kind === 'concept'))) {
        const key = `k${b.id.replace(/-/g, '')}`;
        keys[key] = b.id;
        const rev = snap.revisions[b.id]; include(rev?.sources);
        if (b.note?.group) lines.push(`> ${b.note.group}`);
        lines.push(`▸ ${key}${refs(rev?.sources)}`, rev?.markdown ?? '', '');
      }
      for (const child of ordered(snap.nodes.filter((n) => n.parentId === node.id))) walk(child, level + 1);
    };
    walk(root, 1);
    const byId = new Map(Object.entries(keys).map(([k, id]) => [id, k]));
    const files: Record<string, string> = { ...results[chapter], '개념.md': lines.join('\n') };
    for (const [voice, name] of Object.entries(voices)) {
      const pets: string[] = [];
      for (const b of ordered(snap.blocks.filter((b) => nodeIds.has(b.nodeId) && b.note?.voice === voice && b.note.style === 'explain'))) {
        const anchor = b.anchorBlockId ?? ordered(snap.blocks.filter((x) => x.nodeId === b.nodeId && x.kind === 'concept'))[0]?.id;
        const key = anchor ? byId.get(anchor) : undefined;
        if (!key) continue;
        pets.push(`▸ ${key} ${b.kind === 'bridge' ? '브릿지' : '설명'}\n${snap.revisions[b.id]?.markdown ?? ''}`);
      }
      if (pets.length) files[`설명_${name}.md`] = pets.join('\n\n');
    }
    const quizLines: string[] = [];
    for (const q of snap.quizzes.filter((q) => !q.retired && !q.authorId && q.format !== 'short' && q.blockIds?.length && q.blockIds.every((id) => byId.has(id)))) {
      quizLines.push(`Q ${q.format} | ${q.blockIds!.map((id) => byId.get(id)).join(' ')}`, q.question, ...q.choices.map((c, i) => `- [${i === q.answerIndex ? 'x' : ' '}] ${c.text} | ${c.explanation}${c.reviewBlockId && byId.has(c.reviewBlockId) ? ` | ${byId.get(c.reviewBlockId)}` : ''}`), ...(q.explanation ? [`해설: ${q.explanation}`] : []), '');
    }
    if (quizLines.length) files['문제.md'] = quizLines.join('\n');
    results[chapter] = files;
    applied[chapter] = { jobId: snap.revisions[Object.values(keys)[0] ?? '']?.applyJobId ?? root.id, at: snap.subject.createdAt, keys };
    chapters[chapter] = { ...chapters[chapter], key: chapter, title: root.label.replace(/^\d+장\s*/, ''), ranges, make: true, lectures: snap.lectures.filter((l) => l.transcriptText.trim()).map((l) => l.date) };
  }
  return { ...wb, results, applied, processed: { ...p, chapters } };
}

/** 이미 글자로 보관한 원본은 AI에 다시 전사시키지 않는다. 새 장 노트는 파일의 장 번호로 잇는다. */
export function connectSourceTexts(wb: Workbench, snap: SubjectSnapshot, pages: Record<string, { page: number; text: string }[]>): Workbench {
  const recovered = recoverPublished(wb, snap);
  const p = recovered.processed;
  const chapters = { ...p.chapters };
  const pageText = { ...p.pageText };
  const readIds = new Set(p.readIds);
  const readPages = { ...p.readPages };
  for (const m of snap.materials) {
    const rows = pages[m.id] ?? [];
    pageText[m.id] = { ...Object.fromEntries(rows.map((r) => [String(r.page), r.text])), ...pageText[m.id] };
    if (/\.(md|txt)$/i.test(m.name) && rows.some((r) => r.text.trim())) readIds.add(m.id);
    if (/\.pdf$/i.test(m.name)) readPages[m.id] = [...new Set([...(readPages[m.id] ?? []), ...rows.filter((r) => r.text.trim().length >= 40).map((r) => r.page)])];
    const key = /^(\d+)\s*장/.exec(m.name)?.[1];
    if (m.kind !== 'slides' || !key || chapters[`${key}장`] || !rows.length) continue;
    const short = p.materials[m.id]!.short;
    chapters[`${key}장`] = { key: `${key}장`, title: rows.flatMap((r) => r.text.split('\n')).find((l) => /^#\s/.test(l))?.replace(/^#\s*/, '') ?? m.name.replace(/\.[^.]+$/, ''), noteId: m.id, ranges: { [short]: { from: 1, through: m.pageCount } }, make: true, lectures: [] };
  }
  return { ...recovered, processed: { ...p, chapters, pageText, readIds: [...readIds], readPages } };
}
