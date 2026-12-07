/**
 * 원형 아이리스 와이프 씬 전환 상태 훅 및 타이밍 상수.
 * - 게임 버튼 진입/종료, 맵 ↔ 개념 보기 ↔ OX 전투가 동일한 리듬으로 닫히고 열린다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type IrisPhase = 'idle' | 'closing' | 'closed' | 'opening';

export const IRIS_CLOSE_MS = 300;
export const IRIS_HOLD_MS = 55;
export const IRIS_OPEN_MS = 340;

export interface RunIrisOptions {
  /** 씬 교체 직전까지 기다릴 비동기 준비 (예: lazy 모듈 미리 로드) */
  prepare?: () => Promise<unknown>;
  /** 이미 전환 중이면 중복 요청 무시 */
  ignoreWhileBusy?: boolean;
}

export function useIrisTransition() {
  const [phase, setPhase] = useState<IrisPhase>('idle');
  const phaseRef = useRef<IrisPhase>('idle');
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const clearScheduled = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    runIdRef.current += 1;
    clearScheduled();
  }, [clearScheduled]);

  const setBoth = useCallback((next: IrisPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const runTransition = useCallback((onSwap: () => void, options?: RunIrisOptions) => {
    if (options?.ignoreWhileBusy && phaseRef.current !== 'idle') return;
    clearScheduled();
    const myRun = ++runIdRef.current;
    const prep = options?.prepare?.().catch(() => undefined);

    setBoth('closing');

    const closeTimer = window.setTimeout(() => {
      if (runIdRef.current !== myRun) return;
      setBoth('closed');

      const finishSwap = () => {
        if (runIdRef.current !== myRun) return;
        onSwap();
        const holdTimer = window.setTimeout(() => {
          if (runIdRef.current !== myRun) return;
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            if (runIdRef.current !== myRun) return;
            setBoth('opening');
            const openTimer = window.setTimeout(() => {
              if (runIdRef.current !== myRun) return;
              setBoth('idle');
            }, IRIS_OPEN_MS);
            timersRef.current.push(openTimer);
          });
        }, IRIS_HOLD_MS);
        timersRef.current.push(holdTimer);
      };

      if (prep) void prep.then(finishSwap);
      else finishSwap();
    }, IRIS_CLOSE_MS);

    timersRef.current.push(closeTimer);
  }, [clearScheduled, setBoth]);

  return {
    phase,
    isTransitioning: phase !== 'idle',
    isClosedOrClosing: phase === 'closing' || phase === 'closed',
    runTransition,
  };
}
