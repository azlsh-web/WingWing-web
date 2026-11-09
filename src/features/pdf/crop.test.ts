import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/payloads/upsert-skeleton/valid-01-merge.json';
import { resolveCrop } from './crop';

describe('resolveCrop', () => {
  it('fixture의 figures는 그대로 자른다', () => {
    for (const f of fixture.figures) {
      const r = resolveCrop(f, 30);
      expect(r.usedFullPage).toBe(false);
      expect(r.bbox).toEqual(f.bbox);
      expect(r.page).toBe(f.page);
    }
  });
  it('bbox가 없으면 페이지 전체 + 경고', () => {
    const r = resolveCrop({ key: 'a', page: 3, caption: '' }, 30);
    expect(r).toMatchObject({ page: 3, bbox: null, usedFullPage: true });
    expect(r.warning).toBeTruthy();
  });
  it('bbox가 이상하면 페이지 전체', () => {
    expect(resolveCrop({ key: 'a', page: 3, caption: '', bbox: { x: 100, y: 200, w: 300, h: 100 } }, 30).usedFullPage).toBe(true);
  });
  it('거의 전체를 덮는 bbox는 대체가 아니라 그냥 전체', () => {
    expect(resolveCrop({ key: 'a', page: 3, caption: '', bbox: { x: 0, y: 0, w: 1, h: 1 } }, 30)).toMatchObject({ bbox: null, usedFullPage: false });
  });
  it('없는 쪽은 범위 안으로 당기고 경고', () => {
    const r = resolveCrop({ key: 'a', page: 41, caption: '', bbox: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } }, 30);
    expect(r).toMatchObject({ page: 30, bbox: null, usedFullPage: true });
    expect(r.warning).toContain('41쪽');
    expect(resolveCrop({ key: 'a', page: 0, caption: '' }, 30).page).toBe(1);
  });
});
