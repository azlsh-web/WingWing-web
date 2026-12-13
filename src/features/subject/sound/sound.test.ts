/**
 * ⚙️ 소리 칸 (2026-12-13): 보이는 칸 = 실제로 소리가 나는 칸,
 * 배경 음악은 화면 곡 위에 대결 곡을 잠깐 얹고 내려놓으면 돌아간다.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LIVE_SFX, SHOWN_SLOTS } from './names';
import { claimBgm, getBgm, playSfx, setBgm, wantedBgm } from './audio';
import { setSoundPrefs } from './prefs';
import { SoundSettings } from './SoundSettings';

describe('보이는 칸 = 소리가 나는 칸', () => {
  it('간식은 줄 곳이 없어 숨기고, 미리 받는 효과음도 실제로 나는 것만', () => {
    expect(SHOWN_SLOTS).not.toContain('snack');
    expect([...SHOWN_SLOTS]).toEqual(['read', 'solve', 'result', 'correct', 'wrong', 'flip', 'done']);
    expect([...LIVE_SFX]).toEqual(['correct', 'wrong', 'flip', 'done']);
  });

  it('켜면 칸 7개가 보이고 간식 칸은 없다', () => {
    setSoundPrefs({ on: true });
    const on = renderToStaticMarkup(createElement(SoundSettings));
    expect(on.match(/<select/g)?.length).toBe(SHOWN_SLOTS.length);
    expect(on).not.toContain('aria-label="간식 소리"');
    setSoundPrefs({ on: false });
  });
});

describe('배경 음악 얹기', () => {
  it('화면 곡 위에 대결 곡을 얹고, 내려놓으면 아래 곡으로 돌아간다', () => {
    setBgm('read');
    expect(wantedBgm()).toBe('read');
    const solve = claimBgm('solve');
    expect(wantedBgm()).toBe('solve');
    const result = claimBgm('result');
    expect(wantedBgm()).toBe('result');
    // 얹은 곡은 화면 곡을 바꾸지 않는다
    expect(getBgm()).toBe('read');
    result();
    expect(wantedBgm()).toBe('solve');
    // 아래에서 화면 곡이 바뀌어도(문제집을 염) 얹은 곡이 이긴다
    setBgm('solve');
    solve();
    solve(); // 두 번 내려놓아도 괜찮다
    expect(wantedBgm()).toBe('solve');
    setBgm(null);
    expect(wantedBgm()).toBeNull();
  });

  it('효과음을 낼 수 없으면 false — 대결은 그때 합성음으로 대신한다', () => {
    setSoundPrefs({ on: false });
    expect(playSfx('done')).toBe(false);
    // 켜도 소리 파일 주소가 없는 환경(테스트)에서는 못 낸다
    setSoundPrefs({ on: true });
    expect(playSfx('done')).toBe(false);
    setSoundPrefs({ on: false });
  });
});
