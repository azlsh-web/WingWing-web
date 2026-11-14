import { describe, expect, it } from 'vitest';
import { createMockPort, memoryStore } from '../mock/mockPort';
import { VIEW_ONLY_MESSAGE, viewAsPort } from './viewAs';

describe('👁 이 사람으로 보기', () => {
  it('그 사람 id로 보이고, 쓰기는 모두 막고, 읽기는 그대로', async () => {
    const base = createMockPort({ store: memoryStore() });
    const port = viewAsPort(base, { id: 'friend' });
    expect(await port.currentUserId()).toBe('friend');
    await expect(port.addAttempt({ quizId: 'q', solveId: 's', peeked: false, selectedChoice: 0, isCorrect: true, contentHash: 'h' })).rejects.toThrow(VIEW_ONLY_MESSAGE);
    await expect(port.addNote({ subjectId: 's', nodeId: 'n', markdown: 'x' })).rejects.toThrow(VIEW_ONLY_MESSAGE);
    await expect(port.saveRevision({ blockId: 'b', draft: { markdown: 'x', mediaKeys: [] }, source: 'user-edit', baseRevisionId: 'r' })).rejects.toThrow(VIEW_ONLY_MESSAGE);
    expect(() => port.reportPresence({ view: '홈' })).not.toThrow();
  });
});
