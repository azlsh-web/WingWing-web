import { chapterRoutes } from './chapterRoutes';
import type { UnitInput } from './mapLayout';

type Point = [x: number, y: number];
type Route = { from: string; to: string; via?: Point[]; relation?: string };
export type MapBranch = { id: string; title: string; unitIds: string[]; color: string; x: number; y: number };

const PLAZA = 'map-plaza';
const SPACING = 334;
const CHAPTER_LANE = 272;
const ROW_GAP = 420;
const MARGIN = 300;
const BRANCH_COLORS = ['--color-select', '--tc-green', '--tc-purple', '--tc-orange', '--tc-pink', '--tc-yellow', '--tc-red'];

const firstKey = (unit: UnitInput) => unit.firstItemKey ?? unit.nodes[0]?.readings[0]?.block.itemKey;

function placeUnit(unit: UnitInput) {
  const nodes = unit.nodes;
  const points: Point[] = [[0, 0]];
  for (let next = 1, layer = 1; next < nodes.length; layer++) {
    const count = Math.min(6 * layer, nodes.length - next);
    for (let order = 0; order < count; order++, next++) {
      const angle = (order / count + layer / 12) * 2 * Math.PI - Math.PI / 2;
      points.push([Math.round(Math.cos(angle) * layer * SPACING), Math.round(Math.sin(angle) * layer * SPACING)]);
    }
  }
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { unit, points, minX, minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

/** 장 광장에서 주제별 구역으로, 구역 안에서는 단원과 소주제로 나뉜다. */
export function buildConceptMap(chapter: number, units: UnitInput[], bossId: string) {
  const authored = chapterRoutes[chapter];
  if (!authored) return null;
  const unitByKey = new Map(units.map((unit) => [firstKey(unit), unit]));
  const used = new Set<string>();
  const groups = authored.branches.map(({ title, units: keys }) => ({
    title,
    units: keys.flatMap((key) => {
      const unit = unitByKey.get(key);
      if (!unit || used.has(unit.unitId)) return [];
      used.add(unit.unitId);
      return [unit];
    }),
  })).filter((group) => group.units.length);
  const extra = units.filter((unit) => !used.has(unit.unitId));
  if (extra.length) groups.push({ title: '다른 단원', units: extra });

  const columns = groups.map((group) => {
    const cells = group.units.map(placeUnit);
    const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => cells.slice(i * 2, i * 2 + 2));
    const heights = rows.map((row) => Math.max(...row.map((cell) => cell.h)) + ROW_GAP);
    return { ...group, rows, heights, height: heights.reduce((sum, h) => sum + h, 0) };
  });
  const bands = Array.from({ length: Math.ceil(columns.length / 2) }, (_, i) => Math.max(columns[i * 2]?.height ?? 0, columns[i * 2 + 1]?.height ?? 0));
  const totalHeight = bands.reduce((sum, height) => sum + height, 0);
  const points = new Map<string, Point>([[PLAZA, [0, 0]], [bossId, [0, -totalHeight / 2 - 320]]]);
  const junctions = new Set<string>([PLAZA]);
  const branches: MapBranch[] = [];
  const links = new Map<string, Route>();
  const wire = (from: string, to: string, via?: Point[], relation?: string) => {
    const key = from < to ? `${from}:${to}` : `${to}:${from}`;
    const existing = links.get(key);
    if (existing) {
      if (relation) existing.relation = relation;
    } else links.set(key, { from, to, via, relation });
  };
  wire(PLAZA, bossId);

  let top = -totalHeight / 2;
  for (const [band, height] of bands.entries()) {
    for (const side of [-1, 1]) {
      const group = columns[band * 2 + (side > 0 ? 1 : 0)];
      if (!group) continue;
      const branchId = `map-branch-${branches.length}`;
      const branchY = top + height / 2;
      const color = `var(${BRANCH_COLORS[branches.length % BRANCH_COLORS.length]})`;
      branches.push({ id: branchId, title: group.title, unitIds: group.units.map((unit) => unit.unitId), color, x: side * CHAPTER_LANE, y: branchY });
      points.set(branchId, [side * CHAPTER_LANE, branchY]);
      junctions.add(branchId);
      wire(PLAZA, branchId);
      let rowY = top + (height - group.height) / 2;
      for (const [index, row] of group.rows.entries()) {
        const fork = `${branchId}-fork-${index}`;
        const forkX = side * (CHAPTER_LANE + 210 + (index % 2) * 64);
        const forkY = rowY - 64;
        if (row.length > 1 && group.rows.length > 1) {
          points.set(fork, [forkX, forkY]);
          junctions.add(fork);
          wire(branchId, fork);
        }
        let padX = CHAPTER_LANE + 480;
        for (const cell of row) {
          const first = cell.unit.nodes[0]!;
          const subtopics = new Map<string, string>();
          cell.unit.nodes.forEach((node, i) => {
            const [x, y] = cell.points[i]!;
            points.set(node.id, [side * (padX + x - cell.minX), rowY + 170 + y - cell.minY]);
            const group = node.readings[0]?.block.note?.group;
            const anchor = group ? subtopics.get(group) : undefined;
            if (i > 0) wire(anchor ?? first.id, node.id);
            if (group && !anchor) subtopics.set(group, node.id);
          });
          const [entryX] = points.get(first.id)!;
          if (junctions.has(fork)) wire(fork, first.id, [[entryX, forkY]]);
          else wire(branchId, first.id, [[forkX, forkY], [entryX, forkY]]);
          padX += cell.w + ROW_GAP;
        }
        rowY += group.heights[index]!;
      }
    }
    top += height;
  }

  const nodesByKey = new Map(units.flatMap((unit) => unit.nodes.map((node) => [node.readings[0]?.block.itemKey, node.id] as const)));
  for (const [fromKey, toKey, relation] of authored.links) {
    const from = nodesByKey.get(fromKey);
    const to = nodesByKey.get(toKey);
    if (from && to) wire(from, to, undefined, relation);
  }

  const xs = [...points.values()].map(([x]) => x);
  const ys = [...points.values()].map(([, y]) => y);
  const dx = MARGIN - Math.min(...xs);
  const dy = MARGIN - Math.min(...ys);
  const translate = ([x, y]: Point): Point => [Math.round(x + dx), Math.round(y + dy)];
  for (const [id, point] of points) points.set(id, translate(point));
  const edges = [...links.values()].map(({ from, to, via, relation }) => ({
    fromId: from,
    toId: to,
    points: [points.get(from)!, ...(via?.map(translate) ?? []), points.get(to)!],
    relation,
  }));
  return {
    points,
    junctions: [...junctions],
    branches: branches.map((entry) => {
      const [x, y] = points.get(entry.id)!;
      return { ...entry, x, y };
    }),
    edges,
    spawn: points.get(PLAZA)!,
    final: points.get(bossId)!,
    width: Math.max(...xs) + dx + MARGIN,
    height: Math.max(...ys) + dy + MARGIN,
  };
}
