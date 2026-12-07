/**
 * 원형 아이리스 와이프 씬 전환 상태 훅 및 타이밍 상수.
 * - 게임 버튼 진입/종료, 맵 ↔ 개념 보기 ↔ OX 전투가 동일한 시네마틱 리듬으로 닫히고 열린다.
 * - 닫힘 시작과 열림 시작 전에 첫 페인트 프레임을 기다려, React 마운트 지연에 애니메이션이 잘리지 않는다.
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
  /** 닫힘/암전 중 중복 요청 무시 (열림 단계에서의 새 전환은 자연스럽게 허용) */
  ignoreWhileBusy?: boolean;
  /** 원형 아이리스 중심점 (화면 비율 0..1, 생략 시 정중앙) */
  origin?: IrisOrigin;
  /** 새 씬이 렌더된 뒤 아이리스가 열리기 시작할 때 호출 (복귀 VFX 동기화용) */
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

    // 브라우저가 커튼 마운트/씬 교체를 실제 페인트한 뒤 타이머를 시작한다 (백그라운드 탭 대비 폴백 포함)
    const afterPaint = (fn: () => void) => {
      let fired = false;
      const run = () => {
        if (fired || runIdRef.current !== myRun) return;
        fired = true;
        fn();
      };
      const rafId = requestAnimationFrame(() => run());
      rafsRef.current.push(rafId);
      timersRef.current.push(window.setTimeout(run, 48));
    };

    afterPaint(() => {
      const closeTimer = window.setTimeout(() => {
        if (runIdRef.current !== myRun) return;
        setBoth('closed');

        const finishSwap = () => {
          if (runIdRef.current !== myRun) return;
          onSwap();
          const holdTimer = window.setTimeout(() => {
            if (runIdRef.current !== myRun) return;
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
            });
          }, holdMs);
          timersRef.current.push(holdTimer);
        };

        if (prep) void prep.then(finishSwap);
        else finishSwap();
      }, closeMs);

      timersRef.current.push(closeTimer);
    });
  }, [clearScheduled, setBoth]);

  return {
    phase,
    origin,
    isTransitioning: phase !== 'idle',
    isClosedOrClosing: phase === 'closing' || phase === 'closed',
    runTransition,
  };
}
