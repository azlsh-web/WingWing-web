import { afterEach, describe, expect, it, vi } from 'vitest';

/** noteStore는 불러올 때 저장소를 한 번 읽는다 — 저장된 값을 바꿔 끼우고 새로 불러와 본다 */
async function loadWith(stored: string | null) {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: () => stored, setItem: () => {}, removeItem: () => {} });
  return import('./noteStore');
}

describe('포스트잇 화면 상태 — 저장된 값을 믿지 않는다', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('null · 배열 · 글자 · 깨진 값이면 빈 상태로 시작한다 (예전엔 null이면 과목 화면이 죽었다)', async () => {
    for (const bad of ['null', '[1,2]', '"x"', '{', '123']) {
      const store = await loadWith(bad);
      expect(store.getNoteUi()).toEqual({});
      expect(() => store.setNoteUi('a', { open: true })).not.toThrow();
    }
  });

  it('맞는 값은 그대로 읽는다', async () => {
    const store = await loadWith(JSON.stringify({ a: { open: true, place: { node: 'n1', x: 0.2, y: 0.4 } }, b: { position: { x: 10, y: 20, unit: 'px' }, dx: 3 } }));
    expect(store.getNoteUi()).toEqual({ a: { open: true, place: { node: 'n1', x: 0.2, y: 0.4 } }, b: { position: { x: 10, y: 20, unit: 'px' }, dx: 3 } });
  });

  it('칸 하나가 이상하면 그 칸만 버리고 나머지는 살린다', async () => {
    const store = await loadWith(JSON.stringify({ a: { open: true, place: { node: 'n1', x: '왼쪽', y: 0.4 }, dx: 'x' }, b: 7, c: { open: false } }));
    const ui = store.getNoteUi();
    expect(ui.a?.open).toBe(true);
    expect(ui.a?.place).toBeUndefined();
    expect(ui.a?.dx).toBeUndefined();
    expect(ui.b?.open).toBeUndefined(); // 객체가 아닌 한 장 = 빈 상태
    expect(ui.c).toMatchObject({ open: false });
  });
});
