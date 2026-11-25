/** [OFF | ON] 스위치 — 겉모양은 두 칸(켜진 쪽이 밝다, ON이 오른쪽)이지만 버튼은 하나: 어디를 눌러도 바뀐다 (사용자 2026-11-25).
 * 켜고 끄는 곳(펫쌤·소리·출처 쪽·개발자 모드·풀이 방식)은 모두 이것을 쓴다. 켜면 그 아래에 상세 설정을 펼친다(부르는 쪽이 그림) */
import './OnOff.css';

export function OnOff({ on, onChange, label, names = ['OFF', 'ON'] }: {
  on: boolean; onChange: (on: boolean) => void; label: string;
  /** 두 칸 글자 [끈 쪽, 켠 쪽] — 예: ⚔️ 시작 팝업의 [클로즈북 | 오픈북] */
  names?: [string, string];
}) {
  return (
    <button type="button" className="onoff" role="switch" aria-checked={on} aria-label={`${label}: ${on ? names[1] : names[0]}`} onClick={() => onChange(!on)}>
      <span className="onoff-b" data-lit={!on || undefined}>{names[0]}</span>
      <span className="onoff-b" data-lit={on || undefined}>{names[1]}</span>
    </button>
  );
}
