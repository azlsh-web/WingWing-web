/** ⚙️ 설정 안의 소리 칸: 효과음 · BGM 켜고 끄기 + 음량. 이 기기에만 기억한다. */
import { playSfx } from './audio';
import { setSoundPrefs, SOUND_ENABLED, useSoundPrefs, VOLUMES } from './prefs';

const VOLUME_LABEL: Record<(typeof VOLUMES)[number], string> = { 0.3: '작게', 0.6: '보통', 1: '크게' };

export function SoundSettings() {
  const p = useSoundPrefs();
  if (!SOUND_ENABLED) return null;
  return <>
    <button role="switch" aria-checked={p.sfx} className={`set-switch ${p.sfx ? 'on' : ''}`}
      onClick={() => { setSoundPrefs({ sfx: !p.sfx }); if (!p.sfx) playSfx('correct'); }}>
      <span><strong>효과음</strong><small>맞히거나 틀리거나 간식을 먹을 때</small></span>
      <i className="set-knob" aria-hidden />
    </button>
    <button role="switch" aria-checked={p.bgm} className={`set-switch ${p.bgm ? 'on' : ''}`} onClick={() => setSoundPrefs({ bgm: !p.bgm })}>
      <span><strong>BGM</strong><small>읽을 때 · 풀 때 · 다 풀었을 때 곡이 달라요</small></span>
      <i className="set-knob" aria-hidden />
    </button>
    {(p.sfx || p.bgm) && <>
      <p className="set-label">소리 크기 <small className="muted">이 기기만</small></p>
      <div className="set-scale" role="radiogroup" aria-label="소리 크기">
        {/* 고르는 순간 그 크기로 한 번 들려 준다 */}
        {VOLUMES.map((v) => <button key={v} role="radio" aria-checked={p.volume === v} className={p.volume === v ? 'on' : ''} style={{ fontSize: 'var(--text-sm)' }}
          onClick={() => { setSoundPrefs({ volume: v }); if (p.sfx) playSfx('correct'); }}>{VOLUME_LABEL[v]}</button>)}
      </div>
    </>}
  </>;
}
