import { MAX_BOX } from './memory';
import './MemoryPips.css';

/** 기억 단계를 점 다섯 개로. grew면 방금 오른 칸이 한 번 반짝인다 */
export function MemoryPips({ box, grew = false, tone }: { box: number; grew?: boolean; tone?: 'weak' | 'learning' | 'solid' | 'none' }) {
  return (
    <span className={`mem-pips${tone ? ` is-${tone}` : ''}`} role="img" aria-label={`기억 단계 ${box}/${MAX_BOX}`}>
      {Array.from({ length: MAX_BOX }, (_, index) => (
        <span key={index} className={`mem-pip${index < box ? ' is-on' : ''}${grew && index === box - 1 ? ' is-new' : ''}`} />
      ))}
    </span>
  );
}
