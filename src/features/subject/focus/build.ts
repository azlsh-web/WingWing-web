/** 지금 과목의 개념 글 → 집중모드 노드. 전용 데이터가 있는 단원은 그것을 먼저 쓴다 */
import { ancestorsOf, learningFlags, quizBlockIds, type Item } from '../../../core';
import type { TreeNodeRow, Id, Quiz, QuizAttempt, SolveResult } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { chapterNode, type ChapterNode, type FocusChapterSet } from './chapter';
import { splitOutside } from './text';
import type { FocusBody, FocusDiagram, FocusItem, FocusNode, FocusRow, FocusUnitData } from './types';

const FIG = /!\[([^\]]*)\]\(fig:([^)\s]+)\)/g;
/** 번호 목록을 단계로 볼 만한 말 */
const ORDERED = /과정|단계|순서|절차|흐름|주기|경로|차례|먼저/;
const norm = (s: string) => s.replace(/[*=`]/g, '').replace(/\s+/g, ' ').trim();

function cells(line: string): string[] {
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return splitOutside(body, '|').map((c) => c.trim());
}
const isRow = (line: string | undefined) => !!line && line.trim().startsWith('|');
const isRule = (line: string | undefined) => !!line && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && line.includes('|');

type Table = { head: string[]; rows: string[][]; caption?: string; raw: string };

/** 표 → 2×2면 매트릭스(왼쪽 위 칸이 비었을 때), 아니면 대조표 */
function tableBody(t: Table): FocusBody {
  const targets = t.head.slice(1);
  const rows: FocusRow[] = t.rows.map((r) => ({ label: r[0] ?? '', values: targets.map((_, i) => r[i + 1] ?? '') }));
  if (!t.head[0] && targets.length === 2 && rows.length === 2) {
    return { layout: 'matrix', cols: targets, rows };
  }
  return { layout: 'compare', corner: t.head[0] || undefined, targets, rows };
}

/** 글머리 한 줄에서 "A → B → C" 문장을 빼낸다. 남는 문장은 rest */
function takeFlows(text: string): { flows: string[][]; rest: string } {
  const flows: string[][] = [];
  const rest: string[] = [];
  const parts = splitOutside(text, '. ');
  parts.forEach((part, i) => {
    const sentence = i < parts.length - 1 ? `${part}.` : part;
    const steps = splitOutside(sentence, '→').map((s) => s.trim()).filter(Boolean);
    if (steps.length >= 3) flows.push(steps);
    else rest.push(sentence);
  });
  return { flows, rest: rest.join(' ').trim() };
}

export type ParsedConcept = { title: string; summary?: string; body: FocusBody; diagrams: FocusDiagram[]; caption?: string; extra?: string; flags: string[] };

export function parseConcept(markdown: string, fallbackTitle: string): ParsedConcept {
  const { flags, text } = learningFlags(markdown);
  const diagrams: FocusDiagram[] = [];
  const lines = text.replace(FIG, (_, alt: string, key: string) => { diagrams.push({ kind: 'fig', key, alt }); return ''; }).split('\n');
  let title = fallbackTitle;
  let summary: string | undefined;
  const items: FocusItem[] = [];
  const steps: { text: string; raw: string }[] = [];
  const tables: Table[] = [];
  const extra: string[] = [];
  let started = false;
  let last: 'item' | 'step' | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) { if (extra.length) extra.push(''); last = null; continue; }
    const fence = /^(```|~~~|\$\$)/.exec(trimmed)?.[1];
    if (fence) {
      started = true;
      const block = [line];
      // $$ x $$ 처럼 한 줄에서 끝나면 그대로
      if (!(trimmed.length > fence.length && trimmed.endsWith(fence))) {
        while (++i < lines.length) { block.push(lines[i]!); if (lines[i]!.trim().startsWith(fence) || (fence === '$$' && lines[i]!.trim().endsWith('$$'))) break; }
      }
      extra.push('', ...block, '');
      last = null;
      continue;
    }
    if (!started) {
      started = true;
      const m = /^(?:▸\s*)?\*\*(.+?)\*\*\s*(?:[—–:-]\s*)?(.*)$/.exec(trimmed);
      if (m) { title = norm(m[1]!).replace(/:$/, ''); summary = m[2]!.trim() || undefined; continue; }
      if (trimmed.startsWith('▸')) { summary = trimmed.slice(1).trim(); continue; }
    }
    if (isRow(line) && isRule(lines[i + 1])) {
      const raw = [line, lines[i + 1]!];
      const rows: string[][] = [];
      const head = cells(line);
      i++;
      while (isRow(lines[i + 1])) { raw.push(lines[i + 1]!); rows.push(cells(lines[++i]!)); }
      // 표 바로 위 굵은 한 줄은 표 이름
      while (extra.length && !extra.at(-1)) extra.pop();
      const named = /^\*\*(.+)\*\*$/.exec(extra.at(-1)?.trim() ?? '');
      if (named) extra.pop();
      tables.push({ head, rows, caption: named?.[1], raw: raw.join('\n') });
      last = null;
      continue;
    }
    const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(line);
    const numbered = /^(\s*)\d+[.)]\s+(.*)$/.exec(line);
    const indent = line.length - line.trimStart().length;
    if (bullet || numbered) {
      // 글에 이미 붙은 ①은 칩 번호와 겹친다
      const body = (bullet ?? numbered)![2]!.replace(/^[①-⑳]\s*/, '').trim();
      if (indent >= 2 && last) {
        if (last === 'item') (items.at(-1)!.sub ??= []).push(body);
        else { const s = steps.at(-1)!; s.text += ` · ${body}`; s.raw += `\n${line}`; }
      } else if (bullet) { items.push({ text: body }); last = 'item'; }
      else { steps.push({ text: body, raw: line }); last = 'step'; }
      continue;
    }
    if (indent >= 2 && last === 'item') {
      const it = items.at(-1)!;
      if (it.sub?.length) it.sub[it.sub.length - 1] += ` ${trimmed}`; else it.text += ` ${trimmed}`;
      continue;
    }
    if (indent >= 2 && last === 'step') { const s = steps.at(-1)!; s.text += ` ${trimmed}`; s.raw += ` ${trimmed}`; continue; }
    last = null;
    extra.push(line);
  }

  // 표 → 번호 목록 · 화살표 → 두 대상 대조 → 위계 순서로 모양을 고른다. 안 쓴 것은 extra에 남겨 글이 빠지지 않게 한다
  let body: FocusBody;
  let caption: string | undefined;
  const table = tables[0];
  if (table && table.head.length > 1) {
    body = { ...tableBody(table), items } as FocusBody;
    caption = table.caption;
    if (steps.length) extra.push('', ...steps.map((s) => s.raw));
    for (const t of tables.slice(1)) extra.push('', ...(t.caption ? [`**${t.caption}**`, ''] : []), t.raw);
  } else {
    for (const t of tables) extra.push('', ...(t.caption ? [`**${t.caption}**`, ''] : []), t.raw);
    const ordered = steps.length >= 2 && ORDERED.test(`${title} ${summary ?? ''}`);
    const flows: string[][] = ordered ? [steps.map((s) => s.text)] : [];
    // 순서가 아닌 번호 목록("네 가지 특징")은 화살표로 잇지 않고 ①②③으로
    const kept: FocusItem[] = ordered ? [] : steps.map((s) => ({ text: s.text }));
    for (const it of items) {
      const taken = takeFlows(it.text);
      flows.push(...taken.flows);
      // 흐름으로 다 옮긴 줄에 하위 글이 있으면 하위 글을 위로 올린다
      if (taken.rest) kept.push({ ...it, text: taken.rest });
      else for (const sub of it.sub ?? []) kept.push({ text: sub });
    }
    const pair = !flows.length && kept.length === 2 && !kept.some((k) => k.sub) && /(와|과|vs\.?|대)\s/.test(`${title} `)
      ? kept.map((k) => splitOutside(k.text.replace(/^\*\*(.+?)\*\*/, '$1'), ':')) : [];
    if (pair.length && pair.every((p) => p.length === 2 && norm(p[0]!).length <= 24)) {
      body = { layout: 'compare', targets: pair.map((p) => p[0]!.trim()), rows: [{ label: '', values: pair.map((p) => p[1]!.trim()) }] };
    } else body = flows.length ? { layout: 'flow-svg', flows, items: kept } : { layout: 'hier-svg', items: kept };
  }
  const rest = extra.join('\n').trim();
  return { title, summary, body, diagrams, caption, extra: rest || undefined, flags: flags.map((f) => f.label) };
}

