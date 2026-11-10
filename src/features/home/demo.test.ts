import { describe, expect, it } from 'vitest';
import { planFromText } from '../../core';
import { createMockPort, memoryStore } from '../../data/mock/mockPort';
import { DEMO_ANSWER } from './demo';

describe('🧪 체험 과목 내용', () => {
  it('오류 없이 읽히고, 기능 확인에 필요한 것이 다 들어 있다', async () => {
    const port = createMockPort({ store: memoryStore(), seed: false });
    const s = await port.createSubject({ name: '체험', schedule: [] });
    const r = planFromText(DEMO_ANSWER, await port.getSnapshot(s.id), 'auto');
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.warnings).toEqual([]);
    expect(r.summary).toMatchObject({ newUnits: 5, slots: 2 });
    const formats = new Set(r.plan.quizzes.map((q) => q.format));
    expect([...formats].sort()).toEqual(['mc3', 'mc5', 'ox']);
    // ⚔️ "없는 단원만 만들기"를 확인할 수 있게 문제 없는 단원이 하나 있다
    const quizUnits = new Set(r.plan.quizzes.map((q) => q.nodeId));
    expect(r.plan.nodes.filter((n) => n.kind === 'unit' && !quizUnits.has(n.id)).map((n) => n.label)).toEqual(['2.1.1 분리의 법칙']);
    // 그림 문제 2개가 그림 자리와 이어진다
    expect(r.plan.quizzes.filter((q) => q.assetKey).length).toBe(2);
  });
});
