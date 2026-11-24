/** ⚙️ 설정 안의 소리 칸: 효과음·BGM 크기 슬라이드 바(0이면 끔) + 칸별로 바꾸기(같은 칸 후보 12개). 이 기기에만 기억한다. */
import { useState } from 'react';
import { Play, Square } from 'lucide-react';
import { BGM_SLOTS, SFX_SLOTS, SOUND_SETS, SOUNDS, type Slot, type SoundSet } from './catalog';
import { getSoundSet, playSfx, soundKeyFor, stopPreview, togglePreview, usePreviewKey } from './audio';
import { setSoundPrefs, SOUND_ENABLED, useSoundPrefs } from './prefs';
import './SoundSettings.css';

const SET_NAME: Record<SoundSet, string> = { base: '기본', ttak: '딱쌤', dajeong: '다정쌤', yaya: '야야쌤' };
const SLOT_NAME: Record<Slot, string> = {
  read: '읽기', solve: '풀기', result: '결과', correct: '정답', wrong: '오답', snack: '간식', flip: '넘김', done: '완료',
};
const byKey = new Map(SOUNDS.map((s) => [s.key, s]));

function Volume({ label, hint, value, onChange, onDone }: { label: string; hint: string; value: number; onChange: (v: number) => void; onDone?: () => void }) {
  const id = `snd-${label}`;
  return (
    <div className="snd-vol">
      <label htmlFor={id} className="set-label">{label} <small className="muted">{hint}</small></label>
      <input id={id} type="range" min={0} max={100} step={5} value={Math.round(value * 100)}
        aria-valuetext={value === 0 ? '끔' : `${Math.round(value * 100)}%`}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onDone} onKeyUp={onDone} />
    </div>
  );
}

function SlotRow({ slot }: { slot: Slot }) {
  const p = useSoundPrefs();
  const playing = usePreviewKey();
  const key = soundKeyFor(slot);
  const chosen = p.swap[slot] ?? '';
  const pick = (k: string) => {
    const swap = { ...p.swap };
    if (k) swap[slot] = k; else delete swap[slot];
    setSoundPrefs({ swap });
    if (k) togglePreview(k);
  };
  return (
    <div className="snd-slot">
      <span className="snd-slot-name">{SLOT_NAME[slot]}</span>
      <select aria-label={`${SLOT_NAME[slot]} 소리`} value={chosen} onChange={(e) => pick(e.target.value)}>
        {/* 안 바꾼 칸은 지금 펫쌤 세트의 곡 이름을 그대로 — '펫쌤 따라'를 8번 되풀이하지 않게 */}
        <option value="">{byKey.get(soundKeyFor(slot, getSoundSet(), {}))?.title}</option>
        {SOUND_SETS.map((s) => (
          <optgroup key={s} label={SET_NAME[s]}>
            {[1, 2, 3].map((n) => { const it = byKey.get(`${s}-${slot}-${n}`); return it && <option key={it.key} value={it.key}>{it.title}</option>; })}
          </optgroup>
        ))}
      </select>
      <button className="snd-play" onClick={() => togglePreview(key)}
        aria-label={`${SLOT_NAME[slot]} ${playing === key ? '멈추기' : '듣기'}`} title={byKey.get(key)?.title}>
        {playing === key ? <Square size={14} aria-hidden /> : <Play size={14} aria-hidden />}
      </button>
    </div>
  );
}

export function SoundSettings() {
  const p = useSoundPrefs();
  const [open, setOpen] = useState(false);
  if (!SOUND_ENABLED) return null;
  // 설정에 버튼이 너무 많아지지 않게, 소리는 한 줄로 접어 두고 누르면 전부 펼친다 (사용자 2026-11-25)
  return <>
    <button className="set-help snd-more" aria-expanded={open} onClick={() => { if (open) stopPreview(); setOpen(!open); }}>
      <span><strong>🔊 소리</strong><small>효과음 · BGM 크기, 칸별로 바꾸기 · 이 기기만</small></span>
    </button>
    {open && <>
      {/* 놓는 순간 그 크기로 한 번 들려 준다 */}
      <Volume label="효과음" hint="맞히거나 틀리거나 간식을 줄 때" value={p.sfx} onChange={(v) => setSoundPrefs({ sfx: v })} onDone={() => playSfx('correct')} />
      <Volume label="BGM" hint="읽기 · 풀기 · 결과 곡이 달라요" value={p.bgm} onChange={(v) => setSoundPrefs({ bgm: v })} />
      <div className="snd-slots">
        {[...BGM_SLOTS, ...SFX_SLOTS].map((s) => <SlotRow key={s} slot={s} />)}
      </div>
    </>}
  </>;
}
