/**
 * 🎮 게임 글 (지시서/게임.md, Gemini가 장마다 게임.md로 만든다) — 읽기 · 검사 · 반영 계획.
 * DB에는 과목 글처럼 content_blocks kind 'game'으로 들어간다 (2026-12-09):
 *   장 머리 = 장 노드에 붙은 블록 하나 · 단원 = 그 단원 노드의 블록 하나(anchor 없음) · 항목 = 그 개념 블록에 anchor로 붙은 블록 하나.
 * 블록 글은 게임.md의 그 부분을 그대로 담고, 게임 화면은 parseGameBlock으로 칸을 읽는다(형식을 한 곳에서만 안다).
 * 같은 장을 다시 반영하면 같은 자리 블록에 새 리비전 — 블록 id가 그대로다. 학습 화면은 kind로 거르므로 이 블록을 보지 않는다.
 * 형식 검사의 기준은 tools/workflow/게임점검.py(Gemini도 돌린다). 여기서는 반영해도 되는지(자리 · 필수 칸 · OX 수)만 본다.
 */
import type { AIApplyJob, ApplyPlan, BlockRevision, ContentBlock, Id, IsoDateTime, SubjectSnapshot } from '../../types/schema';
import { PROTOCOL } from '../../types/schema';
import { positionBetween } from '../position';

export const GAME_FILE = '게임.md';

// ───────── 읽기 ─────────

const FIELD = /^(보스|소보스|몹|그림|등장|격파|오답|힌트|적중|전리품|안내원|배경|큰 질문|큰 그림|흐름|사례|다음 장|잇기|정리|왜):\s*(.*)$/;
const LIST_FIELDS = new Set(['사례', '정리']);
const HEAD = /^(#{2,6})\s+(.+?)\s*$/;

export type GameOx = { answer: boolean; text: string; why: string };
export type GameFields = { fields: Record<string, string>; lists: Record<string, string[]>; ox: GameOx[] };

/** 블록 하나(또는 게임.md의 한 부분)의 칸 · 목록 · OX. 구조 줄(# · ## · ▸)과 모르는 줄은 건너뛴다 */
export function parseGameBlock(markdown: string): GameFields {
  const out: GameFields = { fields: {}, lists: {}, ox: [] };
  let list: string | null = null;
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const f = FIELD.exec(line);
    if (f) {
      out.fields[f[1]!] = f[2]!.trim();
      list = LIST_FIELDS.has(f[1]!) ? f[1]! : null;
      if (list) out.lists[list] = [];
      continue;
    }
    const q = /^([OX])\)\s*(.+)$/.exec(line);
    if (q) { out.ox.push({ answer: q[1] === 'O', text: q[2]!.trim(), why: '' }); list = null; continue; }
    const w = /^→\s*(.+)$/.exec(line);
    if (w && out.ox.length) { out.ox[out.ox.length - 1]!.why = w[1]!.trim(); continue; }
    if (line.startsWith('- ') && list) out.lists[list]!.push(line.slice(2).trim());
  }
  return out;
}

export type GameFileItem = { key: string; markdown: string; line: number };
export type GameFileUnit = { title: string; markdown: string; line: number; items: GameFileItem[] };
export type GameFile = { title: string; head: string; units: GameFileUnit[] };

/** 게임.md → 장 머리 · 단원 · 항목 부분 (각 부분의 글은 구조 줄을 포함해 그대로) */
export function splitGameFile(text: string): GameFile {
  const file: GameFile = { title: '', head: '', units: [] };
  // 부분마다 줄을 모으고 끝에 글로 합친다
  const parts: { target: { markdown: string }; lines: string[] }[] = [{ target: { markdown: '' }, lines: [] }];
  const headPart = parts[0]!;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith('# ')) file.title = line.slice(2).trim();
    const h = HEAD.exec(line);
    if (h) {
      const unit: GameFileUnit = { title: h[2]!, markdown: '', line: i + 1, items: [] };
      file.units.push(unit);
      parts.push({ target: unit, lines: [line] });
      return;
    }
    if (line.startsWith('▸ ') && file.units.length) {
      const item: GameFileItem = { key: line.split(/\s+/)[1] ?? '', markdown: '', line: i + 1 };
      file.units[file.units.length - 1]!.items.push(item);
      parts.push({ target: item, lines: [line] });
      return;
    }
    parts[parts.length - 1]!.lines.push(line);
  });
  for (const p of parts) p.target.markdown = p.lines.join('\n').trim();
  file.head = headPart.target.markdown;
  return file;
}

// ───────── 게임 화면이 쓰는 모양 ─────────

export type GameTalk = { intro: string; defeat: string; wrong: string; hint: string; hit: string };
export type GameLoot = { emoji: string; name: string; rarity: '보통' | '희귀' | '영웅' | '전설'; summary: string };
export type GameCharacter = { emoji: string; name: string; subtitle?: string; picture: string; talk: GameTalk; loot?: GameLoot };
export type GameChapterText = GameCharacter & {
  guidePicture: string; background: string; bigQuestion: string; bigPicture: string; flow: string[];
  caseTitle: string; caseSteps: string[]; next: string;
};
export type GameUnitText = GameCharacter & { guideQuestion: string; link: string; summary: string[] };
export type GameItemText = GameCharacter & { why: string; ox: GameOx[] };

