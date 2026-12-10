/**
 * 과목 화면의 상태를 CSS가 읽을 수 있게 속성(data-*)으로 단다.
 * 예전엔 CSS가 `.subject:has(…)` · `body:has(.subject …)`로 직접 찾았는데, 그러면 과목 화면 안에서 무엇이 바뀌든
 * 브라우저가 화면 전체(노드 수천 개)의 스타일을 다시 계산해 누를 때마다 0.1초씩 늦었다 (2026-12-10, INP).
 */
import { useEffect } from 'react';

const holders = new Map<string, number>();

/** 이 화면이 떠 있는 동안 <body data-…>를 단다 — 과목 화면 바깥(테마 배경 캔버스)의 CSS가 읽는다. 여럿이 켜도 마지막이 끌 때 꺼진다 */
export function useBodyFlag(name: string, on = true) {
  useEffect(() => {
    if (!on) return;
    holders.set(name, (holders.get(name) ?? 0) + 1);
    document.body.setAttribute(`data-${name}`, '');
    return () => {
      const left = (holders.get(name) ?? 1) - 1;
      holders.set(name, left);
      if (left === 0) document.body.removeAttribute(`data-${name}`);
    };
  }, [name, on]);
}

/** 글을 쓰는 칸 — 폰에서 이 칸에 포커스가 있으면 키보드가 떠 있다 */
const TYPING = "textarea, [contenteditable='true'], input:not([type='checkbox'], [type='radio'], [type='range'], [type='button'], [type='submit'])";

/** 과목 화면 안의 글 쓰는 칸에 포커스가 있는 동안 el에 data-typing을 단다 (React가 다시 그리지 않게 직접 단다) */
export function useTypingFlag(el: HTMLElement | null) {
  useEffect(() => {
    if (!el) return;
    const set = (t: EventTarget | null) => el.toggleAttribute('data-typing', t instanceof Element && el.contains(t) && t.matches(TYPING));
    const onIn = (e: FocusEvent) => set(e.target);
    const onOut = (e: FocusEvent) => set(e.relatedTarget);
    set(document.activeElement);
    el.addEventListener('focusin', onIn);
    el.addEventListener('focusout', onOut);
    return () => {
      el.removeEventListener('focusin', onIn);
      el.removeEventListener('focusout', onOut);
      el.removeAttribute('data-typing');
    };
  }, [el]);
}
