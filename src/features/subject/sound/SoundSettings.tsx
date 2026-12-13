/** ⚙️ 설정 안의 소리 칸: 효과음·배경 음악 크기 슬라이드 바(0이면 끔) + 순간마다 곡 고르기(칸마다 그 칸 후보 12개, 칸끼리 섞지 않음). 이 기기에만 기억한다.
 * 칸은 실제로 소리가 나는 것만 보인다(names.ts SHOWN_SLOTS), 이름은 한국어 표시 이름(파일 이름 · 원래 제목은 그대로) */
import { useId } from 'react';
import { Play, Square } from 'lucide-react';
import { SOUNDS, type Slot, type SoundItem } from './catalog';
import { getSoundSet, playSfx, soundKeyFor, stopPreview, togglePreview, usePreviewKey } from './audio';
import { SHOWN_SLOTS, SLOT_NAMES, soundName } from './names';
import { setSoundPrefs, SOUND_ENABLED, useSoundPrefs } from './prefs';
import { OnOff } from '../../../ui';
import './SoundSettings.css';

function Volume({ label, hint, value, onChange, onDone }: { label: string; hint: string; value: number; onChange: (v: number) => void; onDone?: () => void }) {
  const id = useId(); // 이름에 띄어쓰기가 있어도(배경 음악) 이름표와 슬라이드 바를 잇게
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

/** 칸마다 그 칸의 후보만 (읽기는 읽기 곡 12개, 정답은 정답 소리 12개 — 칸끼리 섞지 않는다).
 * 쌤은 위에서 이미 골랐으니 쌤별로 묶지 않고 한 목록으로 (사용자 2026-11-25), 한국어 이름 가나다순 */
const CHOICES = Object.fromEntries(SHOWN_SLOTS.map((slot) => [slot,
  SOUNDS.filter((it) => it.key.includes(`-${slot}-`)).sort((a, b) => soundName(a.key).localeCompare(soundName(b.key), 'ko'))])) as Record<Slot, SoundItem[]>;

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
      <span className="snd-slot-name">{SLOT_NAMES[slot]}</span>
      <select aria-label={`${SLOT_NAMES[slot]} 소리`} value={key} onChange={(e) => pick(e.target.value)}>
        {CHOICES[slot].map((it) => <option key={it.key} value={it.key}>{soundName(it.key)}</option>)}
      </select>
      <button className="snd-play" onClick={() => togglePreview(key)}
        aria-label={`${SLOT_NAMES[slot]} ${playing === key ? '멈추기' : '듣기'}`} title={soundName(key)}>
        {playing === key ? <Square size={14} aria-hidden /> : <Play size={14} aria-hidden />}
      </button>
    </div>
  );
}

export function SoundSettings() {
  const p = useSoundPrefs();
  if (!SOUND_ENABLED) return null;
  // 켜면 바로 아래에 크기 · 순간마다 소리 고르기가 펼쳐진다 — 다른 [OFF | ON] 줄과 같게 (사용자 2026-11-25)
  return <>
    <div className="set-onoff">
      <span><strong>🔊 소리</strong><small>효과음과 배경 음악을 켜요 · 이 기기에만 저장돼요</small></span>
      <OnOff label="소리" on={p.on} onChange={(on) => { if (!on) stopPreview(); setSoundPrefs({ on }); if (on) playSfx('correct'); }} />
    </div>
    {p.on && <>
      {/* 놓는 순간 그 크기로 한 번 들려 준다 */}
      <Volume label="효과음" hint="정답 · 오답 · 화면 넘김 · 탐험 대결" value={p.sfx} onChange={(v) => setSoundPrefs({ sfx: v })} onDone={() => playSfx('correct')} />
      <Volume label="배경 음악" hint="개념 · 문제집 · 대결 결과마다 곡이 달라요" value={p.bgm} onChange={(v) => setSoundPrefs({ bgm: v })} />
      <p className="set-label snd-slots-head">순간마다 소리 고르기 <small className="muted">▶로 미리 들어요</small></p>
      <div className="snd-slots">
        {SHOWN_SLOTS.map((s) => <SlotRow key={s} slot={s} />)}
      </div>
    </>}
  </>;
}