/** 🐾 설명 · 수업 강조를 비유 · 함정 자리로 */
function autoNode(item: Item, unit: Unit, first: boolean): FocusNode {
  const p = parseConcept(item.rev.markdown, unit.node.label);
  const keys = new Set(p.diagrams.map((d) => (d.kind === 'fig' ? d.key : '')));
  const media: FocusDiagram[] = item.rev.mediaKeys.filter((k) => !keys.has(k)).map((key) => ({ kind: 'fig', key, alt: p.title }));
  const note = (style: string) => item.supplements.filter((s) => s.block.note?.style === style || (style === 'explain' && !s.block.note?.style));
  const traps = [
    ...note('emphasis'),
    ...item.supplements.filter((s) => s.block.note?.style === 'lecture' && (s.block.note as { star?: true }).star),
  ].map((s) => s.rev.markdown);
  return {
    ...p.body,
    id: item.block.id,
    blockIds: [item.block.id],
    readings: [item],
    title: p.title,
    summary: p.summary,
    topic: item.block.note?.group,
    diagrams: [...media, ...p.diagrams],
    caption: p.caption,
    extra: p.extra,
    out: p.flags.includes('시험 제외') ? '시험 제외' : undefined,
    traps,
    bridge: first ? unit.bridge?.markdown : undefined,
    analogy: note('explain').map((s) => s.rev.markdown).join('\n\n') || undefined,
  };
}

