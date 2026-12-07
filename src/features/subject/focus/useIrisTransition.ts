/**
 * 원형 아이리스 와이프 씬 전환 상태 훅 및 타이밍 상수.
 * - 닫힘 완료 후 prepare(모듈 로드) → onSwap(씬 교체) → waitForReady(실제 맵·이미지 렌더 완료)까지
 *   암전 상태를 유지한 뒤, 최소 2프레임 페인트 완료를 보장하고 원형 아이리스를 연다.
 * - 따라서 로딩 시간 때문에 아이리스가 열린 뒤 빈 화면·스켈레톤·늦은 맵 등장이 발생하지 않는다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type IrisPhase = 'idle' | 'closing' | 'closed' | 'opening';

export interface IrisOrigin {
  /** 화면 가로 비율 (0..1, 기본 0.5) */
  x: number;
  /** 화면 세로 비율 (0..1, 기본 0.5) */
  y: number;
}

export const DEFAULT_IRIS_ORIGIN: IrisOrigin = { x: 0.5, y: 0.5 };

export const IRIS_CLOSE_MS = 460;
export const IRIS_HOLD_MS = 130;
export const IRIS_OPEN_MS = 500;
/** 준비 신호가 예기치 않게 오지 않더라도 영구 잠금을 막는 안전 상한 */
export const IRIS_READY_TIMEOUT_MS = 8000;

const REDUCED_CLOSE_MS = 190;
const REDUCED_HOLD_MS = 60;
const REDUCED_OPEN_MS = 210;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export interface RunIrisOptions {
  /** 씬 교체 직전까지 기다릴 비동기 준비 (예: lazy 모듈 미리 로드) */
  prepare?: () => Promise<unknown>;
  /** 씬 교체(onSwap) 후 새 화면이 실제로 마운트·레이아웃·이미지 준비를 마칠 때까지 열림을 보류 */
  waitForReady?: Promise<unknown> | (() => Promise<unknown>);
  /** 닫힘/암전 중 중복 요청 무시 (열림 단계에서의 새 전환은 자연스럽게 허용) */
  ignoreWhileBusy?: boolean;
  /** 원형 아이리스 중심점 (화면 비율 0..1, 생략 시 정중앙) */
  origin?: IrisOrigin;
  /** 새 씬이 렌더·페인트된 뒤 아이리스가 열리기 시작할 때 호출 (복귀 VFX 동기화용) */
  onOpenStart?: () => void;
  /** 열림이 완전히 끝난 뒤 호출 */
  onComplete?: () => void;
}

export function useIrisTransition() {
  const [phase, setPhase] = useState<IrisPhase>('idle');
  const [origin, setOrigin] = useState<IrisOrigin>(DEFAULT_IRIS_ORIGIN);
  const phaseRef = useRef<IrisPhase>('idle');
  const timersRef = useRef<number[]>([]);
  const rafsRef = useRef<number[]>([]);
  const runIdRef = useRef(0);

  const clearScheduled = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    for (const id of rafsRef.current) cancelAnimationFrame(id);
    rafsRef.current = [];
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
    if (
      options?.ignoreWhileBusy &&
      (phaseRef.current === 'closing' || phaseRef.current === 'closed')
    ) {
      return;
    }
    clearScheduled();
    const myRun = ++runIdRef.current;
    const prep = options?.prepare?.().catch(() => undefined);
    const reduced = prefersReducedMotion();
    const closeMs = reduced ? REDUCED_CLOSE_MS : IRIS_CLOSE_MS;
    const holdMs = reduced ? REDUCED_HOLD_MS : IRIS_HOLD_MS;
    const openMs = reduced ? REDUCED_OPEN_MS : IRIS_OPEN_MS;

    const nextOrigin = options?.origin ?? DEFAULT_IRIS_ORIGIN;
    setOrigin({
      x: Math.max(0.14, Math.min(0.86, nextOrigin.x)),
      y: Math.max(0.14, Math.min(0.86, nextOrigin.y)),
    });
    setBoth('closing');

    const scheduleDelay = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, ms);
        timersRef.current.push(id);
      });

    // 포그라운드 탭에서는 실제 rAF 페인트를 기다리고, 백그라운드 탭에서만 짧은 타이머 폴백을 쓴다
    const afterPaint = (fn: () => void, frames: 1 | 2 = 1) => {
      let fired = false;
      const run = () => {
        if (fired || runIdRef.current !== myRun) return;
        fired = true;
        fn();
      };
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (frames === 2) {
        const id1 = requestAnimationFrame(() => {
          if (fired || runIdRef.current !== myRun) return;
          const id2 = requestAnimationFrame(() => run());
          rafsRef.current.push(id2);
        });
        rafsRef.current.push(id1);
      } else {
        const id1 = requestAnimationFrame(() => run());
        rafsRef.current.push(id1);
      }
      timersRef.current.push(window.setTimeout(run, hidden ? 48 : 500));
    };

    const raceReady = (target: Promise<unknown> | undefined) => {
      if (!target) return Promise.resolve();
      return Promise.race([
        target.catch(() => undefined),
        scheduleDelay(IRIS_READY_TIMEOUT_MS),
      ]);
    };

    afterPaint(() => {
      const closeTimer = window.setTimeout(() => {
        if (runIdRef.current !== myRun) return;
        setBoth('closed');

        const finishSwap = () => {
          if (runIdRef.current !== myRun) return;
          onSwap();

          const readyPromise =
            typeof options?.waitForReady === 'function'
              ? options.waitForReady()
              : options?.waitForReady;

          void Promise.all([scheduleDelay(holdMs), raceReady(readyPromise)]).then(() => {
            if (runIdRef.current !== myRun) return;
            // 새 씬의 레이아웃과 픽셀이 화면에 완전히 페인트된 뒤 원형 아이리스를 연다
            afterPaint(() => {
              if (runIdRef.current !== myRun) return;
              setBoth('opening');
              options?.onOpenStart?.();
              const openTimer = window.setTimeout(() => {
                if (runIdRef.current !== myRun) return;
                setBoth('idle');
                options?.onComplete?.();
              }, openMs);
              timersRef.current.push(openTimer);
            }, 2);
          });
        };

        if (prep) void prep.then(finishSwap);
        else finishSwap();
      }, closeMs);

      timersRef.current.push(closeTimer);
    }, 1);
  }, [clearScheduled, setBoth]);

  return {
    phase,
    origin,
    isTransitioning: phase !== 'idle',
    isClosedOrClosing: phase === 'closing' || phase === 'closed',
    runTransition,
  };
}
