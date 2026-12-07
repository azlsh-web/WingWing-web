import { useEffect, useState } from 'react';
import { clockNow } from '../../core';

/** 지금 시각 — ms마다 다시 읽는다 (수업 중 빨간 점 · 달력 할 일) */
export function useNow(ms: number) {
  const [now, setNow] = useState(() => clockNow());
  useEffect(() => { const t = window.setInterval(() => setNow(clockNow()), ms); return () => window.clearInterval(t); }, [ms]);
  return now;
}
