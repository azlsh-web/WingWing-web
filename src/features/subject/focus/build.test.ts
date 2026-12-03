import { describe, expect, it } from 'vitest';
import type { BlockRevision, ContentBlock, Quiz, TreeNode } from '../../../types/schema';
import { unitsWithContent, type Unit } from '../notes/content';
import { assignQuizzes, buildUnit, parseConcept, tally } from './build';
import { blankParts, shortLabel, splitOutside } from './text';
import type { FocusUnitData } from './types';

function unitOf(markdowns: string[], label = '9.1.1 생명의 기원'): Unit {
  const node: TreeNode = { id: 'u', subjectId: 's', parentId: null, position: 'a0', kind: 'unit', label, children: [] };
  const blocks: ContentBlock[] = [{ id: 'br', nodeId: 'u', kind: 'bridge', position: 'a', currentRevisionId: 'r' }];
  const revisions: Record<string, BlockRevision> = {};
  const rev = (blockId: string, markdown: string) => { revisions[blockId] = { id: `r${blockId}`, blockId, markdown, mediaKeys: [], source: 'skeleton', createdAt: '' }; };
  rev('br', '들어가며');
  markdowns.forEach((md, i) => {
    blocks.push({ id: `c${i}`, nodeId: 'u', kind: 'concept', position: `b${i}`, currentRevisionId: 'r' });
    rev(`c${i}`, md);
    blocks.push({ id: `e${i}`, nodeId: 'u', kind: 'supplement', position: `b${i}e`, currentRevisionId: 'r', anchorBlockId: `c${i}`, note: { style: 'emphasis' } });
    rev(`e${i}`, `강조${i}`);
  });
  return unitsWithContent([node], blocks, revisions)[0]!;
}
const quiz = (id: string, blockIds?: string[]) => ({ id, nodeId: 'u', coveredNodeIds: ['u'], blockIds, retired: false }) as unknown as Quiz;

describe('개념 글 → layout', () => {
  it('제목 · 정의 · 글머리는 hier-svg, 하위 글머리와 그림을 함께', () => {
    const p = parseConcept('**지구의 탄생** — 46억 년 전\n- 금속은 **중심부**\n  - 무거워서\n- 표면\n![그림](fig:a-1)', '단원');
    expect(p).toMatchObject({ title: '지구의 탄생', summary: '46억 년 전', diagrams: [{ kind: 'fig', key: 'a-1' }] });
    expect(p.body).toEqual({ layout: 'hier-svg', items: [{ text: '금속은 **중심부**', sub: ['무거워서'] }, { text: '표면' }] });
  });
  it('표는 compare, 왼쪽 위가 빈 2×2는 matrix. 표 이름은 caption', () => {
    const c = parseConcept('**세균과 고세균** — 둘\n\n**표 9.1 비교**\n\n| 형질 | 세균 | 고세균 |\n|---|---|---|\n| 벽 | 있음 | `a|b` |', '단원');
    expect(c.caption).toBe('표 9.1 비교');
    expect(c.body).toMatchObject({ layout: 'compare', targets: ['세균', '고세균'], rows: [{ label: '벽', values: ['있음', '`a|b`'] }] });
    expect(c.extra).toBeUndefined();
    const m = parseConcept('**교차** — x\n| | A | B |\n|---|---|---|\n| 가 | 1 | 2 |\n| 나 | 3 | 4 |', '단원');
    expect(m.body).toMatchObject({ layout: 'matrix', cols: ['A', 'B'], rows: [{ label: '가', values: ['1', '2'] }, { label: '나', values: ['3', '4'] }] });
  });
  it('화살표 문장 · 번호 목록은 flow-svg, 나머지 문장은 남긴다', () => {
    const p = parseConcept('**순환** — 길\n- 심장 → 아가미(A → B) → 온몸으로 돈다. 남는 문장.\n- 다른 줄', '단원');
    expect(p.body).toEqual({ layout: 'flow-svg', flows: [['심장', '아가미(A → B)', '온몸으로 돈다.']], items: [{ text: '남는 문장.' }, { text: '다른 줄' }] });
    expect(parseConcept('**단계**\n1. 하나\n2. 둘', '단원').body).toMatchObject({ layout: 'flow-svg', flows: [['하나', '둘']] });
    expect(parseConcept('**네 가지 특징**\n1. 하나\n2. 둘', '단원').body).toEqual({ layout: 'hier-svg', items: [{ text: '하나' }, { text: '둘' }] });
  });
  it('A와 B 두 줄은 대조표, 코드는 extra에 그대로', () => {
    expect(parseConcept('**선태식물과 관다발식물** — 둘\n- 선태식물: 관이 없다\n- 관다발식물: 관이 있다', '단원').body).toMatchObject({ layout: 'compare', targets: ['선태식물', '관다발식물'] });
    const p = parseConcept('- 줄\n```console\n- 목록 아님\n| a |\n```\n뒤 문단', '단원');
    expect(p.title).toBe('단원');
    expect(p.extra).toContain('- 목록 아님\n| a |');
    expect(p.extra).toContain('뒤 문단');
    expect(p.body).toEqual({ layout: 'hier-svg', items: [{ text: '줄' }] });
  });
});

