/** 폰 전체 화면에서 Tab이 뒤쪽 화면으로 빠져나가지 않게 한다. */
import { useEffect, useRef } from 'react';

export function useSolveFocus() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    const el = root.current;
    if (!el) return;
    const controls = () => [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]')].filter((node) => node.getClientRects().length > 0 && !node.closest('dialog:not([open]), [inert]'));
    controls()[0]?.focus({ preventScroll: true });
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !window.matchMedia('(max-width: 760px)').matches || el.querySelector('dialog[open]')) return;
      const nodes = controls();
      const first = nodes[0]; const last = nodes.at(-1);
      if (event.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    el.addEventListener('keydown', trap);
    return () => { el.removeEventListener('keydown', trap); if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return root;
}
