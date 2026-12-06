/** 집중모드 아래 고정 줄: 치탁의 지금 스텝 설명 + ← 이전 / 다음 →. 글 길이가 달라도 버튼 자리는 그대로라 계속 누를 수 있다 */
import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, Zap } from 'lucide-react';
import { FocusText } from './blank';

export function FocusDock({ stepKey, title, talk, bridge, onPrev, onNext, paused }: {
  /** 스텝이 바뀌면 가린 답도 다시 가린다 */
  stepKey: string;
  title: string;
  talk?: string;
  /** 마지막 스텝에서 다음 노드로 잇는 말 */
  bridge?: string;
  onPrev?: () => void;
  onNext?: () => void;
  /** 문제 드로어 · 목차가 열려 있으면 키보드를 양보한다 */
  paused: boolean;
}) {
  useEffect(() => {
    if (paused) return;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], .set-float, .fm-crumb-menu')) return;
      if (e.target instanceof Element) {
        if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        // 스페이스는 버튼을 누르는 글쇠이기도 하다
        if (e.key === ' ' && e.target.closest('button, a, [role="button"]')) return;
      }
      const back = e.key === 'ArrowLeft' || (e.key === ' ' && e.shiftKey);
      const go = back ? onPrev : e.key === 'ArrowRight' || e.key === ' ' ? onNext : undefined;
      if (!back && e.key !== 'ArrowRight' && e.key !== ' ') return;
      e.preventDefault();
      go?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onPrev, onNext, paused]);
  return (
    <section className="fm-dock" aria-label="치탁 안내">
      <img src="/pets/chitak.webp" alt="치탁" width={52} height={52} />
      <div className="fm-dock-talk" aria-live="polite" key={stepKey}>
        <Zap className="fm-chitak-bolt" size={16} aria-hidden />
        <div>
          {/* 설명에 답이 들어 있어 가리기를 켜면 통째로 가린다 */}
          <div className="fm-dock-msg">{talk ? <FocusText text={talk} whole="always" /> : title}</div>
          {bridge && <p className="fm-dock-bridge">{bridge}</p>}
        </div>
      </div>
      <div className="fm-dock-nav">
        <button type="button" className="fm-prev" disabled={!onPrev} onClick={onPrev}><ArrowLeft size={16} aria-hidden /> 이전</button>
        <button type="button" className="fm-next" disabled={!onNext} onClick={onNext}>다음 <ArrowRight size={16} aria-hidden /></button>
      </div>
    </section>
  );
}
