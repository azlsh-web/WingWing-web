/**
 * 백지 복습 — 개념 이름만 보고 기억나는 내용을 적은 뒤, 게시판의 핵심 줄과 맞춰 보며 스스로 채점한다.
 * OX로 고르는 전투와 달리 아무 단서 없이 꺼내 쓰는 연습이다. 여기에는 계산만 둔다 (화면은 RecallSheet, 저장은 부르는 쪽).
 * - 핵심 줄: 개념 글의 첫 줄 정의 + 맨 위 목록 줄 + 한 줄 수식 + 표. 그림과 빈 줄은 뺀다.
 * - 채점: 떠올린 줄의 비율을 전투와 같은 결과(AnswerOutcome) 하나로 바꿔 기억 단계에 반영하게 한다.
 */
import { dueConcepts, weakestConcepts, type AnswerOutcome, type ReviewCandidate } from './memory';

/** 게시판 핵심 한 줄. text에는 굵은 글 · 수식 표기가 그대로 남아 있다 (한 줄 마크다운으로 그린다) */
export interface RecallPoint {
  id: string;
  text: string;
}

/** 개념 하나에서 뽑는 핵심 줄 수의 한도. 넘으면 표를 한 줄로 줄이고, 그래도 넘으면 앞에서부터 남긴다 */
export const RECALL_MAX_POINTS = 8;
/** 표를 한 줄로 줄일 때 대표로 삼는 열의 칸 길이 한도 (평균 글자 수). 긴 설명 열은 나열하지 않는다 */
const KEY_CELL_LENGTH = 24;

interface TextBlock {
  kind: 'text';
  text: string;
  /** 들여 쓴 아래 줄 */
  children: string[];
  /** 목록 줄이 아닌 문단 (바로 뒤에 표가 오면 표 제목이 된다) */
  paragraph: boolean;
}
interface TableBlock {
  kind: 'table';
  caption?: string;
  header?: string[];
  rows: string[][];
}
type Block = TextBlock | TableBlock;

