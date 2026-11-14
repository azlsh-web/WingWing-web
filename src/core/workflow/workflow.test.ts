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

  it('🔥 도파민 펫쌤: 고르면 그 목소리, 없는 항목은 교과서로', () => {
    const hype = `▸ a1 브릿지
도파민 들어가며!
▸ a1 설명
도파민 a1!
▸ a1 강조 2026-10-29
안 돼요
`;
    const { parsed, report } = readResult({ skeleton, supplements, supplementsHype: hype, quizzes }, cfg);
    const msgs = report.errors.map((e) => e.message);
    expect(msgs).toContain('수업 강조는 교과서 펫쌤(펫쌤.md)에만 둬요');
    expect(msgs).toContain('항목 a2에 풀어 설명이 없어요');
    let n = 0;
    const plan = buildPlan(parsed, { subjectId: 's', materialIds: { 교재: 'm' }, afterPosition: null, requestId: 'wf', now: '2026-11-13T00:00:00Z', newId: () => `v${n++}` });
    const revs = Object.fromEntries(plan.revisions.map((r) => [r.blockId, r]));
    const unit = plan.nodes.find((x) => x.label.startsWith('7.1.1'))!.id;
    const hot = unitBlocks(unit, plan.blocks, revs, 'hype');
    expect(hot.bridge?.rev.markdown).toBe('도파민 들어가며!');
    expect(hot.items[0]!.supplements.map((x) => x.rev.markdown)).toEqual(['도파민 a1!', '안 돼요']);
    expect(hot.items[1]!.supplements.map((x) => x.rev.markdown)).toEqual(['라마르크는 쓰면 커진다고 봤어요.']);
    const calm = unitBlocks(unit, plan.blocks, revs);
    expect(calm.bridge?.rev.markdown).toBe('진화 사상이 어떻게 바뀌었는지 볼게요.');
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