const unitMatches = (data: FocusUnitData, label: string) => {
  const want = norm(data.unit), have = norm(label);
  return have === want || have.startsWith(`${want} `);
};

export type ChapterOf = { id: Id; set: FocusChapterSet };
/** 단원이 들어 있는 장("7장 …")과 그 장의 전용 데이터 */
export function chapterOf(unit: Unit, nodes: TreeNodeRow[], subject: string, sets: FocusChapterSet[]): ChapterOf | undefined {
  for (const n of [unit.node, ...ancestorsOf(nodes, unit.node.id)]) {
    const no = /^(\d+)장(\s|$)/.exec(n.label.trim())?.[1];
    const set = no && sets.find((s) => norm(s.subject) === norm(subject) && s.chapter.chapter === Number(no));
    if (set) return { id: n.id, set };
  }
  return undefined;
}

/** 장 데이터를 개념 제목으로 맞춘다. 단원 이름은 사이트와 달라서 보지 않는다. 못 맞춘 개념은 자동 변환으로 뒤에 */
export function buildChapterUnit(unit: Unit, { set }: ChapterOf): FocusNode[] {
  const auto = unit.blocks.items.map((item, i) => autoNode(item, unit, i === 0));
  const byTitle = new Map<string, FocusNode>();
  for (const a of auto) if (!byTitle.has(norm(a.title))) byTitle.set(norm(a.title), a);
  const used = new Set<string>();
  const matchedOf = (n: ChapterNode) => n.conceptKeys.flatMap((key) => {
    const hit = byTitle.get(norm(set.titles[key] ?? ''));
    return hit && !used.has(hit.id) ? [hit] : [];
  });
  const made = set.chapter.sections.flatMap((s) => s.units).flatMap((u) => u.nodes.flatMap((n) => {
    const matched = matchedOf(n);
    if (!matched.length) return [];
    matched.forEach((a) => used.add(a.id));
    // 한 장 데이터를 같은 과목의 두 단원이 나눠 쓰면 id가 겹친다
    return [{ ...chapterNode(n, matched, !!u.omittedInClass), id: `${unit.node.id}:${n.id}` }];
  }));
  if (!made.length) return auto;
  return [...made, ...auto.filter((a) => !used.has(a.id)).map((a) => ({ ...a, bridge: undefined }))];
}

