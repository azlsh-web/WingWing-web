import { describe, expect, it } from 'vitest';
import { buildPlan, noteOutline, readResult, type WfConfig } from './index';
import { unitBlocks } from '../content';

const cfg: WfConfig = { materials: { 교재: { from: 138, through: 155 } }, figures: ['bio-7-01'], lectureDates: ['2026-10-29'] };

const skeleton = `# 7장 진화 사상과 소진화 {교재 138-155}
## 7.1 진화사상의 발전
### 7.1.1 진화적 변화 인지
▸ a1 {교재 140}
**아리스토텔레스**는 생물이 고정됐다고 봤다.
![그림 7.1](fig:bio-7-01)
▸ a2 {교재 140-141}
**라마르크** 용불용설
## 7.2 소진화
▸ b1 {교재 146}
소진화 = 대립유전자 빈도 변화
`;

const supplements = `▸ a1 브릿지
진화 사상이 어떻게 바뀌었는지 볼게요.
▸ a1 설명
아리스토텔레스는 생물이 안 변한다고 봤어요.
▸ a2 설명 2026-10-29
라마르크는 쓰면 커진다고 봤어요.
▸ b1 강조 2026-10-29
시험에 나와요.
`;

const quizzes = `Q ox | a1
아리스토텔레스는 종이 변한다고 봤다.
- [ ] O | 고정됐다고 봤다
- [x] X | 맞아요
Q mc3 | a2 b1
옳은 것은?
- [x] 용불용설은 라마르크 | 맞아요
- [ ] 소진화는 종 위 수준 | 대진화예요 | b1
- [ ] 격변설은 다윈 | 퀴비에예요
해설: 라마르크·퀴비에 구분
`;