const RARITIES = ['보통', '희귀', '영웅', '전설'] as const;

function character(g: GameFields, field: '보스' | '소보스' | '몹'): GameCharacter | null {
  const f = g.fields;
  const [who = '', subtitle] = (f[field] ?? '').split('|').map((s) => s.trim());
  const m = /^(\S+)\s+(.+)$/.exec(who);
  if (!m || !f['그림'] || !f['등장'] || !f['격파']) return null;
  const lootParts = (f['전리품'] ?? '').split('|').map((s) => s.trim());
  const lm = /^(\S+)\s+(.+)$/.exec(lootParts[0] ?? '');
  const rarity = RARITIES.find((r) => r === lootParts[1]);
  return {
    emoji: m[1]!, name: m[2]!, ...(subtitle ? { subtitle } : {}), picture: f['그림'],
    talk: { intro: f['등장'], defeat: f['격파'], wrong: f['오답'] ?? '', hint: f['힌트'] ?? '', hit: f['적중'] ?? '' },
    ...(lm && rarity && lootParts[2] ? { loot: { emoji: lm[1]!, name: lm[2]!, rarity, summary: lootParts[2] } } : {}),
  };
}

export function readGameChapter(markdown: string): GameChapterText | null {
  const g = parseGameBlock(markdown);
  const c = character(g, '보스');
  if (!c) return null;
  const f = g.fields;
  const story = g.lists['사례'] ?? [];
  return {
    ...c, guidePicture: f['안내원'] ?? '', background: f['배경'] ?? '', bigQuestion: f['큰 질문'] ?? '', bigPicture: f['큰 그림'] ?? '',
    flow: (f['흐름'] ?? '').split('→').map((s) => s.trim()).filter(Boolean), caseTitle: f['사례'] ?? '', caseSteps: story, next: f['다음 장'] ?? '',
  };
}

export function readGameUnit(markdown: string): GameUnitText | null {
  const g = parseGameBlock(markdown);
  const c = character(g, '소보스');
  return c ? { ...c, guideQuestion: g.fields['안내원'] ?? '', link: g.fields['잇기'] ?? '', summary: g.lists['정리'] ?? [] } : null;
}

export function readGameItem(markdown: string): GameItemText | null {
  const g = parseGameBlock(markdown);
  const c = character(g, '몹');
  return c ? { ...c, why: g.fields['왜'] ?? '', ox: g.ox.filter((q) => q.text && q.why) } : null;
}

/** 게임 그림 키 (Asset.key): 장 보스 · 안내원 · 배경 · 단원 소보스(단원 첫 항목 키) · 몹(항목 키). 단원 이름이 바뀌어도 키가 그대로 */
export const gameFigureKey = (chapterNo: number, slot: 'boss' | 'guide' | 'bg' | { unit: string } | { item: string }) =>
  `game${chapterNo}-${typeof slot === 'string' ? slot : 'unit' in slot ? `u-${slot.unit}` : slot.item}`;

// ───────── 반영 ─────────

export type GameProblem = { line: number; message: string };
export type GamePlan = ApplyPlan & { stats: { created: number; changed: number; same: number; removed: number; units: number; items: number; ox: number } };

