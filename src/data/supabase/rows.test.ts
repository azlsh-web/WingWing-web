import { describe, expect, it } from 'vitest';
import { fromRow, toRow } from './rows';

describe('행 변환', () => {
  it('맨 바깥 키만 바꾸고 jsonb 안은 그대로 둔다', () => {
    const row = { id: 'q', subject_id: 's', answer_index: null, choices: [{ text: 'a', explanation: 'b' }], schedule: [{ dayOfWeek: 2 }] };
    expect(fromRow(row)).toEqual({ id: 'q', subjectId: 's', choices: [{ text: 'a', explanation: 'b' }], schedule: [{ dayOfWeek: 2 }] });
  });
  it('undefined는 빼고 snake_case로', () => {
    expect(toRow({ subjectId: 's', oneLineSummary: undefined, coveredNodeIds: ['n'], baseRevisionIds: { blockA: 'r' } })).toEqual({
      subject_id: 's',
      covered_node_ids: ['n'],
      base_revision_ids: { blockA: 'r' },
    });
  });
});