describe('워크플로 결과 형식', () => {
  it('읽고 검사하고 반영 계획을 만든다', () => {
    const { parsed, report } = readResult({ skeleton, supplements, quizzes }, cfg);
    // 일부러 빠뜨린 것(7.2 브릿지, b1 설명, 유형)은 오류로 잡힌다 — 반영 계획은 그래도 만들어 본다
    expect(report.errors.map((e) => e.message)).toEqual(expect.arrayContaining(['"7.2 소진화"에 브릿지가 없어요', '항목 b1에 풀어 설명이 없어요', '항목 a1에 mc3·mc5 문제가 없어요']));
    expect(report.stats).toMatchObject({ units: 2, items: 3, supplements: 4, lectureNotes: 2, quizzes: 2, covered: 3, coveredByFormat: { ox: 1, mc3: 2, mc5: 0 } });

    let n = 0;
    const plan = buildPlan(parsed, { subjectId: 's', materialIds: { 교재: 'm' }, afterPosition: null, requestId: 'wf_7', now: '2026-11-13T00:00:00Z', newId: () => `id${n++}` });
    expect(plan.nodes.map((x) => [x.label, x.kind])).toEqual([
      ['7장 진화 사상과 소진화', 'chapter'],
      ['7.1 진화사상의 발전', 'section'],
      ['7.1.1 진화적 변화 인지', 'unit'],
      ['7.2 소진화', 'unit'],
    ]);
    expect(plan.nodes[0]!.sources).toEqual([{ materialId: 'm', from: 138, through: 155 }]);
    const supp = plan.blocks.filter((b) => b.kind === 'supplement');
    expect(supp.map((b) => b.anchorBlockId)).toEqual([plan.keyToBlockId.a1, plan.keyToBlockId.a2, plan.keyToBlockId.b1]);
    expect(supp[0]!.note).toEqual({ style: 'explain' });
    const bridge = plan.blocks.find((b) => b.kind === 'bridge')!;
    const unitItems = plan.blocks.filter((b) => b.nodeId === bridge.nodeId && b.kind === 'concept');
    expect(unitItems.every((b) => bridge.position < b.position)).toBe(true);
    expect(supp[2]!.note).toEqual({ style: 'emphasis', lectureDate: '2026-10-29' });
    const q = plan.quizzes[1]!;
    expect(q.coveredNodeIds).toHaveLength(2);
    expect(q.choices.map((c) => c.reviewBlockId)).toEqual([undefined, plan.keyToBlockId.b1, plan.keyToBlockId.a2]);
    expect(plan.job.createdIds.revisions).toHaveLength(7);
  });

  it('틀린 곳을 줄 번호와 함께 짚는다', () => {
    const bad = quizzes.replace('- [x] X | 맞아요', '- [ ] X | 맞아요').replace('Q mc3 | a2 b1', 'Q mc3 | a2 zz');
    const { report } = readResult({ skeleton: skeleton.replace('{교재 146}', '{교재 160}').replace('fig:bio-7-01', 'fig:nope'), supplements: supplements.replace('설명 2026-10-29', '설명 2026-10-30'), quizzes: bad }, cfg);
    const msgs = report.errors.map((e) => e.message).join('\n');
    expect(msgs).toContain('범위(138-155) 밖');
    expect(msgs).toContain('없는 그림 fig:nope');
    expect(msgs).toContain('전사본이 없는 날짜');
    expect(msgs).toContain('정답 [x]가 정확히 하나');
    expect(msgs).toContain('없는 항목 zz');
  });

  it('세 쌤: 고르면 그 쌤, 강조는 강조.md 하나로 모두에게, 옛 목소리는 안 보인다', () => {
    const pet = (name: string) => `▸ a1 브릿지
${name} 들어가며
▸ a1 설명
${name} a1
▸ a2 설명 2026-10-29
${name} a2
▸ b1 브릿지
${name} 7.2
▸ b1 설명
${name} b1
`;
    const emphasis = `▸ b1 강조 2026-10-29
시험에 나와요.
`;
    // 한 쌤만 있으면 나머지 두 쌤이 빠졌다고 막는다
    const one = readResult({ skeleton, pets: { ttak: pet('딱') }, emphasis, quizzes }, cfg).report.errors.map((e) => e.message);
    expect(one.filter((m) => m === '항목 a1에 풀어 설명이 없어요')).toHaveLength(2);
    // 쌤 파일에 강조, 강조.md에 설명이면 오류
    const wrong = readResult({ skeleton, pets: { ttak: `${pet('딱')}▸ a1 강조 2026-10-29\n안 돼요\n` }, emphasis: `${emphasis}▸ a1 설명\n안 돼요\n`, quizzes }, cfg).report.errors.map((e) => e.message);
    expect(wrong).toContain('수업 강조는 강조.md에만 둬요');
    expect(wrong).toContain('강조.md에는 강조만 둬요 (브릿지·설명은 쌤마다 파일)');

    // 원고 하나를 말끝만 바꿔 찍어 내면 막는다
    const base = pet('같은 원고로 아리스토텔레스는 생물이 안 변한다고 봤어요.');
    const copied = readResult({ skeleton, pets: { ttak: base, dajeong: base, yaya: base.replace(/봤어요/g, '봤어') }, quizzes }, cfg).report.errors.map((e) => e.message);
    expect(copied.filter((m) => m.includes('같은 문장이'))).toHaveLength(3);

    const { parsed, report } = readResult({ skeleton, pets: { ttak: pet('딱'), dajeong: pet('다정'), yaya: pet('야야') }, emphasis, quizzes }, cfg);
    expect(report.errors.filter((e) => e.file !== '문제.md')).toEqual([]);
    expect(report.stats.byVoice).toEqual({ ttak: 5, dajeong: 5, yaya: 5 });
    let n = 0;
    const plan = buildPlan(parsed, { subjectId: 's', materialIds: { 교재: 'm' }, afterPosition: null, requestId: 'wf', now: '2026-11-13T00:00:00Z', newId: () => `v${n++}` });
    const revs = Object.fromEntries(plan.revisions.map((r) => [r.blockId, r]));
    const unit = plan.nodes.find((x) => x.label.startsWith('7.1.1'))!.id;
    const unit2 = plan.nodes.find((x) => x.label.startsWith('7.2'))!.id;
    expect(unitBlocks(unit, plan.blocks, revs, 'yaya').bridge?.rev.markdown).toBe('야야 들어가며');
    expect(unitBlocks(unit, plan.blocks, revs).items[1]!.supplements.map((x) => x.rev.markdown)).toEqual(['딱 a2']);
    expect(unitBlocks(unit2, plan.blocks, revs, 'dajeong').items[0]!.supplements.map((x) => x.rev.markdown)).toEqual(['다정 b1', '시험에 나와요.']);

    // 강조가 먼저 들어가 있어도(처음 반영 때 넣은 강조 + 나중에 바꾼 펫쌤) 설명 뒤에 온다
    const early = buildPlan(readResult({ skeleton, supplements: '▸ b1 강조 2026-10-29\n먼저 넣은 강조\n', pets: { ttak: pet('딱'), dajeong: pet('다정'), yaya: pet('야야') }, quizzes }, cfg).parsed, { subjectId: 's', materialIds: { 교재: 'm' }, afterPosition: null, requestId: 'wf', now: '2026-11-13T00:00:00Z', newId: () => `e${n++}` });
    const earlyRevs = Object.fromEntries(early.revisions.map((r) => [r.blockId, r]));
    const eu = early.nodes.find((x) => x.label.startsWith('7.2'))!.id;
    expect(unitBlocks(eu, early.blocks, earlyRevs).items[0]!.supplements.map((x) => x.rev.markdown)).toEqual(['딱 b1', '먼저 넣은 강조']);

    // 쌤 설명이 없는 자리는 목소리 없는 설명으로, 옛 목소리(hype)는 내지 않는다
    const old = buildPlan(readResult({ skeleton, supplements, quizzes }, cfg).parsed, { subjectId: 's', materialIds: { 교재: 'm' }, afterPosition: null, requestId: 'wf', now: '2026-11-13T00:00:00Z', newId: () => `o${n++}` });
    const oldRevs = Object.fromEntries(old.revisions.map((r) => [r.blockId, r]));
    const u = old.nodes.find((x) => x.label.startsWith('7.1.1'))!.id;
    const hype = old.blocks.filter((b) => b.kind === 'bridge' && b.nodeId === u).map((b) => ({ ...b, id: 'h', note: { style: 'explain' as const, voice: 'hype' as never } }));
    const mixed = unitBlocks(u, [...old.blocks, ...hype], { ...oldRevs, h: { ...oldRevs[hype[0]!.id]!, blockId: 'h', markdown: '옛 도파민' } }, 'yaya');
    expect(mixed.bridge?.rev.markdown).toBe('진화 사상이 어떻게 바뀌었는지 볼게요.');
  });
});

