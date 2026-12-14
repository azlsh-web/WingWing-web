import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const openSavedModel = vi.fn();
vi.mock('./tts/modelVoice', () => ({
  hasSavedModel: async () => true,
  modelSettled: async () => true,
  openSavedModel: () => openSavedModel(),
}));
const made = new Set<string>();
const prebuildOne = vi.fn(async (text: string) => { made.add(text); return true; });
vi.mock('./ttsAudio', () => ({
  dropPending: () => undefined,
  hasSpeech: async (text: string) => made.has(text),
  prebuildOne: (text: string) => prebuildOne(text),
}));
const { startPrebuild } = await import('./ttsPrebuild');
const lines = () => ['하나', '둘'].map((text) => ({ text, speaker: 'F1' }));

beforeEach(() => { vi.useFakeTimers(); openSavedModel.mockClear(); prebuildOne.mockClear(); made.clear(); });
afterEach(() => { vi.useRealTimers(); });

test('🎧 앞 분량이 다 남아 있으면 모델을 꺼내지 않는다', async () => {
  made.add('하나').add('둘');
  const stop = startPrebuild({ lines, anchor: () => 0 });
  await vi.advanceTimersByTimeAsync(30_000);
  stop();
  expect(openSavedModel).not.toHaveBeenCalled();
  expect(prebuildOne).not.toHaveBeenCalled();
});

test('🎧 없는 문장이 있으면 그때 한 번 꺼내고, 그 문장만 만든다', async () => {
  made.add('하나');
  const stop = startPrebuild({ lines, anchor: () => 0 });
  await vi.advanceTimersByTimeAsync(30_000);
  stop();
  expect(openSavedModel).toHaveBeenCalledTimes(1);
  expect(prebuildOne.mock.calls).toEqual([['둘']]);
});