/** 단원 하나의 노드들. 전용 데이터가 대신하지 않은 개념은 자동 변환으로 뒤에 남긴다 */
export function buildUnit(unit: Unit, subject: string, all: FocusUnitData[]): FocusNode[] {
  const auto = unit.blocks.items.map((item, i) => autoNode(item, unit, i === 0));
  const data = all.filter((d) => norm(d.subject) === norm(subject) && unitMatches(d, unit.node.label)).flatMap((d) => d.nodes);
  if (!data.length) return auto;
  const used = new Set<string>();
  const made = data.map((d, i): FocusNode => {
    const names = new Set((d.concepts ?? [d.title]).map(norm));
    const matched = auto.filter((a) => names.has(norm(a.title)) && !used.has(a.id));
    matched.forEach((a) => used.add(a.id));
    const { concepts: _concepts, ...node } = d;
    void _concepts;
    const inherit = <K extends 'bridge' | 'analogy'>(key: K) => node[key] ?? matched.find((a) => a[key])?.[key];
    return {
      ...node,
      id: `${unit.node.id}:${i}`,
      blockIds: matched.flatMap((a) => a.blockIds),
      readings: matched.flatMap((a) => a.readings ?? []),
      out: matched.find((a) => a.out)?.out,
      bridge: inherit('bridge') ?? (i === 0 ? unit.bridge?.markdown : undefined),
      analogy: inherit('analogy'),
      traps: node.traps ?? matched.flatMap((a) => a.traps ?? []),
    };
  });
  const firstMade = made[0]!;
  const left = auto.filter((a) => !used.has(a.id)).map((a) => (a.bridge && firstMade.bridge === a.bridge ? { ...a, bridge: undefined } : a));
  return [...made, ...left];
}

/** 문제를 노드에 나눈다. 전용 데이터가 묶은 문제는 여러 노드에 나올 수 있고, 아무 데도 안 묶인 문제(옛 문제 · 단원 전체)는 단원 id 아래 */
export function assignQuizzes(units: { unit: Unit; nodes: FocusNode[] }[], quizzes: Quiz[]): Map<string, Quiz[]> {
  const byUnit = new Map<Id, Quiz[]>();
  const byRef = new Map<string, Quiz[]>();
  const push = (map: Map<string, Quiz[]>, key: string, q: Quiz) => { const list = map.get(key); if (list) list.push(q); else map.set(key, [q]); };
  for (const q of quizzes) if (!q.retired) { push(byUnit, q.nodeId, q); push(byRef, q.id, q); push(byRef, `hash:${q.contentHash}`, q); }
  const out = new Map<string, Quiz[]>();
  const placed = new Set<Id>();
  const all = units.flatMap((u) => u.nodes);
  for (const n of all) for (const ref of n.quizRefs ?? []) for (const q of byRef.get(ref) ?? []) {
    if (!out.get(n.id)?.includes(q)) push(out, n.id, q);
    placed.add(q.id);
  }
  for (const { unit, nodes } of units) {
    const blocks = unit.blocks.items.map((i) => i.block);
    const owner = new Map(nodes.flatMap((n) => n.blockIds.map((id) => [id, n.id] as const)));
    for (const q of byUnit.get(unit.node.id) ?? []) {
      const key = quizBlockIds(q, blocks).map((id) => owner.get(id)).find(Boolean) ?? (placed.has(q.id) ? undefined : unit.node.id);
      if (key && !out.get(key)?.includes(q)) push(out, key, q);
    }
  }
  return out;
}

/** 다음 →으로 밟는 스텝 수: 묶음마다 하나 + 함정. 자동 변환 노드는 통째로 한 스텝 */
export const stepCount = (n: FocusNode) => (n.stepTalks ? (n.items?.length ?? 0) + (n.traps?.length ? 1 : 0) || 1 : 1);

export type Tally = Record<SolveResult, number>;
export function tally(quizzes: Quiz[], results: Map<Id, SolveResult>): Tally {
  const out: Tally = { o: 0, peek: 0, x: 0 };
  for (const q of quizzes) { const r = results.get(q.id); if (r) out[r] += 1; }
  return out;
}

/** 함정 글을 한 값으로 이을 때 쓰는 표시 (글에는 나오지 않는 글자) */
export const TRAP_SEP = '\u0000';
/** 내가 마지막으로 틀리게 고른 선지의 해설 — 내가 걸린 함정 */
export function trapOf(quiz: Quiz, attempts: QuizAttempt[]): string | undefined {
  const row = attempts.filter((a) => a.quizId === quiz.id && a.contentHash === quiz.contentHash && !a.isCorrect).at(-1);
  if (!row || row.selectedChoice === null) return undefined;
  const right = quiz.answerIndex === null ? undefined : quiz.choices[quiz.answerIndex]?.explanation;
  return quiz.choices[row.selectedChoice]?.explanation || right || quiz.explanation || undefined;
}
