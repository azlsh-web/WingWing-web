import { useEffect, useRef, useState } from 'react';
import { layoutMap } from './scrollMapLayout';
import './ScrollMap.css';

type Tick = { at: number; label: string; tone?: string };

/** 실제로 스크롤하는 칸. 폰처럼 칸이 펼쳐져 창이 스크롤되면 null */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  const sc = el.closest<HTMLElement>('.col-scroll');
  return sc && getComputedStyle(sc).overflowY !== 'visible' ? sc : null;
}

const labelOf = (el: HTMLElement) =>
  el.dataset.mapLabel ?? el.querySelector('header, h1, h2, h3')?.textContent?.trim() ?? '';

/**
 * 진행 눈금: 스크롤 칸 오른쪽 끝에 상자(단원 · 문제)마다 눈금 하나, 지나온 만큼 채운 선.
 * 스크롤바는 길이만 알려 주고 늘 보이면 지저분해서 숨겨 두었는데, 그러니 어디쯤인지 몰랐다 (사용자 2026-12-13).
 * 스크롤 칸의 첫 자식으로 둔다 — 높이 0으로 칸 위에 붙어 따라다녀 글 자리를 차지하지 않는다.
 * 평소엔 흐리고 스크롤하는 동안 · 마우스를 올렸을 때만 또렷하다. 눈금을 누르면 그 상자로 간다(PC).
 * @param marks 눈금을 달 상자 선택자. 상자의 data-result(o · peek · x)가 있으면 그 색, data-map-label이 있으면 그 이름
 * @param passed 지나온 눈금을 강조색으로 칠할지 (문제집은 안 푼 문제를 지나쳐도 푼 것처럼 보이면 안 돼서 끈다)
 */
export function ScrollMap({ marks, passed = true }: { marks: string; passed?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const jump = useRef<(i: number) => void>(() => {});
  const [ticks, setTicks] = useState<Tick[]>([]);
  const [cur, setCur] = useState(-1);

  useEffect(() => {
    const me = host.current;
    if (!me) return;
    const sc = scrollerOf(me);
    const root: ParentNode = sc ?? me.parentElement ?? document;
    let tops: number[] = [];
    let frame = 0;
    let measureT = 0;
    let liveT = 0;

    const view = () => {
      if (sc) {
        const r = sc.getBoundingClientRect();
        return { top: r.top + sc.clientTop, right: r.left + sc.clientLeft + sc.clientWidth, height: sc.clientHeight, scrollTop: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight };
      }
      const doc = document.documentElement;
      return { top: 0, right: doc.clientWidth, height: window.innerHeight, scrollTop: window.scrollY, max: doc.scrollHeight - window.innerHeight };
    };

    const place = (measure: boolean) => {
      const v = view();
      if (measure) {
        // 감춘 상자(필터 · 숨김)는 크기가 0이라 뺀다
        const els = [...root.querySelectorAll<HTMLElement>(marks)].filter((el) => el.offsetHeight > 0);
        tops = els.map((el) => el.getBoundingClientRect().top - v.top + v.scrollTop);
        const m = layoutMap(tops, v.scrollTop, v.max, v.height);
        setTicks(m ? els.map((el, i) => ({ at: m.at[i]!, label: labelOf(el), ...(el.dataset.result ? { tone: el.dataset.result } : {}) })) : []);
      }
      const m = layoutMap(tops, v.scrollTop, v.max, v.height);
      const r = rail.current;
      if (!m || !r) return;
      // 높이 0 자리(.smap)는 칸 안쪽 여백 안에 있으니, 눈금 판을 보이는 칸의 오른쪽 끝 · 위아래에 맞춘다
      const h = me.getBoundingClientRect();
      r.style.top = `${v.top - h.top}px`;
      r.style.height = `${v.height}px`;
      r.style.right = `${h.right - v.right}px`;
      r.style.setProperty('--here', String(m.here));
      setCur(m.cur);
    };

    // 펜으로 긋는 동안에도 글이 바뀌니, 조용해진 뒤 한 번만 다시 잰다 (긋는 중 버벅임 방지)
    const remeasure = () => {
      clearTimeout(measureT);
      measureT = window.setTimeout(() => place(true), 250);
    };
    const onScroll = () => {
      rail.current?.classList.add('live');
      clearTimeout(liveT);
      liveT = window.setTimeout(() => rail.current?.classList.remove('live'), 900);
      frame ||= requestAnimationFrame(() => { frame = 0; place(false); });
    };
    jump.current = (i) => {
      const top = tops[i];
      if (top === undefined) return;
      const behavior: ScrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      (sc ?? window).scrollTo({ top: Math.max(0, top - 8), behavior });
    };

    place(true);
    const target: HTMLElement | Window = sc ?? window;
    target.addEventListener('scroll', onScroll, { passive: true });
    const resize = new ResizeObserver(remeasure);
    resize.observe(sc ?? document.documentElement);
    const watchKids = () => { for (const kid of (root as Element).children ?? []) resize.observe(kid); };
    watchKids();
    const mutate = new MutationObserver(() => { watchKids(); remeasure(); });
    mutate.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-result'] });
    return () => {
      target.removeEventListener('scroll', onScroll);
      resize.disconnect();
      mutate.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(measureT);
      clearTimeout(liveT);
    };
  }, [marks]);

  return (
    <div className="smap" ref={host}>
      {/* 목차와 같은 일을 하는 마우스용 지름길이라 보조 기기에는 숨긴다 — 단원 이름 버튼이 목차와 두 벌로 읽히지 않게 */}
      <div className="smap-rail" ref={rail} hidden={!ticks.length} aria-hidden>
        <div className="smap-track">
          <i className="smap-fill" />
          {/* 키보드로는 목차에서 같은 곳으로 간다 — 눈금 수백 개가 Tab 순서를 막지 않게 뺀다 */}
          {ticks.map((t, i) => (
            <button key={i} type="button" tabIndex={-1} data-label={t.label || undefined} data-tone={t.tone}
              className={`smap-tick${passed && i <= cur ? ' past' : ''}${i === cur ? ' cur' : ''}`}
              style={{ top: `${t.at * 100}%` }} onClick={() => jump.current(i)} />
          ))}
        </div>
      </div>
    </div>
  );
}
