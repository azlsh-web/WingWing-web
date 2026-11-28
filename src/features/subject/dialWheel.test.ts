import { describe, expect, it } from 'vitest';
import { WHEEL_PX_PER_STEP, dragRot, keyTop, rubberBand, snapTop, toggleFormat, wheelAngle, wheelScale } from './dialWheel';

describe('바퀴 각도', () => {
  it('맨 위 칸은 -90°, 오른쪽 칸일수록 각도가 커진다', () => {
    expect(wheelAngle(0, 0)).toBe(-90);
    expect(wheelAngle(1, 0)).toBe(-68);
    expect(wheelAngle(3, 0)).toBe(-24);
    expect(wheelAngle(0, 3)).toBe(-156);
  });
  it('넷이면 어디서 멈춰도 모든 칸이 반원(-180° ~ 0°) 위에 있다', () => {
    for (let rot = 0; rot <= 3; rot += 0.25) {
      for (let i = 0; i < 4; i++) {
        const a = wheelAngle(i, rot);
        // 아래 막대에 닿지 않게 수평에서 20° 넘게 떠 있다
        expect(a).toBeGreaterThan(-160);
        expect(a).toBeLessThan(-20);
      }
    }
  });
  it('맨 위에서 멀수록 작아지되 0.85 아래로는 안 간다', () => {
    expect(wheelScale(2, 2)).toBe(1);
    expect(wheelScale(0, 1)).toBeCloseTo(0.95);
    expect(wheelScale(0, 3)).toBeCloseTo(0.85);
  });
});

describe('끌기와 멈추기', () => {
  it('왼쪽으로 한 칸만큼 밀면 오른쪽 칸이 맨 위로', () => {
    expect(dragRot(0, -WHEEL_PX_PER_STEP, 4)).toBeCloseTo(1);
    expect(dragRot(2, WHEEL_PX_PER_STEP * 2, 4)).toBeCloseTo(0);
  });
  it('끝을 넘기면 고무줄처럼 덜 따라온다', () => {
    expect(rubberBand(-1, 4)).toBeCloseTo(-0.3);
    expect(rubberBand(4, 4)).toBeCloseTo(3.3);
    expect(rubberBand(1.5, 4)).toBe(1.5);
  });
  it('천천히 놓으면 가장 가까운 칸', () => {
    expect(snapTop(1.4, 0, 4)).toBe(1);
    expect(snapTop(1.6, 0, 4)).toBe(2);
  });
  it('튕기면 한 칸까지만 더 간다(관성 짧게), 끝을 넘지 않는다', () => {
    expect(snapTop(1.2, -5000, 4)).toBe(2);
    expect(snapTop(1.2, 5000, 4)).toBe(0);
    expect(snapTop(2.9, -5000, 4)).toBe(3);
    expect(snapTop(-0.3, 5000, 4)).toBe(0);
  });
  it('← / → 로 한 칸, 끝에서 멈춤', () => {
    expect(keyTop(1, 'ArrowRight', 4)).toBe(2);
    expect(keyTop(0, 'ArrowLeft', 4)).toBe(0);
    expect(keyTop(3, 'ArrowRight', 4)).toBe(3);
    expect(keyTop(1, 'Enter', 4)).toBeNull();
  });
});

describe('📒 유형 토글', () => {
  it('누를 때마다 켜고 끈다', () => {
    expect(toggleFormat([], 'ox')).toEqual(['ox']);
    expect(toggleFormat(['ox'], 'mc5')).toEqual(['ox', 'mc5']);
    expect(toggleFormat(['ox', 'mc5'], 'ox')).toEqual(['mc5']);
  });
  it('순서는 늘 OX · 3지 · 5지', () => {
    expect(toggleFormat(['mc5'], 'ox')).toEqual(['ox', 'mc5']);
  });
  it('셋을 다 켜면 모두(빈 목록)로 합친다', () => {
    expect(toggleFormat(['ox', 'mc3'], 'mc5')).toEqual([]);
  });
  it('모두를 누르면 빈 목록', () => {
    expect(toggleFormat(['ox', 'mc3'], 'all')).toEqual([]);
  });
});
