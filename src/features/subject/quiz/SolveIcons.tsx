import type { ReactNode } from 'react';

// 풀이 머리줄 아이콘 (Codex 시안 A). 옆의 lucide 별과 같은 24 좌표 · 선 굵기 2 · 둥근 끝
function Icon({ size, children }: { size: number; children: ReactNode }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}

// 신고: 물결 깃발
export function ReportIcon({ size = 20 }: { size?: number }) {
  return <Icon size={size}><path d="M5 21V4" /><path d="M5 5c2-2 4.5-2 7-1s5 1 7-1v11c-2 2-4.5 2-7 1s-5-1-7 1" /></Icon>;
}

// 닫기: 테두리 없이 살짝 휘어진 X
export function CloseIcon({ size = 20 }: { size?: number }) {
  return <Icon size={size}><path d="M6.5 6.5C9 8 15 16 17.5 17.5M17.5 6.5C15 8 9 16 6.5 17.5" /></Icon>;
}
