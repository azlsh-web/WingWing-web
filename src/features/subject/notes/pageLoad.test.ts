import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MissingFile, PageTimeout, failureKind, within } from './pageLoad';

describe('within: 출처 쪽을 끝없이 기다리지 않는다', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('시간 안에 끝나면 그 값', async () => {
    await expect(within(Promise.resolve(3), 1000)).resolves.toBe(3);
  });
  it('시간이 다 되면 PageTimeout', async () => {
    const p = within(new Promise<number>(() => {}), 1000);
    vi.advanceTimersByTime(1000);
    await expect(p).rejects.toBeInstanceOf(PageTimeout);
  });
  it('원본 받기가 깨지면 기다리지 않고 바로 실패', async () => {
    let fail: (e: Error) => void = () => {};
    const broken = new Promise<never>((_, no) => { fail = no; });
    const p = within(new Promise<number>(() => {}), 60_000, broken);
    fail(new Error('범위 요청 실패 500'));
    await expect(p).rejects.toThrow('범위 요청 실패 500');
  });
  it('끝난 뒤에는 타이머를 남기지 않는다', async () => {
    await within(Promise.resolve(1), 1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('failureKind: 원본이 없을 때만 다시 시도를 숨긴다', () => {
  it('원본 없음', () => expect(failureKind(new MissingFile())).toBe('missing'));
  it('시간 초과 · 네트워크는 다시 시도', () => {
    expect(failureKind(new PageTimeout())).toBe('error');
    expect(failureKind(new TypeError('Failed to fetch'))).toBe('error');
  });
});
