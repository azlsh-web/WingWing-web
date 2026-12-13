/**
 * ⚙️ 소리 칸 (2026-12-13): 보이는 칸 = 실제로 소리가 나는 칸, 이름은 한국어 표시 이름(파일 이름은 그대로),
 * 배경 음악은 화면 곡 위에 대결 곡을 잠깐 얹고 내려놓으면 돌아간다.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SOUNDS, type Slot } from './catalog';
import { LIVE_SFX, SHOWN_SLOTS, SLOT_NAMES, SOUND_NAMES, soundName } from './names';
import { claimBgm, getBgm, playSfx, setBgm, wantedBgm } from './audio';
import { setSoundPrefs } from './prefs';
import { SoundSettings } from './SoundSettings';

const slotOf = (key: string) => key.split('-')[1] as Slot;

describe('소리 이름', () => {
  it('후보마다 한국어 이름이 있고, 영어 글자가 없다 (파일 이름 · 원래 제목은 catalog에 그대로)', () => {
    expect(Object.keys(SOUND_NAMES).sort()).toEqual(SOUNDS.map((s) => s.key).sort());
    for (const s of SOUNDS) {
      const name = soundName(s.key);
      expect(name, s.key).toMatch(/[가-힣]/);
      expect(name, s.key).not.toMatch(/[A-Za-z]/);
    }
  });

  it('한 칸 안에서 이름이 겹치지 않는다 (예전엔 정답 칸에 Correct가 둘)', () => {
    for (const slot of SHOWN_SLOTS) {
      const names = SOUNDS.filter((s) => slotOf(s.key) === slot).map((s) => soundName(s.key));
      expect(names.length, slot).toBe(12);
      expect(new Set(names).size, slot).toBe(names.length);
    }
  });

  it('이름이 빠진 후보는 영어 제목 대신 칸 이름 + 번호', () => {
    expect(soundName('base-flip-9')).toBe('화면 넘김 9');
  });
});

describe('보이는 칸 = 소리가 나는 칸', () => {
  it('간식은 줄 곳이 없어 숨기고, 미리 받는 효과음도 실제로 나는 것만', () => {
    expect(SHOWN_SLOTS).not.toContain('snack');
    expect([...SHOWN_SLOTS]).toEqual(['read', 'solve', 'result', 'correct', 'wrong', 'flip', 'done']);
    expect([...LIVE_SFX]).toEqual(['correct', 'wrong', 'flip', 'done']);
  });

  it('켜면 칸 7개가 한국어 이름으로 보이고, 영어 파일 제목 · 옛 문구는 없다', () => {
    setSoundPrefs({ on: false });
    const off = renderToStaticMarkup(createElement(SoundSettings));
    expect(off).toContain('효과음과 배경 음악을 켜요');
    expect(off).not.toContain('칸별로 바꾸기');
    expect(off).not.toContain('<select');

    setSoundPrefs({ on: true });
    const on = renderToStaticMarkup(createElement(SoundSettings));
    expect(on.match(/<select/g)?.length).toBe(SHOWN_SLOTS.length);
    for (const slot of SHOWN_SLOTS) expect(on).toContain(`aria-label="${SLOT_NAMES[slot]} 소리"`);
    expect(on).not.toContain('간식');
    expect(on).toContain('배경 음악');
    expect(on).not.toContain('BGM');
    // 보이는 칸의 영어 제목은 화면에 한 글자도 나오지 않는다 (철자 틀린 Adenture 포함)
    for (const s of SOUNDS.filter((it) => (SHOWN_SLOTS as readonly Slot[]).includes(slotOf(it.key)))) {
      expect(on, s.key).not.toContain(`>${s.title}<`);
    }
    expect(on).not.toContain('Adenture');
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
