import { describe, expect, it } from 'vitest';
import { PLANS, PLAN_ORDER, PASS_DAYS } from '../../../server/src/config/plans';
import { MAX_QUESTION as SERVER_MAX_QUESTION } from '../../../server/src/config/ask';
import { createMockPort, memoryStore } from './mockPort';
import { BILLING_KEY, MAX_QUESTION, MOCK_PASS_DAYS, MOCK_PLANS, settle } from './billing';
import { SEED_SUBJECT_ID } from './seed';

describe('mock 요금제 (서버 없이 화면을 볼 때의 사본)', () => {
  it('숫자가 서버의 요금제 표와 같다 — 기준은 server/src/config/plans.ts 한 곳', () => {
    expect(MOCK_PLANS).toEqual(PLAN_ORDER.map((id) => PLANS[id]));
    expect(MOCK_PASS_DAYS).toBe(PASS_DAYS);
    expect(MAX_QUESTION).toBe(SERVER_MAX_QUESTION);
  });

  it('끝난 이용권은 무료로, 날이 바뀌면 횟수는 0으로', () => {
    const now = '2026-12-11T03:00:00.000Z';
    expect(settle(undefined, now)).toEqual({ plan: 'free', endsAt: null, day: '2026-12-11', used: 0 });
    expect(settle({ plan: 'pro', endsAt: '2026-12-20T00:00:00.000Z', day: '2026-12-11', used: 4 }, now)).toMatchObject({ plan: 'pro', used: 4 });
    expect(settle({ plan: 'pro', endsAt: '2026-12-11T02:59:59.000Z', day: '2026-12-10', used: 4 }, now)).toEqual({ plan: 'free', endsAt: null, day: '2026-12-11', used: 0 });
    // 한국 시간 자정이 하루의 경계 (UTC 15시)
    expect(settle(undefined, '2026-12-11T15:00:00.000Z').day).toBe('2026-12-12');
  });
});

describe('mock AI에게 물어보기 (가짜 답)', () => {
  const setup = async () => {
    const store = memoryStore();
    const port = createMockPort({ store, answerDelayMs: 0, now: () => '2026-12-11T03:00:00.000Z' });
    const snap = await port.getSnapshot(SEED_SUBJECT_ID);
    // 씨앗 데이터에 아직 풀이 기록이 없는 문제
    const quiz = snap.quizzes.find((q) => !q.retired && q.format !== 'short' && !snap.attempts.some((a) => a.quizId === q.id))!;
    const solve = () => port.addAttempt({ quizId: quiz.id, solveId: crypto.randomUUID(), selectedChoice: 0, isCorrect: false, peeked: false, contentHash: quiz.contentHash });
    return { store, port, quiz, solve };
  };

  it('답을 확인하기 전에는 물을 수 없다 (서버와 같은 규칙)', async () => {
    const { port, quiz } = await setup();
    await expect(port.askQuiz(quiz.id, '왜요?', () => undefined)).rejects.toThrow('답을 확인한 뒤에');
  });

  it('답이 조각으로 흘러오고 횟수가 하나 준다', async () => {
    const { port, quiz, solve } = await setup();
    await solve();
    const pieces: string[] = [];
    const done = await port.askQuiz(quiz.id, '왜 틀렸나요?', (t) => pieces.push(t));
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join('')).toContain('가짜 답');
    // 씨앗 문제는 이어진 글이 없는 옛 문제 → 그 단원의 개념 글이 근거
    expect(done).toMatchObject({ remaining: 4, limit: 5, grounded: true });
    expect(done.sourceBlockIds.length).toBeGreaterThan(0);
    expect((await port.getBilling()).ai).toEqual({ ready: true, usedToday: 1, limit: 5 });
  });

  it('질문에 "실패"가 있으면 실패 화면을 볼 수 있게 던지고, 횟수는 깎지 않는다', async () => {
    const { port, quiz, solve } = await setup();
    await solve();
    await expect(port.askQuiz(quiz.id, '실패해 봐', () => undefined)).rejects.toThrow('지금은 답을 받지 못했어요');
    expect((await port.getBilling()).ai.usedToday).toBe(0);
  });

  it('하루 한도를 다 쓰면 막는다 · 빈 질문과 긴 질문도', async () => {
    const { store, port, quiz, solve } = await setup();
    await solve();
    await expect(port.askQuiz(quiz.id, '  ', () => undefined)).rejects.toThrow('질문을 적어 주세요');
    await expect(port.askQuiz(quiz.id, '가'.repeat(301), () => undefined)).rejects.toThrow('300자');
    await store.set(BILLING_KEY, { plan: 'free', endsAt: null, day: '2026-12-11', used: 5 });
    await expect(port.askQuiz(quiz.id, '한 번 더', () => undefined)).rejects.toThrow('다 썼어요');
  });
});
