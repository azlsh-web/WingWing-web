/** ⚙️ 설정 안의 소리 칸: 효과음·BGM 크기 슬라이드 바(0이면 끔) + 칸별로 바꾸기(칸마다 그 칸 후보 12개, 칸끼리 섞지 않음). 이 기기에만 기억한다. */
import { useState } from 'react';
import { Play, Square } from 'lucide-react';
import { BGM_SLOTS, SFX_SLOTS, SOUNDS, type Slot, type SoundItem } from './catalog';
import { getSoundSet, playSfx, soundKeyFor, stopPreview, togglePreview, usePreviewKey } from './audio';
import { setSoundPrefs, SOUND_ENABLED, useSoundPrefs } from './prefs';
import { OnOff } from '../../../ui';
import './SoundSettings.css';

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

/** 칸마다 그 칸의 후보만 (읽기는 읽기 곡 12개, 정답은 정답 소리 12개 — 8칸은 서로 섞지 않는다).
 * 쌤은 위에서 이미 골랐으니 쌤별로 묶지 않고 한 목록으로 (사용자 2026-11-25) */
const CHOICES = Object.fromEntries([...BGM_SLOTS, ...SFX_SLOTS].map((slot) => [slot,
  SOUNDS.filter((it) => it.key.includes(`-${slot}-`)).sort((a, b) => a.title.localeCompare(b.title))])) as Record<Slot, SoundItem[]>;

function SlotRow({ slot }: { slot: Slot }) {
  const p = useSoundPrefs();
  const playing = usePreviewKey();
  const key = soundKeyFor(slot);
  const pick = (k: string) => {
    const swap = { ...p.swap };
    // 지금 쌤의 기본 곡을 다시 고르면 바꾼 기록을 지운다 — 쌤을 바꾸면 그 쌤 곡을 따라가게
    if (k === soundKeyFor(slot, getSoundSet(), {})) delete swap[slot]; else swap[slot] = k;
    setSoundPrefs({ swap });
    togglePreview(k);
  };
  return (
    <div className="snd-slot">
      <span className="snd-slot-name">{SLOT_NAME[slot]}</span>
      <select aria-label={`${SLOT_NAME[slot]} 소리`} value={key} onChange={(e) => pick(e.target.value)}>
        {CHOICES[slot].map((it) => <option key={it.key} value={it.key}>{it.title}</option>)}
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
    {/* 켜고 끄기는 같은 줄 오른쪽 [ON | OFF]로 — 설정 줄 수를 늘리지 않는다. 글자 쪽을 누르면 크기·칸별 바꾸기가 펼쳐진다 */}
    <div className="snd-head">
      <button className="set-help snd-more" aria-expanded={open} onClick={() => { if (open) stopPreview(); setOpen(!open); }}>
        <span><strong>🔊 소리</strong><small>크기 · 칸별로 바꾸기 · 이 기기만</small></span>
      </button>
      <OnOff label="소리" on={p.on} onChange={(on) => { setSoundPrefs({ on }); if (on) playSfx('correct'); }} />
    </div>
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
