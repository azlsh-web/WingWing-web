import { beforeEach, describe, expect, test, vi } from 'vitest';

const speakWithModel = vi.fn<(text: string, voice: string) => Promise<Blob>>();
vi.mock('./tts/modelVoice', () => ({ speakWithModel: (text: string, voice: string) => speakWithModel(text, voice) }));
const { speechUrl } = await import('./ttsAudio');

describe('🎧 쌤 목소리 기억', () => {
  beforeEach(() => speakWithModel.mockReset());
  test('같은 목소리 · 글은 모델을 한 번만 돌린다', async () => {
    speakWithModel.mockResolvedValue(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }));
    const [a, b] = await Promise.all([speechUrl('같은 글 1', 'F3'), speechUrl('같은 글 1', 'F3')]);
    expect(a).toBe(b);
    expect(speakWithModel).toHaveBeenCalledTimes(1);
    await speechUrl('같은 글 1', 'M1');
    expect(speakWithModel).toHaveBeenCalledTimes(2);
    expect(speakWithModel).toHaveBeenLastCalledWith('같은 글 1', 'M1');
  });
  test('못 만든 것(모델 받는 중 포함)은 기억하지 않는다 — 다음에 다시 만든다', async () => {
    speakWithModel.mockRejectedValueOnce(new Error('준비 안 됨')).mockResolvedValue(new Blob([new Uint8Array([1])]));
    await expect(speechUrl('실패 글', 'F3')).rejects.toThrow();
    await expect(speechUrl('실패 글', 'F3')).resolves.toMatch(/^blob:/);
    expect(speakWithModel).toHaveBeenCalledTimes(2);
  });
});

test('⚙️ 받기가 받는 목소리 파일 = 고를 수 있는 목소리 + 쌤 기본 목소리 (빠지면 그 목소리만 기기 목소리로 나온다)', async () => {
  const { SPEAKERS, TEACHER_SPEAKER } = await import('./ttsVoices');
  const { VOICE_STYLES } = await import('./tts/protocol');
  expect(SPEAKERS.map((s) => s.id)).toEqual([...VOICE_STYLES]);
  for (const id of Object.values(TEACHER_SPEAKER)) expect(VOICE_STYLES).toContain(id);
});
