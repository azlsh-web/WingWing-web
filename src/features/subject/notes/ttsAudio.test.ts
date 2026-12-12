import { describe, expect, test, vi } from 'vitest';
import type { DataPort } from '../../../data/port';
import { speechUrl } from './ttsAudio';

const portWith = (speakNote: DataPort['speakNote']) => ({ speakNote } as unknown as DataPort);

describe('🎧 서버 목소리 기억', () => {
  test('같은 쌤 · 목소리 · 글은 서버에 한 번만 묻는다', async () => {
    const speak = vi.fn(async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }));
    const port = portWith(speak);
    const [a, b] = await Promise.all([speechUrl(port, '같은 글 1', 'ttak', null), speechUrl(port, '같은 글 1', 'ttak', null)]);
    expect(a).toBe(b);
    expect(speak).toHaveBeenCalledTimes(1);
    await speechUrl(port, '같은 글 1', 'yaya', null);
    await speechUrl(port, '같은 글 1', 'ttak', 'Charon');
    expect(speak).toHaveBeenCalledTimes(3);
    expect(speak).toHaveBeenLastCalledWith('같은 글 1', 'ttak', 'Charon');
  });
  test('실패한 것은 기억하지 않는다 — 다음에 다시 묻는다', async () => {
    const speak = vi.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue(new Blob([new Uint8Array([1])]));
    const port = portWith(speak);
    await expect(speechUrl(port, '실패 글', 'ttak', null)).rejects.toThrow();
    await expect(speechUrl(port, '실패 글', 'ttak', null)).resolves.toMatch(/^blob:/);
    expect(speak).toHaveBeenCalledTimes(2);
  });
});