describe('코드 블록 안의 # 줄', () => {
  it('제목이 아니라 항목 본문이다', () => {
    const md = ['# 2장 Bash {교재 138-155}', '## 함수', '▸ f1 {교재 140}', '**함수** 정의', '```bash', '# 주석', '> 출력', 'echo hi', '```', '▸ f2 {교재 141}', '**호출**', ''].join('\n');
    const { parsed, report } = readResult({ skeleton: md, supplements: '', quizzes: '' }, cfg);
    expect(parsed.chapters[0]!.children.map((h) => h.label)).toEqual(['함수']);
    expect(parsed.chapters[0]!.children[0]!.items.map((x) => x.key)).toEqual(['f1', 'f2']);
    expect(parsed.chapters[0]!.children[0]!.items[0]!.markdown).toContain('# 주석');
    expect(report.errors.filter((e) => e.file === '뼈대.md')).toEqual([]);
  });
});

describe('노트 묶음 그대로: 제목은 목차, > 소주제는 단원 안 묶음', () => {
  const note = `# #7 진화 사상과 소진화
# 7.1 진화사상의 발전
## 7.1.1 진화적 변화 인지
> 유럽인들은 고대 그리스 사상을 기독교 교리로 통합했다
> 
- **아리스토텔레스**
- **자연신학**
## 7.1.2 다윈의 여정들
- **비글호**
# 교재 연습문제
`;
  const skeleton = `# 7장 진화 사상과 소진화 {교재 138-155}
## 7.1 진화사상의 발전
### 7.1.1 진화적 변화 인지
> 유럽인들은 고대 그리스 사상을 기독교 교리로 통합했다
▸ a1 {교재 140}
**아리스토텔레스**는 생물이 고정됐다고 봤다.
▸ a2 {교재 140}
**자연신학**
### 7.1.2 다윈의 여정들
▸ b1 {교재 142}
**비글호** 항해
> 본문 인용은 소주제가 아니다
`;
  const outline = noteOutline(note, ['교재 연습문제']);

  it('노트의 제목·소주제 문장을 뽑는다 (장 제목·빈 인용·skip 제외)', () => {
    expect(outline.map((o) => `${o.kind}:${o.label}`)).toEqual([
      'heading:7.1 진화사상의 발전',
      'heading:7.1.1 진화적 변화 인지',
      'group:유럽인들은 고대 그리스 사상을 기독교 교리로 통합했다',
      'heading:7.1.2 다윈의 여정들',
    ]);
  });

  it('소주제는 층을 늘리지 않고 첫 항목에 붙는다 (없는 곳은 그냥 시작)', () => {
    const { parsed, report } = readResult({ skeleton }, { ...cfg, outline });
    expect(report.errors).toEqual([]);
    const plan = buildPlan(parsed, { subjectId: 's', materialIds: { 교재: 'm' }, afterPosition: null, requestId: 'r', now: '2026-11-14T00:00:00Z' });
    expect(plan.nodes.map((n) => n.kind)).toEqual(['chapter', 'section', 'unit', 'unit']);
    const a1 = plan.blocks.find((b) => b.id === plan.keyToBlockId.a1)!;
    const a2 = plan.blocks.find((b) => b.id === plan.keyToBlockId.a2)!;
    expect(a1.note).toEqual({ group: '유럽인들은 고대 그리스 사상을 기독교 교리로 통합했다' });
    expect(a2.note).toBeUndefined();
    expect(parsed.chapters[0]!.children[0]!.children[1]!.items[0]!.markdown).toContain('> 본문 인용은');
  });

  it('노트의 소주제가 뼈대에 없으면 오류', () => {
    const { report } = readResult({ skeleton: skeleton.replace(/^> 유럽.*\n/m, '') }, { ...cfg, outline });
    expect(report.errors.map((e) => e.message).join()).toContain('소주제(> 줄) "유럽인들은');
  });
});

