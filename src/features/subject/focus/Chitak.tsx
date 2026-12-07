/** 집중모드 안내 치타 '치탁' — 접지 않고 늘 보인다. 노트의 펫쌤(notes/Pet)과는 따로다 */
import { ArrowRight, Zap } from 'lucide-react';
import { FocusText } from './blank';

export function Chitak({ text, next }: { text: string; next?: { label: string; onClick: () => void } }) {
  return (
    <div className="fm-chitak">
      <img src="/pets/chitak.webp" alt="치탁" width={44} height={44} />
      <div className="fm-chitak-bubble">
        <Zap className="fm-chitak-bolt" size={16} aria-hidden />
        {/* 가리기를 켜면 말 속 핵심어도 가린다 — 답이 새지 않게 */}
        <div className="fm-chitak-msg"><FocusText text={text} /></div>
        {next && <button type="button" className="fm-next" onClick={next.onClick}>{next.label} <ArrowRight size={15} aria-hidden /></button>}
      </div>
    </div>
  );
}
