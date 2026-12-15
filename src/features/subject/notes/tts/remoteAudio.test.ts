import { afterEach, describe, expect, it, vi } from 'vitest';

const KEY = 'a'.repeat(16) + 'b'.repeat(48);
async function fresh(files: Record<string, unknown>, playable = true) {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
  vi.stubGlobal('Audio', class { canPlayType() { return playable ? 'probably' : ''; } });
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    const name = url.split('/tts/')[1]!;
    const body = files[name];
    if (body === undefined) return new Response('', { status: 404 });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body));
  });
  return { m: await import('./remoteAudio'), asked };
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('🎧 Storage에 미리 만든 쌤 목소리', () => {
  it('목록에 있는 문장은 받아 온다', async () => {
    const { m, asked } = await fresh({ 'bio.json': { keys: [KEY.slice(0, 16)] }, [`${KEY}.ogg`]: 'OggS…' });
    expect(await m.remoteFor('bio')).toBe(true);
    expect(await m.remoteHas(KEY)).toBe(true);
    const blob = await m.getRemote(KEY);
    expect(blob?.type).toContain('opus');
    expect(asked).toEqual(['https://x.supabase.co/storage/v1/object/public/sounds/tts/bio.json', `https://x.supabase.co/storage/v1/object/public/sounds/tts/${KEY}.ogg`]);
  });

  it('목록이 없는 과목은 문장마다 묻지 않는다', async () => {
    const { m, asked } = await fresh({});
    expect(await m.remoteFor('other')).toBe(false);
    expect(await m.getRemote(KEY)).toBeNull();
    expect(asked).toHaveLength(1); // 목록 한 번만
  });

  it('목록에 없는 문장(고친 글 · 다른 목소리)은 받지 않는다', async () => {
    const { m, asked } = await fresh({ 'bio.json': { keys: ['c'.repeat(16)] } });
    await m.remoteFor('bio');
    expect(await m.getRemote(KEY)).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it('Ogg Opus를 못 트는 브라우저는 쓰지 않는다', async () => {
    const { m, asked } = await fresh({ 'bio.json': { keys: [KEY.slice(0, 16)] } }, false);
    expect(await m.remoteFor('bio')).toBe(false);
    expect(asked).toHaveLength(0);
  });

  it('목록 모양이 틀리면 빈 목록', async () => {
    const { m } = await fresh({});
    expect(m.parseList({ keys: ['short', 1, 'd'.repeat(16)] }).size).toBe(1);
    expect(m.parseList(null).size).toBe(0);
  });
});