const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;
const FIG_LINK = /\[([^\]]*)\]\(fig:[^)]*\)/g;
const LIST_ITEM = /^(\s*)(?:[-+*]|\d+[.)])\s+(.*)$/;
const TABLE_RULE = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/;
const FENCE = /^\s*(?:```|~~~)/;
const DEFINITION = /^(?:▸\s*)?\*\*(.+?)\*\*\s*(?:[—–:-]\s*)?(.*)$/;

/** 그림과 그림 참조를 지우고 공백을 정리한다 */
const clean = (line: string) => line
  .replace(IMAGE, ' ')
  .replace(FIG_LINK, '$1')
  .replace(/fig:[^\s)]*/g, ' ')
  .replace(/!\[/g, '[')
  .replace(/\s+/g, ' ')
  .trim();

const indentOf = (line: string) => /^\s*/.exec(line)![0].replace(/\t/g, '    ').length;
/** 칸 안에 적은 세로줄(\|)을 칸을 나누는 동안 잠깐 바꿔 둘 글자 */
const ESCAPED_PIPE = '\u0000';
/** 표의 한 줄을 칸으로 나눈다 */
const tableCells = (line: string) => line.trim().split('\\|').join(ESCAPED_PIPE).replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => clean(cell.split(ESCAPED_PIPE).join('|')));
/** 빈칸 표시만 든 칸 */
const isPlaceholder = (cell: string) => cell === '' || /^[-–—]+$/.test(cell);
const isNumeric = (cell: string) => /^\d/.test(cell.replace(/^\$\s*/, ''));

/** 개념 글을 줄 단위로 읽어 문단 · 목록 줄 · 표로 묶는다 */
function blocksOf(markdown: string): Block[] {
  const blocks: Block[] = [];
  /** 지금 줄이 이어 붙을 수 있는 글 (빈 줄을 만나면 끊긴다) */
  let open: TextBlock | undefined;
  /** 들여 쓴 줄이 붙을 맨 위 목록 줄 */
  let parent: TextBlock | undefined;
  let table: TableBlock | undefined;
  let inFence = false;
  let math: string[] | undefined;

  const pushText = (text: string, paragraph: boolean) => {
    const block: TextBlock = { kind: 'text', text, children: [], paragraph };
    blocks.push(block);
    return block;
  };

  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    // 코드 블록은 한 줄로 옮길 수 없어 통째로 뺀다
    if (FENCE.test(raw)) { inFence = !inFence; open = undefined; parent = undefined; table = undefined; continue; }
    if (inFence) continue;

    const trimmed = raw.trim();
    // 여러 줄 수식: 닫는 $$까지 모아 한 줄 수식으로
    if (math) {
      if (trimmed.endsWith('$$')) {
        math.push(trimmed.slice(0, -2));
        const body = math.join(' ').trim();
        if (body) pushText(`$${body}$`, false);
        math = undefined;
      } else math.push(trimmed);
      continue;
    }
    if (trimmed.startsWith('$$')) {
      open = undefined; table = undefined; parent = undefined;
      const rest = trimmed.slice(2);
      if (rest.endsWith('$$')) {
        const body = rest.slice(0, -2).trim();
        if (body) pushText(`$${body}$`, false);
      } else math = rest ? [rest] : [];
      continue;
    }

    if (trimmed.startsWith('|')) {
      open = undefined; parent = undefined;
      if (TABLE_RULE.test(trimmed)) {
        // 구분 줄: 바로 앞줄이 머리글이다
        if (table && !table.header && table.rows.length === 1) { table.header = table.rows[0]; table.rows = []; }
        continue;
      }
      if (!table) {
        table = { kind: 'table', rows: [] };
        const before = blocks[blocks.length - 1];
        // 표 바로 앞 문단은 표 제목이다 (첫 줄 정의는 그대로 둔다)
        if (before?.kind === 'text' && before.paragraph && blocks.length > 1) { table.caption = before.text; blocks.pop(); }
        blocks.push(table);
      }
      table.rows.push(tableCells(trimmed));
      continue;
    }
    table = undefined;

    const item = LIST_ITEM.exec(raw);
    const text = clean(item ? item[2]! : trimmed.replace(/^#{1,6}\s+/, '').replace(/^>\s?/, ''));
    if (!text) {
      // 빈 줄 · 그림만 있는 줄: 이어 쓰던 글을 끊는다 (목록의 아래 줄은 빈 줄 뒤에도 이어진다)
      open = undefined;
      continue;
    }
    if (item) {
      if (indentOf(raw) >= 2 && parent) { parent.children.push(text); open = undefined; continue; }
      parent = pushText(text, false);
      open = parent;
      continue;
    }
    // 목록 표시가 없는 줄: 빈 줄 없이 이어지면 앞글에 붙이고, 아니면 새 문단이다
    if (open) { open.text = `${open.text} ${text}`; continue; }
    parent = undefined;
    open = pushText(text, true);
  }
  // 닫히지 않은 수식도 버리지 않는다
  const unclosed = math?.join(' ').trim();
  if (unclosed) pushText(`$${unclosed}$`, false);
  return blocks;
}

/** 첫 줄 `**용어** — 정의`에서 정의만 남긴다. 용어 뒤에 남는 글이 없으면 줄 전체를 둔다 */
function definitionOf(line: string): string {
  const rest = DEFINITION.exec(line)?.[2]?.trim();
  return rest || line;
}

const textOf = (block: TextBlock) => {
  if (!block.children.length) return block.text;
  // 아래 줄은 윗줄 뒤에 이어 붙인다 (핵심 줄 하나 = 맨 위 목록 줄 하나)
  return `${block.text}${/[:：]$/.test(block.text) ? ' ' : ' — '}${block.children.join(' / ')}`;
};

/** 표의 한 행 → "머리글: 값 · 머리글: 값" */
const rowText = (table: TableBlock, row: readonly string[]) => row
  .map((cell, index) => isPlaceholder(cell) ? '' : table.header?.[index] ? `${table.header[index]}: ${cell}` : cell)
  .filter(Boolean)
  .join(' · ');

/** 표를 한 줄로: 제목 + 대표 열의 값 나열. 대표 열 = 숫자 열 · 긴 설명 열을 빼고 서로 다른 값이 가장 많은 열 (같으면 왼쪽) */
function tableSummary(table: TableBlock): string {
  const width = Math.max(0, ...table.rows.map((row) => row.length));
  let key = 0;
  let best = -1;
  for (let column = 0; column < width; column += 1) {
    const cells = table.rows.map((row) => row[column] ?? '').filter((cell) => !isPlaceholder(cell));
    if (!cells.length) continue;
    const numeric = cells.filter(isNumeric).length * 2 > cells.length;
    const long = cells.reduce((sum, cell) => sum + cell.length, 0) / cells.length > KEY_CELL_LENGTH;
    if (numeric || long) continue;
    const distinct = new Set(cells).size;
    if (distinct > best) { best = distinct; key = column; }
  }
  const values = [...new Set(table.rows.map((row) => row[key] ?? '').filter((cell) => !isPlaceholder(cell)))].join(' · ');
  const label = table.header?.[key];
  const body = label && values ? `${label}: ${values}` : values;
  return table.caption ? (body ? `${table.caption} — ${body}` : table.caption) : body;
}

/** 개념 글(마크다운)에서 스스로 채점할 핵심 줄을 뽑는다 */
export function recallPoints(markdown: string): RecallPoint[] {
  const blocks = blocksOf(markdown);
  const tables = blocks.filter((block) => block.kind === 'table');
  // 표는 행마다 한 줄로 펴되, 한도를 넘기는 표는 한 줄로 줄인다 (글로 된 줄이 먼저다)
  const expanded = new Set<TableBlock>();
  let count = blocks.length;
  for (const table of tables) {
    const extra = table.rows.length - 1;
    if (extra >= 0 && count + extra <= RECALL_MAX_POINTS) { expanded.add(table); count += extra; }
  }
  const texts = blocks.flatMap((block, index): string[] => {
    if (block.kind === 'text') return [index === 0 && block.paragraph ? definitionOf(textOf(block)) : textOf(block)];
    return expanded.has(block) ? block.rows.map((row) => rowText(block, row)) : [tableSummary(block)];
  });
  return texts
    .map((text) => text.trim())
    .filter(Boolean)
    .slice(0, RECALL_MAX_POINTS)
    .map((text, index) => ({ id: `p${index}`, text }));
}

/** 한 판에 떠올려 볼 개념 수 — 적는 데 시간이 걸려 OX 복습보다 적다 */
export const RECALL_ROUND_SIZE = 3;

/** 이만큼(60%) 떠올리면 맞힌 것으로 친다 */
const PASS_NUMERATOR = 6;
const PASS_DENOMINATOR = 10;

/**
 * 채점 결과 → 기억에 남길 결과.
 * 실마리를 봤으면 잘 떠올려도 '힌트', 안 봤으면 전부 떠올려야 '확신하고 맞힘'이고 60% 이상이면 '애매하게 맞힘'이다.
 * 스스로 채점한 것이라 '확신하고 틀림(착각)'으로는 남기지 않는다.
 */
export function recallOutcome(recalled: number, total: number, peeked: boolean): AnswerOutcome {
  const all = Number.isFinite(total) ? Math.max(0, total) : 0;
  const got = Number.isFinite(recalled) ? Math.min(all, Math.max(0, recalled)) : 0;
  const passed = all > 0 && got * PASS_DENOMINATOR >= all * PASS_NUMERATOR;
  if (peeked) return passed ? 'hint' : 'unsure-wrong';
  if (all > 0 && got === all) return 'sure-right';
  return passed ? 'unsure-right' : 'unsure-wrong';
}

/** 개념 하나의 채점 결과 */
export interface RecallResult {
  nodeId: string;
  recalled: number;
  total: number;
  peeked: boolean;
  outcome: AnswerOutcome;
  /** 체크하지 않은 핵심 줄 */
  missedPointIds: readonly string[];
}

/** 체크한 줄에서 채점 결과를 만든다. 이 개념의 줄이 아닌 id는 세지 않는다 */
export function gradeRecall(nodeId: string, points: readonly RecallPoint[], checkedIds: Iterable<string>, peeked: boolean): RecallResult {
  const checked = new Set(checkedIds);
  const missedPointIds = points.filter((point) => !checked.has(point.id)).map((point) => point.id);
  const recalled = points.length - missedPointIds.length;
  return { nodeId, recalled, total: points.length, peeked, outcome: recallOutcome(recalled, points.length, peeked), missedPointIds };
}

/** 백지 복습에 나갈 개념: 복습할 때가 된 개념부터, 모자라면 약한 개념으로 채운다 (한 번도 안 만난 개념은 뺀다) */
export function pickRecallRound<T extends ReviewCandidate>(entries: readonly T[], now: number, size = RECALL_ROUND_SIZE): T[] {
  const met = entries.filter((entry) => entry.memory || entry.cleared);
  const picked: T[] = [];
  const taken = new Set<string>();
  for (const entry of [...dueConcepts(met, now), ...weakestConcepts(met)]) {
    if (picked.length >= size) break;
    if (taken.has(entry.nodeId)) continue;
    taken.add(entry.nodeId);
    picked.push(entry);
  }
  return picked;
}