describe('슬라이드 빠짐 (2026-11-16)', () => {
  it('내용 있는 슬라이드 쪽이 어느 항목 출처에도 없으면 경고, 장 제목 범위는 세지 않는다', () => {
    const skeleton = ['# 2장 Bash {노트 1-4}', '## 함수', '▸ a01 {노트 2}', '**함수** — 묶음', '▸ a02 {노트 3}', '**인자** — $1', ''].join('\n');
    const { report } = readResult({ skeleton }, { materials: { 노트: { from: 1, through: 4 } }, figures: [], lectureDates: [], slidePages: { 노트: [2, 3, 4] } });
    expect(report.warnings.map((w) => w.message).join()).toContain('노트 4쪽이 어느 항목의 출처에도 없어요');
  });
});

describe('해설 품질 경고', () => {
  it('오답이 "맞아요", 정답이 "맞아요"뿐, 5지에 전체 해설이 없으면 경고한다', () => {
    const bad = `Q mc5 | a1
지문이에요.
- [ ] 가 | 맞아요. 이게 정답이에요 진짜로
- [x] 나 | 맞아요.
- [ ] 다 | 다른 개념의 설명이라서 지문과 달라요 정말로요
- [ ] 라 | 다른 개념의 설명이라서 지문과 달라요 정말로요
- [ ] 마 | 다른 개념의 설명이라서 지문과 달라요 정말로요
`;
    const { report } = readResult({ skeleton, supplements, quizzes: bad }, cfg);
    const msgs = report.warnings.map((w) => w.message).join('\n');
    expect(msgs).toContain('1번 오답 선지의 해설이 정답을 알려 주거나');
    expect(msgs).toContain('2번 정답 선지의 해설이 "맞아요" 뿐');
    expect(msgs).toContain('5지에는 전체 해설');
  });
});

describe('시험 범위 밖 (2026-11-28)', () => {
  const md = `# 7장 진화 사상과 소진화 {교재 138-155}
## 7.2 소진화
### 7.2.3 소진화를 일으키는 요소들
▸ c1 {교재 146}
유전적 부동
### 7.2.4 유전자형과 표현형 변이의 유지 (수업에서 뺌)
▸ d1 {교재 150}
균형 선택
### 7.2.5 배열
▸ e1 {교재 151}
**[시험 제외 · 교수님 명시 · 2026-11-04]** 범위: 배열 문법 · 근거: 전사본
배열 문법
`;
  const q = (format: 'ox' | 'mc3' | 'mc5', key: string) => {
    const n = { ox: 2, mc3: 3, mc5: 5 }[format];
    const choices = Array.from({ length: n }, (_, i) => `- [${i === 0 ? 'x' : ' '}] ${format === 'ox' ? ['O', 'X'][i] : `선지${i}`} | 해설${i}`).join('\n');
    return `Q ${format} | ${key}\n${key} 지문\n${choices}\n${format === 'mc5' ? '해설: 전체 해설\n' : ''}`;
  };
  const errorsOf = (quizzes: string) => readResult({ skeleton: md, quizzes }, cfg).report.errors.filter((e) => e.file === '문제.md').map((e) => e.message);

  it('뺀 단원·시험 제외 항목은 세 유형을 다 채우지 않아도 된다', () => {
    expect(errorsOf(['ox', 'mc3', 'mc5'].map((f) => q(f as 'ox', 'c1')).join('\n'))).toEqual([]);
  });

  it('뺀 단원의 항목을 묻는 문제는 막는다', () => {
    const errors = errorsOf([...['ox', 'mc3', 'mc5'].map((f) => q(f as 'ox', 'c1')), q('ox', 'd1')].join('\n'));
    expect(errors).toEqual(['수업에서 뺀 단원의 항목 d1은 시험 범위가 아니라 문제를 만들지 않아요']);
  });
});
