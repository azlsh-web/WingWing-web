/**
 * 백지 복습 — 핵심 줄 뽑기 · 채점 결과 · 한 판 고르기를 손으로 쓴 글과 실제 과목 글(생명과학 268개 개념)로 확인하고,
 * 창의 첫 단계가 답을 미리 보여 주지 않는지 서버 렌더로 본다 (누르는 동작은 e2e 몫).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import type { ConceptMemory, ReviewCandidate } from './memory';
import { gradeRecall, pickRecallRound, RECALL_MAX_POINTS, RECALL_ROUND_SIZE, recallOutcome, recallPoints } from './recall';
import type { RecallConcept } from './RecallSheet';

const texts = (markdown: string) => recallPoints(markdown).map((point) => point.text);

describe('recallPoints — 손으로 쓴 글', () => {
  it('첫 줄은 정의만 남기고, 목록 줄마다 한 줄씩 뽑는다. 그림과 빈 줄은 뺀다', () => {
    const points = recallPoints([
      '**아리스토텔레스(Aristoteles, 384~322 B.C.)** — 자연사(natural history) 연구를 시작한 고대 그리스 철학자다.',
      '- 살아 있는 생물이나 죽어 있는 대상이나 모두 **고정된 특징**을 가진다고 믿었다.',
      '',
      '- 사다리처럼 서열을 매긴 분류표를 만들었다.',
      '![위로 갈수록 복잡해지는 고정된 분류 사다리](fig:g7-01)',
      '![자연의 사다리](fig:i7-a01-1)',
    ].join('\n'));
    expect(points).toEqual([
      { id: 'p0', text: '자연사(natural history) 연구를 시작한 고대 그리스 철학자다.' },
      { id: 'p1', text: '살아 있는 생물이나 죽어 있는 대상이나 모두 **고정된 특징**을 가진다고 믿었다.' },
      { id: 'p2', text: '사다리처럼 서열을 매긴 분류표를 만들었다.' },
    ]);
  });

  it('첫 줄에 줄표가 없으면 굵은 용어 뒤의 글을, 용어뿐이면 줄 전체를 둔다', () => {
    expect(texts('**세포** 생명의 기본 단위다.\n- 막으로 둘러싸여 있다.')).toEqual(['생명의 기본 단위다.', '막으로 둘러싸여 있다.']);
    expect(texts('**세포**: 생명의 기본 단위다.')).toEqual(['생명의 기본 단위다.']);
    expect(texts('▸ **세포** — 생명의 기본 단위다.')).toEqual(['생명의 기본 단위다.']);
    expect(texts('**세포**\n\n- 막으로 둘러싸여 있다.')).toEqual(['**세포**', '막으로 둘러싸여 있다.']);
    expect(texts('굵은 글 없이 시작하는 줄이다.')).toEqual(['굵은 글 없이 시작하는 줄이다.']);
  });

  it('들여 쓴 아래 줄은 윗줄에 이어 붙인다', () => {
    expect(texts([
      '**격리** — 두 종의 유전자 풀이 섞이지 않게 막는다.',
      '- 접합 전 격리',
      '  - 생태적 격리',
      '  - 시간적 격리',
      '    - 더 깊은 줄',
      '- 접합 후 격리:',
      '\t- 잡종 불임',
      '- 마지막 줄',
    ].join('\n'))).toEqual([
      '두 종의 유전자 풀이 섞이지 않게 막는다.',
      '접합 전 격리 — 생태적 격리 / 시간적 격리 / 더 깊은 줄',
      '접합 후 격리: 잡종 불임',
      '마지막 줄',
    ]);
  });

  it('번호 목록도 한 줄씩 뽑고, 표시 없이 이어진 줄은 앞줄에 붙인다', () => {
    expect(texts([
      '**순서** — 차례대로 일어난다.',
      '1. 첫 단계',
      '2) 둘째 단계',
      '이어지는 설명',
      '',
      '따로 떨어진 문단',
    ].join('\n'))).toEqual(['차례대로 일어난다.', '첫 단계', '둘째 단계 이어지는 설명', '따로 떨어진 문단']);
  });

  it('줄 안의 그림과 그림 참조도 지운다', () => {
    const points = texts('**잎** — 광합성 기관이다. ![잎](fig:g1-01)\n- 기공으로 기체를 바꾼다 ([그림](fig:g1-02)) ![](fig:i1-a01-1)\n- ![그림만 있는 줄](fig:g1-03)');
    expect(points).toEqual(['광합성 기관이다.', '기공으로 기체를 바꾼다 (그림)']);
  });

  it('한 줄 수식($$)과 여러 줄 수식은 한 줄 수식으로 뽑는다', () => {
    expect(texts('**평형** — 빈도가 유지된다.\n- 무작위 교배\n$$(p + q)^2 = 1$$\n- 예: $p = 0.7$')).toEqual(['빈도가 유지된다.', '무작위 교배', '$(p + q)^2 = 1$', '예: $p = 0.7$']);
    expect(texts('**평형** — 빈도가 유지된다.\n$$\np + q\n= 1\n$$')).toEqual(['빈도가 유지된다.', '$p + q = 1$']);
  });

  it('작은 표는 행마다 한 줄로 편다 (머리글: 값). 구분 줄과 표 제목은 줄로 세지 않는다', () => {
    expect(texts([
      '**소진화** — 유전 구성을 바꾸는 요인이다.',
      '- 다섯 요인이 있다.',
      '',
      '**표 7.3 소진화 변화의 요소들**',
      '',
      '| 요소 | 정의 | 효과 |',
      '|---|:---:|---|',
      '| 돌연변이 | DNA의 유전되는 변화 | 새 변이를 준다. |',
      '| 유전적 부동 | 무작위적인 변화 | - |',
    ].join('\n'))).toEqual([
      '유전 구성을 바꾸는 요인이다.',
      '다섯 요인이 있다.',
      '요소: 돌연변이 · 정의: DNA의 유전되는 변화 · 효과: 새 변이를 준다.',
      '요소: 유전적 부동 · 정의: 무작위적인 변화',
    ]);
  });

  it('한도를 넘기는 표는 제목과 대표 열만 한 줄로 줄인다 (같은 값이 되풀이되는 열 · 숫자 열 · 긴 설명 열은 대표가 아니다)', () => {
    const rows = ['생태적', '시간적', '행동적', '기계적', '배우자', '잡종불임'].map((name, index) =>
      `| ${index < 5 ? '접합전' : '접합후'} | ${name} 격리 | ${index + 1}00 | ${name} 격리가 일어나는 까닭을 길게 풀어서 적어 둔 설명 칸이다 |`);
    const points = texts([
      '**격리 기구** — 유전자 풀이 섞이지 않게 막는다.',
      '- 접합 전과 접합 후로 나뉜다.',
      '- 둘 이상이 함께 작용할 수 있다.',
      '',
      '**표 8.1 생식적 격리기구**',
      '(수정 시기에 따라 나눈다)',
      '',
      '| 시기 | 격리기구 | 수 | 설명 |',
      '|---|---|---|---|',
      ...rows,
    ].join('\n'));
    expect(points).toEqual([
      '유전자 풀이 섞이지 않게 막는다.',
      '접합 전과 접합 후로 나뉜다.',
      '둘 이상이 함께 작용할 수 있다.',
      '**표 8.1 생식적 격리기구** (수정 시기에 따라 나눈다) — 격리기구: 생태적 격리 · 시간적 격리 · 행동적 격리 · 기계적 격리 · 배우자 격리 · 잡종불임 격리',
    ]);
  });

  it('핵심 줄은 8개를 넘지 않는다 (앞에서부터 남긴다). 코드 블록은 뺀다', () => {
    const many = recallPoints(['**용어** — 정의다.', ...Array.from({ length: 12 }, (_, index) => `- 줄 ${index + 1}`)].join('\n'));
    expect(many).toHaveLength(RECALL_MAX_POINTS);
    expect(many.map((point) => point.id)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    expect(many[7]!.text).toBe('줄 7');
    expect(texts('**커밋** — 변경을 기록한다.\n```console\n$ git commit -m "첫 커밋"\n```\n- 메시지를 남긴다.')).toEqual(['변경을 기록한다.', '메시지를 남긴다.']);
    expect(recallPoints('')).toEqual([]);
    expect(recallPoints('\n![그림](fig:g1-01)\n')).toEqual([]);
  });
});

describe('recallPoints — 실제 과목 글', () => {
  const bio = bioNewSubject('bio-new');
  // screens.test.ts와 같은 방식: 게임 장을 만드는 데 필요한 칸만 채운 과목
  const snapshot = {
    subject: { id: 'bio-new', name: '생명과학 NEW' },
    nodes: bio.nodes,
    blocks: bio.blocks,
    revisions: Object.fromEntries(bio.revisions.map((r) => [r.blockId, r])),
    quizzes: bio.quizzes,
  } as unknown as SubjectSnapshot;
  const concepts = gameChapters(snapshot, 'ttak').flatMap((chapter) => chapter.units.flatMap((unit) => unit.nodes));

  it('268개 개념 모두 핵심 줄이 1~8개이고, 빈 줄 · 그림 표기 · 표 줄이 섞이지 않는다', () => {
    expect(concepts).toHaveLength(268);
    for (const node of concepts) {
      expect(node.readings).toHaveLength(1);
      const points = recallPoints(node.readings[0]!.rev.markdown);
      expect(points.length, node.title).toBeGreaterThanOrEqual(1);
      expect(points.length, node.title).toBeLessThanOrEqual(RECALL_MAX_POINTS);
      expect(points.map((point) => point.id), node.title).toEqual(points.map((_, index) => `p${index}`));
      for (const { text } of points) {
        expect(text.trim(), node.title).not.toBe('');
        expect(text, node.title).not.toContain('![');
        expect(text, node.title).not.toContain('fig:');
        expect(text, node.title).not.toMatch(/^\||\|\s*-{3,}|\$\$/);
      }
    }
  });

  it('표 · 수식이 없는 개념은 정의 한 줄 + 목록 줄 수만큼 뽑힌다', () => {
    const plain = concepts.filter((node) => !/^\||\$\$/m.test(node.readings[0]!.rev.markdown));
    expect(plain.length).toBeGreaterThan(250);
    for (const node of plain) {
      const markdown = node.readings[0]!.rev.markdown;
      const bullets = markdown.split('\n').filter((line) => line.startsWith('- ')).length;
      const points = recallPoints(markdown);
      expect(points, node.title).toHaveLength(1 + bullets);
      // 첫 줄은 용어를 뺀 정의다 (용어는 화면에 이미 보인다)
      expect(points[0]!.text.startsWith('**'), node.title).toBe(false);
    }
  });
});

describe('recallOutcome', () => {
  it('실마리 없이: 전부 떠올리면 확신하고 맞힘, 60% 이상이면 애매하게 맞힘, 그 아래는 틀림', () => {
    expect(recallOutcome(4, 4, false)).toBe('sure-right');
    expect(recallOutcome(1, 1, false)).toBe('sure-right');
    expect(recallOutcome(3, 4, false)).toBe('unsure-right');
    expect(recallOutcome(3, 5, false)).toBe('unsure-right');
    expect(recallOutcome(2, 4, false)).toBe('unsure-wrong');
    expect(recallOutcome(4, 7, false)).toBe('unsure-wrong');
    expect(recallOutcome(0, 3, false)).toBe('unsure-wrong');
  });

  it('실마리를 봤으면: 60% 이상이어도 힌트, 그 아래는 틀림', () => {
    expect(recallOutcome(4, 4, true)).toBe('hint');
    expect(recallOutcome(3, 5, true)).toBe('hint');
    expect(recallOutcome(2, 4, true)).toBe('unsure-wrong');
    expect(recallOutcome(0, 2, true)).toBe('unsure-wrong');
  });

  it('범위를 벗어난 수는 0~전체로 맞추고, 확신하고 틀림은 돌려주지 않는다', () => {
    expect(recallOutcome(9, 4, false)).toBe('sure-right');
    expect(recallOutcome(9, 4, true)).toBe('hint');
    expect(recallOutcome(-2, 4, false)).toBe('unsure-wrong');
    expect(recallOutcome(Number.NaN, 4, false)).toBe('unsure-wrong');
    expect(recallOutcome(0, 0, false)).toBe('unsure-wrong');
    for (let total = 1; total <= 8; total += 1) {
      for (let recalled = -1; recalled <= total + 1; recalled += 1) {
        expect(recallOutcome(recalled, total, false)).not.toBe('sure-wrong');
        expect(recallOutcome(recalled, total, true)).not.toBe('sure-wrong');
      }
    }
  });
});

describe('gradeRecall', () => {
  const points = [{ id: 'p0', text: '가' }, { id: 'p1', text: '나' }, { id: 'p2', text: '다' }];

  it('체크하지 않은 줄을 빠뜨린 줄로 남기고 결과를 정한다', () => {
    expect(gradeRecall('n1', points, ['p2', 'p0'], false)).toEqual({ nodeId: 'n1', recalled: 2, total: 3, peeked: false, outcome: 'unsure-right', missedPointIds: ['p1'] });
    expect(gradeRecall('n1', points, new Set(['p0', 'p1', 'p2']), false)).toEqual({ nodeId: 'n1', recalled: 3, total: 3, peeked: false, outcome: 'sure-right', missedPointIds: [] });
    expect(gradeRecall('n1', points, [], true)).toEqual({ nodeId: 'n1', recalled: 0, total: 3, peeked: true, outcome: 'unsure-wrong', missedPointIds: ['p0', 'p1', 'p2'] });
  });

  it('이 개념의 줄이 아닌 id와 겹친 id는 세지 않는다', () => {
    expect(gradeRecall('n1', points, ['p0', 'p0', 'p9'], true)).toMatchObject({ recalled: 1, total: 3, outcome: 'unsure-wrong', missedPointIds: ['p1', 'p2'] });
  });
});

describe('pickRecallRound', () => {
  const DAY = 86_400_000;
  const NOW = 1_800_000_000_000;
  const memory = (patch: Partial<ConceptMemory>): ConceptMemory => ({
    box: 1, dueAt: NOW, lastAt: NOW - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
  });
  const entry = (nodeId: string, patch?: Partial<ConceptMemory>, cleared = true): ReviewCandidate => ({ nodeId, cleared, ...(patch ? { memory: memory(patch) } : {}) });
  const ids = (list: readonly ReviewCandidate[]) => list.map((item) => item.nodeId);

  it('복습할 때가 된 개념부터 (착각 → 낮은 단계 → 오래 밀린 순), 한 판 크기만큼 고른다', () => {
    const entries = [
      entry('later', { box: 1, dueAt: NOW + DAY }),
      entry('due-box3', { box: 3, dueAt: NOW - 10 }),
      entry('due-box1-new', { box: 1, dueAt: NOW - 10 }),
      entry('due-slip', { box: 4, dueAt: NOW - 10, misconception: true }),
      entry('due-box1-old', { box: 1, dueAt: NOW - DAY }),
    ];
    expect(RECALL_ROUND_SIZE).toBe(3);
    expect(ids(pickRecallRound(entries, NOW))).toEqual(['due-slip', 'due-box1-old', 'due-box1-new']);
    expect(ids(pickRecallRound(entries, NOW, 2))).toEqual(['due-slip', 'due-box1-old']);
    expect(pickRecallRound(entries, NOW, 0)).toEqual([]);
  });

  it('때가 된 개념이 모자라면 약한 개념으로 채우고, 같은 개념을 두 번 넣지 않는다', () => {
    const entries = [
      entry('solid-later', { box: 5, dueAt: NOW + 9 * DAY }),
      entry('weak-later', { box: 1, dueAt: NOW + 60_000 }),
      entry('due', { box: 2, dueAt: NOW - 10 }),
      entry('mid-later', { box: 3, dueAt: NOW + DAY }),
    ];
    // due는 약한 개념 목록에도 들어 있지만 한 번만 나온다
    expect(ids(pickRecallRound(entries, NOW))).toEqual(['due', 'weak-later', 'mid-later']);
    expect(ids(pickRecallRound(entries, NOW, 10))).toEqual(['due', 'weak-later', 'mid-later', 'solid-later']);
    // 같은 개념이 후보에 두 번 들어와도 한 번만
    expect(ids(pickRecallRound([entries[2]!, entries[2]!, entries[1]!], NOW))).toEqual(['due', 'weak-later']);
  });

  it('한 번도 안 만난 개념은 자리가 남아도 넣지 않고, 깨기만 한 개념은 첫 점검 대상으로 넣는다', () => {
    const entries = [
      entry('never', undefined, false),
      entry('cleared-only'),
      entry('never-2', undefined, false),
      entry('battled-not-cleared', { box: 1, dueAt: NOW - 10 }, false),
    ];
    const picked = pickRecallRound(entries, NOW);
    expect(ids(picked)).toEqual(['battled-not-cleared', 'cleared-only']);
    // 받은 후보 객체를 그대로 돌려준다 (딸린 정보가 따라온다)
    expect(picked[1]).toBe(entries[1]);
    expect(pickRecallRound([entries[0]!, entries[2]!], NOW)).toEqual([]);
  });
});

describe('백지 복습 창 그려 보기', () => {
  const noop = () => {};
  const textOf = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const concepts: RecallConcept[] = [
    { nodeId: 'n1', title: '아리스토텔레스', chapterNumber: 7, cue: '사다리를 떠올려 봐요', points: [{ id: 'p0', text: '자연사 연구를 시작한 철학자다.' }, { id: 'p1', text: '고정된 분류표를 만들었다.' }] },
    { nodeId: 'n2', title: '자연신학', chapterNumber: 7, points: [{ id: 'p0', text: '종은 변하지 않는다고 보았다.' }] },
  ];

  beforeAll(() => {
    vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
    vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
    vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
    vi.stubGlobal('window', {
      localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
      matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
      innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop,
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('첫 단계: 개념 이름과 입력칸만 보이고, 핵심 줄과 실마리는 아직 HTML에 없다', async () => {
    const { RecallSheet } = await import('./RecallSheet');
    const html = renderToString(createElement(RecallSheet, { concepts, onGrade: () => undefined, onOpenBoard: noop, onClose: noop }));
    const text = textOf(html);
    expect(text).toContain('백지 복습');
    expect(html).toContain('aria-label="백지 복습 닫기"');
    expect(text).toContain('1/2');
    expect(text).toContain('7장 아리스토텔레스');
    expect(html).toMatch(/<textarea[^>]*rows="6"/);
    // 입력칸에는 이름표(label)가 붙어 있다
    const inputId = /<textarea[^>]*id="([^"]+)"/.exec(html)?.[1];
    expect(inputId).toBeTruthy();
    expect(html).toContain(`for="${inputId}"`);
    expect(text).toContain('하나도 안 떠올라요 · 맞춰 보기');
    expect(text).toContain('실마리 보기');
    // 답과 실마리, 다음 개념은 아직 없다
    for (const concept of concepts) for (const point of concept.points) expect(html).not.toContain(point.text);
    expect(html).not.toContain('사다리를 떠올려 봐요');
    expect(html).not.toContain('자연신학');
    expect(html).not.toContain('type="checkbox"');
    expect(text).not.toContain('채점 끝');
  });

  it('첫 단계: 실마리가 없는 개념에는 실마리 버튼이 없다', async () => {
    const { RecallSheet } = await import('./RecallSheet');
    const html = renderToString(createElement(RecallSheet, { concepts: concepts.slice(1), onGrade: () => undefined, onClose: noop }));
    const text = textOf(html);
    expect(text).toContain('1/1');
    expect(text).toContain('7장 자연신학');
    expect(html).toContain('<textarea');
    expect(text).not.toContain('실마리');
    expect(html).not.toContain('종은 변하지 않는다고 보았다.');
  });

  it('떠올려 볼 개념이 없으면 입력칸 없이 닫기만 보인다', async () => {
    const { RecallSheet } = await import('./RecallSheet');
    const html = renderToString(createElement(RecallSheet, { concepts: [], onGrade: () => undefined, onClose: noop }));
    expect(textOf(html)).toContain('떠올려 볼 개념이 없어요.');
    expect(html).not.toContain('<textarea');
    expect(textOf(html)).toContain('닫기');
  });
});
