/** [OFF | ON] 고르기 (보통처럼 ON이 오른쪽) — 예전 [📖 개념 | 📒 오답노트] 탭처럼 둘 중 고른 쪽이 밝다. 네모난 모양 (사용자 2026-11-25).
 * 켜고 끄는 곳(소리·만들기 모드)은 모두 이것을 쓴다 */
import './OnOff.css';

export function OnOff({ on, onChange, label, names = ['OFF', 'ON'] }: {
  on: boolean; onChange: (on: boolean) => void; label: string;
  /** 두 칸 글자 [끈 쪽, 켠 쪽] — 예: ⚔️ 시작 팝업의 [클로즈북 | 오픈북] */
  names?: [string, string];
}) {
  return (
    <span className="onoff" role="radiogroup" aria-label={label}>
      <button type="button" className="onoff-b" role="radio" aria-checked={!on} onClick={() => { if (on) onChange(false); }}>{names[0]}</button>
      <button type="button" className="onoff-b" role="radio" aria-checked={on} onClick={() => { if (!on) onChange(true); }}>{names[1]}</button>
    </span>
  );
}