describe('전용 데이터 먼저', () => {
  const unit = unitOf(['**가** — 1\n- x', '**나** — 2\n- y', '**다** — 3\n- z']);
  const data: FocusUnitData[] = [{ subject: '생명과학', unit: '9.1.1', nodes: [{ layout: 'flow-svg', title: '합친 것', concepts: ['가', '나'], flows: [['1', '2']] }] }];
  it('없으면 자동 변환, 첫 노드에 브릿지 · 강조는 함정', () => {
    const nodes = buildUnit(unit, '생명과학', []);
    expect(nodes.map((n) => n.title)).toEqual(['가', '나', '다']);
    expect(nodes[0]).toMatchObject({ bridge: '들어가며', traps: ['강조0'] });
    expect(nodes[1]!.bridge).toBeUndefined();
  });
  it('있으면 그 노드가 먼저, 다루지 않은 개념은 뒤에 남고 문제는 합쳐진다', () => {
    const nodes = buildUnit(unit, '생명과학', data);
    expect(nodes.map((n) => n.title)).toEqual(['합친 것', '다']);
    expect(nodes[0]).toMatchObject({ layout: 'flow-svg', blockIds: ['c0', 'c1'], bridge: '들어가며', traps: ['강조0', '강조1'] });
    const map = assignQuizzes([{ unit, nodes }], [quiz('q1', ['c0']), quiz('q2', ['c1']), quiz('q3', ['c2']), quiz('q4', ['없음'])]);
    expect(map.get(nodes[0]!.id)?.map((q) => q.id)).toEqual(['q1', 'q2']);
    expect(map.get('c2')?.map((q) => q.id)).toEqual(['q3']);
    expect(map.get('u')?.map((q) => q.id)).toEqual(['q4']);
    expect(tally([quiz('q1'), quiz('q2'), quiz('q3')], new Map([['q1', 'o'], ['q2', 'x']]))).toEqual({ o: 1, peek: 0, x: 1 });
  });
  it('다른 과목 · 번호가 앞부분만 같은 단원에는 쓰지 않는다', () => {
    expect(buildUnit(unit, '화학', data)).toHaveLength(3);
    expect(buildUnit(unitOf(['**가**'], '9.1.10 다른 단원'), '생명과학', data)[0]!.title).toBe('가');
  });
});

describe('글 나누기', () => {
  it('핵심어만 가리고 수식 · 코드 안은 그대로', () => {
    expect(blankParts('앞 **굵게** 뒤 ==형광== `**코드**`').filter((p) => p.blank).map((p) => p.text)).toEqual(['**굵게**', '==형광==']);
    expect(blankParts('{red}**색**{/} 글')).toEqual([{ text: '**색**', blank: true }, { text: ' 글', blank: false }]);
  });
  it('짝 없는 기호가 있어도 멈추지 않는다', () => {
    expect(splitOutside('a) → $HOME → b', '→')).toHaveLength(3);
    expect(shortLabel('**세포벽**: 설명')).toBe('세포벽');
    expect(shortLabel('이름: 설명')).toBe('이름');
    expect(shortLabel('이름표 없는 긴 문장입니다')).toBeUndefined();
  });
});
