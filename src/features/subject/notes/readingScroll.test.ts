import { describe, expect, it } from 'vitest';
import { computeScrollTop, pickActiveUnit } from './readingScroll';

describe('pickActiveUnit', () => {
  const boxes = [
    { id: 'u1', top: 40, bottom: 440 },
    { id: 'u2', top: 460, bottom: 960 },
    { id: 'u3', top: 980, bottom: 1300 },
  ];

  it('returns the first unit when scrolled to the very top', () => {
    expect(pickActiveUnit(boxes, 0, 700, true)).toBe('u1');
  });

  it('keeps a tall unit active while scrolling inside it', () => {
    const scrolled = boxes.map((b) => ({ ...b, top: b.top - 250, bottom: b.bottom - 250 }));
    expect(pickActiveUnit(scrolled, 0, 700, false)).toBe('u1');
  });

  it('switches to the next unit once it crosses the top reference line', () => {
    const scrolled = boxes.map((b) => ({ ...b, top: b.top - 380, bottom: b.bottom - 380 }));
    // u1: -340..60, u2: 80..580, refY = 96 -> u2.top (80) <= 96
    expect(pickActiveUnit(scrolled, 0, 700, false)).toBe('u2');
  });

  it('switches back to the previous unit when scrolling up', () => {
    const scrolled = boxes.map((b) => ({ ...b, top: b.top - 320, bottom: b.bottom - 320 }));
    // u1: -280..120, u2: 140..640, refY = 96 -> u1 covers refY
    expect(pickActiveUnit(scrolled, 0, 700, false)).toBe('u1');
  });

  it('returns null when there are no unit boxes', () => {
    expect(pickActiveUnit([], 0, 700, false)).toBeNull();
  });
});

describe('computeScrollTop', () => {
  it('aligns element top with scroll-margin-top for start alignment', () => {
    expect(computeScrollTop(200, 520, 120, 100, 600, 16, 'start')).toBe(604);
  });

  it('centers element vertically inside scroll container for center alignment', () => {
    // target center = 560, box center = 400 -> delta = +160
    expect(computeScrollTop(100, 500, 120, 100, 600, 16, 'center')).toBe(260);
  });

  it('clamps scrollTop to zero', () => {
    expect(computeScrollTop(20, 50, 80, 100, 600, 16, 'start')).toBe(0);
  });
});
