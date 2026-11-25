/** ⚔️ 유형 아이콘 — 선지 줄 수로 유형을 보여 준다 (사용자가 고른 B안, 2026-11-25). All은 네 칸, OX는 O·X 기호 */
import type { QuizFormat } from '../../../types/schema';

export function FormatIcon({ format, size = 28 }: { format: QuizFormat | null; size?: number }) {
  const rows = (ys: number[], r: number) => ys.map((y) => <g key={y}><circle cx="5" cy={y} r={r} /><path d={`M10 ${y}h10`} /></g>);
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={format === 'mc5' ? 1.8 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {format === null && <>{[[3, 3], [13.5, 3], [3, 13.5], [13.5, 13.5]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="7.5" height="7.5" rx="1.5" />)}</>}
      {format === 'ox' && <><circle cx="7" cy="12" r="4.5" /><path d="M14.5 7.5l7 9M21.5 7.5l-7 9" /></>}
      {format === 'mc3' && rows([6, 12, 18], 1.6)}
      {format === 'mc5' && rows([3.5, 7.75, 12, 16.25, 20.5], 1.3)}
      {format === 'short' && <path d="M4 18h16M6 14l4-8 4 8M7.5 11h5" />}
    </svg>
  );
}
