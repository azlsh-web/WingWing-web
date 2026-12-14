import { beforeEach, describe, expect, test, vi } from 'vitest';

const speakWithModel = vi.fn<(text: string, voice: string, opts?: { low?: boolean }) => Promise<Blob>>();
const bumpQueued = vi.fn<(tag: string, first?: boolean) => void>();
const dropQueued = vi.fn<() => string[]>(() => []);
vi.mock('./tts/modelVoice', () => ({
  speakWithModel: (text: string, voice: string, opts?: { low?: boolean }) => speakWithModel(text, voice, opts?.low ? { low: true } : undefined),
  bumpQueued: (tag: string, first?: boolean) => bumpQueued(tag, first),
  dropQueued: () => dropQueued(),
}));
// 기기 저장소 흉내: 열쇠 = 목소리|글
const saved = new Map<string, Blob>();
const putAudio = vi.fn(async (k: string, b: Blob) => { saved.set(k, b); });
vi.mock('./tts/audioStore', () => ({
  audioKey: async (speaker: string, text: string) => `${speaker}|${text}`,
  getAudio: async (k: string) => saved.get(k) ?? null,
  hasAudio: async (k: string) => saved.has(k),
  putAudio: (k: string, b: Blob) => putAudio(k, b),
}));
const { dropPending, prebuildOne, speechUrl, untilPlayable } = await import('./ttsAudio');
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('🎧 쌤 목소리 기억', () => {
  beforeEach(() => { speakWithModel.mockReset(); bumpQueued.mockReset(); });
  test('같은 목소리 · 글은 모델을 한 번만 돌린다', async () => {
    speakWithModel.mockResolvedValue(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }));
    const [a, b] = await Promise.all([speechUrl('같은 글 1', 'F3'), speechUrl('같은 글 1', 'F3')]);
    expect(a).toBe(b);
    expect(speakWithModel).toHaveBeenCalledTimes(1);
    await speechUrl('같은 글 1', 'M1');
    expect(speakWithModel).toHaveBeenCalledTimes(2);
    expect(speakWithModel).toHaveBeenLastCalledWith('같은 글 1', 'M1', undefined);
  });
  test('지금 읽을 문장(first)이 이미 미리 맡겨져 있으면 다시 만들지 않고 줄 앞으로 당긴다', async () => {
    speakWithModel.mockReturnValue(new Promise(() => undefined)); // 아직 만드는 중
    void speechUrl('미리 맡긴 글', 'F5');
    void speechUrl('미리 맡긴 글', 'F5', true);
    await tick();
    expect(speakWithModel).toHaveBeenCalledTimes(1);
    expect(bumpQueued).toHaveBeenCalledWith('F5|미리 맡긴 글', undefined);
  });
  test('건너뛰면 버린 문장은 기억에서도 지운다 — 다시 들으면 새로 만든다', async () => {
    speakWithModel.mockReturnValue(new Promise(() => undefined));
    void speechUrl('버릴 글', 'M1');
    dropQueued.mockReturnValueOnce(['M1|버릴 글']);
    dropPending();
    void speechUrl('버릴 글', 'M1');
    await tick();
    expect(speakWithModel).toHaveBeenCalledTimes(2);
  });
  test('만든 소리는 기기에 남기고, 다음 화면(기억이 빈 뒤)에서는 모델 없이 남긴 것을 튼다', async () => {
    speakWithModel.mockResolvedValue(new Blob([new Uint8Array([7])], { type: 'audio/wav' }));
    await speechUrl('남길 글', 'F1');
    await tick();
    expect(saved.has('F1|남길 글')).toBe(true);
    speakWithModel.mockReset();
    saved.set('M2|이미 남긴 글', new Blob([new Uint8Array([9])]));
    await expect(speechUrl('이미 남긴 글', 'M2')).resolves.toMatch(/^blob:/);
    expect(speakWithModel).not.toHaveBeenCalled();
  });
  test('미리 만들기: 줄 맨 뒤(low)로 맡기고, 이미 남긴 문장은 다시 만들지 않는다', async () => {
    speakWithModel.mockResolvedValue(new Blob([new Uint8Array([1])]));
    await expect(prebuildOne('미리 글', 'F3')).resolves.toBe(true);
    expect(speakWithModel).toHaveBeenLastCalledWith('미리 글', 'F3', { low: true });
    await tick();
    await expect(prebuildOne('미리 글', 'F3')).resolves.toBe(false);
    expect(speakWithModel).toHaveBeenCalledTimes(1);
  });
  test('미리 만드는 중인 문장을 들으려 하면 새로 맡기지 않고 그 일을 듣기 몫으로 올린다', async () => {
    let done!: (b: Blob) => void;
    speakWithModel.mockReturnValueOnce(new Promise((r) => { done = r; }));
    const pre = prebuildOne('겹친 글', 'F4');
    await tick();
    const url = speechUrl('겹친 글', 'F4', true);
    expect(bumpQueued).toHaveBeenCalledWith('F4|겹친 글', true);
    done(new Blob([new Uint8Array([2])]));
    await expect(url).resolves.toMatch(/^blob:/);
    await pre;
    expect(speakWithModel).toHaveBeenCalledTimes(1);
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

describe('🎧 모델을 꺼내는 중의 재생 순서', () => {
  test('남긴 소리가 있으면 모델을 기다리지 않고, 없을 때만 기다린다', async () => {
    saved.set('F1|남아 있는 문장', new Blob([new Uint8Array([1])]));
    const wait = vi.fn(async () => true);
    await untilPlayable('남아 있는 문장', 'F1', wait);
    expect(wait).not.toHaveBeenCalled();
    await untilPlayable('처음 보는 문장', 'F1', wait);
    expect(wait).toHaveBeenCalledTimes(1);
  });
});
