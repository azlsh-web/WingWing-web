import { describe, expect, it } from 'vitest';
import { unitsUnder } from '../../../core';
import { unitsWithContent } from '../notes/content';
import { bioFixture } from '../../../data/mock/bioFixture';
import { assignQuizzes, buildChapterUnit, buildUnit, chapterOf, stepCount } from './build';
import { plain } from './chapter';
import { focusChapters, focusData } from './data';

const build = (ch: number, subject = '생명과학') => {
  const f = bioFixture(ch);
  const built = unitsWithContent(f.tree.flatMap((t) => unitsUnder(t)), f.blocks, f.revisions).map((unit) => {
    const chapter = chapterOf(unit, f.nodes, subject, focusChapters);
    return { unit, chapter, nodes: chapter ? buildChapterUnit(unit, chapter) : buildUnit(unit, subject, focusData) };
  });
  return { ...f, built, all: built.flatMap((b) => b.nodes) };
};

it('7 · 8 · 9 · 12 · 13장 데이터를 저절로 모은다', () => {
  expect(focusChapters.map((c) => c.chapter.chapter).sort((a, b) => a - b)).toEqual([7, 8, 9, 12, 13]);
  expect(focusData).toEqual([]);
});

describe.each([7, 8, 9, 12, 13])('생명과학 %i장', (ch) => {
  const { built, all, blocks, quizzes } = build(ch);
  const set = focusChapters.find((c) => c.chapter.chapter === ch)!;
  const source = set.chapter.sections.flatMap((s) => s.units).flatMap((u) => u.nodes);
  it('전용 노드가 빠짐없이 나오고, 모든 개념을 한 번씩 대신한다', () => {
    expect(all.filter((n) => n.stepTalks)).toHaveLength(source.length);
    expect(all.filter((n) => !n.stepTalks).map((n) => n.title)).toEqual([]);
    const ids = all.flatMap((n) => n.blockIds);
    for (const node of all) expect(node.readings?.map((entry) => entry.block.id)).toEqual(node.blockIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(blocks.length);
    expect(new Set(all.map((n) => n.id)).size).toBe(all.length);
  });
  it('펫쌤 · 도형 또는 표 · 묶음 셋이 있다', () => {
    for (const n of all) {
      expect(n.stepTalks).toHaveLength(stepCount(n));
      expect(n.stepTalks && n.next).toBeTruthy();
      expect(n.items).toHaveLength(3);
      expect(n.diagrams?.some((d) => d.kind === 'shapes') || n.layout === 'compare' || n.layout === 'matrix').toBe(true);
    }
  });
  it('원고의 문제가 모두 노드에 붙고 한 노드에 두 번 나오지 않는다', () => {
    const map = assignQuizzes(built, quizzes);
    for (const list of map.values()) expect(new Set(list).size).toBe(list.length);
    expect(new Set(all.flatMap((n) => map.get(n.id) ?? [])).size).toBe(quizzes.length);
  });
});

it('다른 과목은 같은 "9장"이어도 자동 변환', () => {
  const { all } = build(9, '물리학');
  expect(all.some((n) => n.stepTalks)).toBe(false);
  expect(all.length).toBe(106);
});
it('게시판으로 묶어도 수업 날짜, 원문과 교재 쪽을 같은 항목에 보존한다', () => {
  const f = bioFixture(7);
  const first = f.blocks[0]!;
  const note = { ...first, id: 'lecture', kind: 'supplement' as const, anchorBlockId: first.id, currentRevisionId: 'lecture-rev', note: { style: 'lecture' as const, lectureDate: '2026-10-29' } };
  const rev = { ...f.revisions[first.id]!, id: note.currentRevisionId, blockId: note.id, markdown: '수업에서 비교한 두 조건', sources: [{ materialId: 'book', from: 140 }] };
  const unit = unitsWithContent(f.tree.flatMap((t) => unitsUnder(t)), [...f.blocks, note], { ...f.revisions, lecture: rev })[0]!;
  const nodes = buildChapterUnit(unit, chapterOf(unit, f.nodes, '생명과학', focusChapters)!);
  expect(nodes.flatMap((n) => n.readings ?? []).find((item) => item.block.id === first.id)?.supplements).toEqual([{ block: note, rev }]);
});
it('제목이 바뀐 개념은 전용 노드 뒤에 자동 변환으로 남는다', () => {
  const f = bioFixture(13);
  const first = f.blocks[0]!;
  f.revisions[first.id] = { ...f.revisions[first.id]!, markdown: '**내가 바꾼 제목** — 글' };
  const unit = unitsWithContent(f.tree.flatMap((t) => unitsUnder(t)), f.blocks, f.revisions)[0]!;
  const nodes = buildChapterUnit(unit, chapterOf(unit, f.nodes, '생명과학', focusChapters)!);
  expect(nodes.filter((n) => !n.stepTalks).map((n) => n.blockIds)).toEqual([[first.id]]);
});
it('묶인 문제는 여러 노드에, 못 찾는 참조는 무시, 안 묶인 문제는 단원에', () => {
  const { built, quizzes } = build(13);
  const [a, b] = built[0]!.nodes.concat(built[1]!.nodes);
  const loose = { ...quizzes[0]!, id: 'loose', contentHash: 'ffffffff', blockIds: ['gone'], nodeId: built[0]!.unit.node.id };
  const linked = { ...loose, id: 'linked', contentHash: 'eeeeeeee' };
  a!.quizRefs = ['linked', 'textbook:13:03']; b!.quizRefs = ['hash:eeeeeeee', 'linked'];
  const map = assignQuizzes(built, [loose, linked, { ...linked, id: 'old', retired: true }]);
  expect(map.get(a!.id)).toEqual([linked]);
  expect(map.get(b!.id)).toEqual([linked]);
  expect(map.get(built[0]!.unit.node.id)).toEqual([loose]);
});
it('마크다운 글자가 서식으로 바뀌지 않게 막는다', () => {
  expect(plain('1930~1940 a*b')).toBe('1930\\~1940 a\\*b');
});
