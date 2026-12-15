import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const openSavedModel = vi.fn();
let saved = true;
vi.mock('./tts/modelVoice', () => ({
  hasSavedModel: async () => saved,
  modelSettled: async () => true,
  openSavedModel: () => openSavedModel(),
}));
const made = new Set<string>();
const prebuildOne = vi.fn(async (text: string) => { made.add(text); return true; });
/** Storage에 미리 만든 문장 — 받으면 기기에 남는다(made) */
const remote = new Set<string>();
const fetched = vi.fn();
vi.mock('./tts/remoteAudio', () => ({ remoteOn: async () => remote.size > 0 }));
vi.mock('./ttsAudio', () => ({
  dropPending: () => undefined,
  fetchRemoteOne: async (text: string) => { if (made.has(text) || !remote.has(text)) return false; fetched(text); made.add(text); return true; },
  hasSpeech: async (text: string) => made.has(text),
  prebuildOne: (text: string) => prebuildOne(text),
}));
const { startPrebuild } = await import('./ttsPrebuild');
const lines = () => ['하나', '둘'].map((text) => ({ text, speaker: 'F1' }));

beforeEach(() => { vi.useFakeTimers(); openSavedModel.mockClear(); prebuildOne.mockClear(); fetched.mockClear(); made.clear(); remote.clear(); saved = true; });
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

test('🎧 모델이 없는 학생도 미리 만든 소리는 받아 두고, 없는 문장은 만들지 않는다', async () => {
  saved = false;
  remote.add('하나');
  const stop = startPrebuild({ lines, anchor: () => 0 });
  await vi.advanceTimersByTimeAsync(30_000);
  stop();
  expect(fetched.mock.calls).toEqual([['하나']]);
  expect(openSavedModel).not.toHaveBeenCalled();
  expect(prebuildOne).not.toHaveBeenCalled();
});

test('🎧 모델도 미리 만든 소리도 없으면 아무것도 하지 않는다', async () => {
  saved = false;
  const stop = startPrebuild({ lines, anchor: () => 0 });
  await vi.advanceTimersByTimeAsync(30_000);
  stop();
  expect(fetched).not.toHaveBeenCalled();
  expect(openSavedModel).not.toHaveBeenCalled();
});