/** 이미 반영된 장(rootId 아래)에 게임 글을 맞추는 계획. 자리를 못 찾거나 칸이 비면 problems만 돌려준다 */
export function buildGamePlan(input: {
  text: string; snap: Pick<SubjectSnapshot, 'nodes' | 'blocks' | 'revisions'>; rootId: Id;
  ctx: { subjectId: Id; requestId: string; now: IsoDateTime; note?: string; newId?: () => Id };
}): { plan: GamePlan | null; problems: GameProblem[] } {
  const { snap, rootId, ctx } = input;
  const newId = ctx.newId ?? (() => crypto.randomUUID());
  const file = splitGameFile(input.text);
  const problems: GameProblem[] = [];

  // 이 장의 노드 · 개념 블록 (항목 키 → 블록)
  const inChapter = new Set<Id>([rootId]);
  for (let grew = true; grew;) {
    grew = false;
    for (const n of snap.nodes) if (n.parentId && inChapter.has(n.parentId) && !inChapter.has(n.id)) { inChapter.add(n.id); grew = true; }
  }
  const blocks = snap.blocks.filter((b) => inChapter.has(b.nodeId));
  const conceptOf = new Map(blocks.filter((b) => b.kind === 'concept' && b.itemKey).map((b) => [b.itemKey!, b]));
  const games = blocks.filter((b) => b.kind === 'game');

  if (!readGameChapter(file.head)) problems.push({ line: 1, message: '장 머리: 보스 · 그림 · 등장 · 격파 칸이 없어요' });
  let ox = 0;
  const targets: { nodeId: Id; anchor?: Id; markdown: string }[] = [{ nodeId: rootId, markdown: file.head }];
  for (const u of file.units) {
    // 단원 자리 = 그 단원 항목들이 있는 사이트 단원 (단원 이름은 바뀔 수 있어 키로 찾는다)
    const found = u.items.map((i) => conceptOf.get(i.key)).find((b) => b);
    if (!found) problems.push({ line: u.line, message: `${u.title}: 항목 키로 사이트의 단원을 못 찾았어요` });
    else targets.push({ nodeId: found.nodeId, markdown: u.markdown });
    if (!readGameUnit(u.markdown)) problems.push({ line: u.line, message: `${u.title}: 소보스 · 그림 · 등장 · 격파 칸이 없어요` });
    for (const it of u.items) {
      const concept = conceptOf.get(it.key);
      if (!concept) { problems.push({ line: it.line, message: `▸ ${it.key}: 사이트에 없는 항목 키` }); continue; }
      const read = readGameItem(it.markdown);
      if (!read) problems.push({ line: it.line, message: `▸ ${it.key}: 몹 · 그림 · 등장 · 격파 칸이 없어요` });
      else if (read.ox.length < 4) problems.push({ line: it.line, message: `▸ ${it.key}: 풀이가 달린 OX가 4개보다 적어요 (${read.ox.length})` });
      ox += read?.ox.length ?? 0;
      targets.push({ nodeId: concept.nodeId, anchor: concept.id, markdown: it.markdown });
    }
  }
  if (!file.units.length) problems.push({ line: 1, message: '단원이 하나도 없어요' });
  if (problems.length) return { plan: null, problems };

  const jobId = newId();
  const plan: GamePlan = {
    job: null as unknown as AIApplyJob, nodes: [], summaryUpdates: [], blocks: [], revisions: [], blockPointers: [], quizzes: [], removeBlockIds: [],
    stats: { created: 0, changed: 0, same: 0, removed: 0, units: file.units.length, items: targets.filter((t) => t.anchor).length, ox },
  };
  const last = new Map<Id, string>();
  for (const b of blocks) if (!last.has(b.nodeId) || b.position > last.get(b.nodeId)!) last.set(b.nodeId, b.position);
  const claimed = new Set<Id>();
  for (const t of targets) {
    const prior = games.find((b) => !claimed.has(b.id) && b.nodeId === t.nodeId && (b.anchorBlockId ?? null) === (t.anchor ?? null));
    const rev: BlockRevision = { id: newId(), blockId: '', markdown: t.markdown, mediaKeys: [], source: 'skeleton', applyJobId: jobId, createdAt: ctx.now };
    if (prior) {
      claimed.add(prior.id);
      if (snap.revisions[prior.id]?.markdown === t.markdown) { plan.stats.same++; continue; }
      plan.revisions.push({ ...rev, blockId: prior.id, baseRevisionId: prior.currentRevisionId });
      plan.blockPointers.push({ blockId: prior.id, currentRevisionId: rev.id });
      plan.stats.changed++;
      continue;
    }
    const blockId = newId();
    const position = positionBetween(last.get(t.nodeId) ?? null, null);
    last.set(t.nodeId, position);
    const block: ContentBlock = { id: blockId, nodeId: t.nodeId, kind: 'game', position, currentRevisionId: rev.id, ...(t.anchor ? { anchorBlockId: t.anchor } : {}) };
    plan.blocks.push(block);
    plan.revisions.push({ ...rev, blockId });
    plan.stats.created++;
  }
  // 파일에서 빠진 자리의 옛 게임 블록은 뺀다 (게임 블록에는 사람 기록이 달리지 않는다)
  plan.removeBlockIds = games.filter((b) => !claimed.has(b.id)).map((b) => b.id);
  plan.stats.removed = plan.removeBlockIds.length;
  plan.job = {
    id: jobId, subjectId: ctx.subjectId, requestId: ctx.requestId, action: 'APPLY_TEXT',
    payload: { protocol: PROTOCOL, requestId: ctx.requestId, action: 'APPLY_TEXT', mode: 'auto', text: ctx.note ?? `게임 ${ctx.requestId}` },
    createdIds: { nodes: [], blocks: plan.blocks.map((b) => b.id), revisions: plan.revisions.map((r) => r.id), quizzes: [], assets: [] },
    appliedAt: ctx.now,
  };
  return { plan, problems };
}

/** 게임 화면용: 스냅숏의 게임 블록 → 장 노드 · 단원 노드 · 개념 블록 id 별 글 */
export function gameTexts(snap: Pick<SubjectSnapshot, 'blocks' | 'revisions'>) {
  const chapterOrUnit = new Map<Id, string>();
  const item = new Map<Id, string>();
  for (const b of snap.blocks) {
    if (b.kind !== 'game') continue;
    const md = snap.revisions[b.id]?.markdown;
    if (!md) continue;
    if (b.anchorBlockId) item.set(b.anchorBlockId, md);
    else chapterOrUnit.set(b.nodeId, md);
  }
  return { byNode: chapterOrUnit, byConcept: item };
}
