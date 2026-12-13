  /* ---------------- one box at a time: pulling past a box's end turns to the next one (2026-10-10 사용자) ----------------
     Inside a box the page scrolls as ever. At its end (its top), going on further does not turn at once: the box is dragged a little that way and a
     pill at the edge says where it goes ("다음 · <box>", "이전 · <box>"), filling as I pull; let go before it is full and the box springs back,
     pull it full and the next box (the one before) comes up — at its top (its end). The boxes run in the book's order: inside the 목차 row I opened, and past
     its last box on into the next row's (that box's own row then). The first box of the book and the last one only spring back.
     Wheel: a pull counts only when the gesture began with the page already at that edge (a scroll that runs into the edge stops there), and the swing a
     turn leaves behind (a touchpad's) is swallowed until it stops. Touch: a drag that starts at the edge. Keys (PageDown, Space, ↓ / PageUp, ↑): two presses
     at the edge. A 목차 row, 같이 보기, a memo's 열기 jump straight to their box (boxGo). Nothing turns in a 도전 or while a 내 노트 is being written.
     Area 6 is a column of its own (app/23-side.js): its wheel never turns a box. */
  // How far a pull goes before it turns: 설정's "스크롤 저항" (look.pull, this browser's own: 70-events.js) — wheel px on a wide screen, finger px on a touch
  // screen (2026-10-10 사용자: 보통 on a desktop a little stronger than the first 240: 4 mouse-wheel notches instead of 3; a phone's 보통 stays at about 170px)
  const PG_WHEEL = { 1: 220, 2: 340, 3: 520 }, PG_FINGER = { 1: 120, 2: 170, 3: 240 };
  const pgFull = () => PG_WHEEL[look.pull] || PG_WHEEL[2];
  const pgFinger = () => PG_FINGER[look.pull] || PG_FINGER[2];
  const PG_GAP = 220;             // ms without a wheel step that ends a gesture
  const PG_LET = 420;             // ms without pulling before it springs back
  const PG_MOVE = 64;             // px at most that the box is dragged
  const pg = { pull: 0, dir: 0, last: 0, gStart: 0, edgeDir: 0, edgeAt: 0, lock: 0, timer: 0, touch: null, hint: null, ty: 0 };
  const pgAll = () => CHAPTERS.filter(c => !c.soon && bookCh[c.id]).flatMap(c => bookCh[c.id].leaves.filter(l => !isExLeaf(l) && l.parts.length));
  function pgNext(dir) {
    const cur = boxCur(), list = pgAll(), i = cur ? list.indexOf(cur) : -1;
    return i < 0 ? null : list[i + dir] || null;
  }
  const pgOn = () => !run && ui.view === "unit" && !boxesAll() && !Object.keys(cnEdit).length && !!boxCur() && !!$("main").querySelector && !!$("main").querySelector(".card-box");
  // the box moves as one — #study holds its name line (sticky) and the box, so one transform moves both; area 6 stays where it is (2026-10-11 사용자)
  const pgMovers = () => [$("study")].filter(el => el && el.style);
  function pgEdge(m, dir) { return dir > 0 ? m.scrollTop + m.clientHeight >= m.scrollHeight - 2 : m.scrollTop <= 1; }
  // Turn to the next box (dir 1) or the one before (-1): false at the book's ends
  function boxStep(dir) {
    const to = pgNext(dir);
    if (!to || run || ui.view !== "unit") return false;
    closeTools();
    if (pageBoxes(curScope()).includes(to)) { ui.at = to.key; saveUi(); renderMain(); }
    else goScope(to.key, true);            // past the row's last box: that box's own row
    const m = $("main");
    m.scrollTop = dir > 0 ? 0 : m.scrollHeight;
    if (walk.on) walkLook(true);           // 펫쌤 hops to its row in the 목차, the folded rows over it open (49-petwalk.js)
    const st = $("study");
    if (st && st.classList && !reduceMotion) { st.classList.remove("pg-in-n", "pg-in-p"); void st.offsetWidth; st.classList.add(dir > 0 ? "pg-in-n" : "pg-in-p"); }
    return true;
  }
  // a box by its key: on the row on screen it just comes up; else its own row opens
  function boxGo(key) {
    const l = leafByKey[key];
    if (!l || isExLeaf(l)) return;
    if (run || ui.view !== "unit" || !pageBoxes(curScope()).includes(l)) { goScope(key, true); return; }
    if (boxesAll()) { boxShow(key); return; }
    if (boxCur() !== l) { if (typeLeaveAsk(() => boxGo(key))) return; ui.at = key; saveUi(); renderMain(); }
    toMainTop();
  }
  /* 개념창 보기 모두 (2026-10-20 사용자, 20-render.js boxesAll): every box of the row on the page, one under another. The box I am looking at
     (49-petwalk.js seenBox: the line a third of the way down) is boxCur — area 3's buttons, area 6's window and who else is there follow it as I
     scroll; not while something is being written (a memo, a pen note: it stays on its box) */
  function boxFollow(key) {
    if (!boxesAll() || run || ui.view !== "unit" || !key || key === ui.at) return;
    const l = leafByKey[key];
    if (!l || !pageBoxes(curScope()).includes(l)) return;
    const lw = leaveWhy();
    if (lw.why.length || lw.wait) return;
    ui.at = key; saveUi();
    boxWideSync(); sideRender(); updateAreaBtns(); boxFaces();
  }
  // a box of the page to the top of the screen (its name line there; the very first box: the page's top)
  function boxShow(key) {
    const m = $("main"), el = m.querySelector && m.querySelector(`.bx-one[data-bx="${key}"]`);
    if (boxCur() !== leafByKey[key]) { ui.at = key; saveUi(); boxWideSync(); sideRender(); updateAreaBtns(); boxFaces(); }
    if (!el || !el.scrollIntoView || !el.previousElementSibling) { toMainTop(); return; }
    el.scrollIntoView({ block: "start" });
  }
  // after 개념창 보기 changed: the page at the box I was on (모두: scrolled to it; 하나씩: that box from its top)
  function boxShowCur() {
    const l = boxCur();
    if (boxesAll() && l) boxShow(l.key); else toMainTop();
  }
  // 6 · 9 is as tall as the page on screen (it sticks at the top while the box scrolls, and scrolls by itself)
  function pgFit() {
    const m = $("main");
    if (m && m.style && typeof m.style.setProperty === "function" && m.clientHeight) m.style.setProperty("--mh", m.clientHeight + "px");
  }

  /* ---- the pull: the box dragged, the pill at the edge ---- */
  function pgHintEl() {
    if (pg.hint) return pg.hint;
    const el = document.createElement("div");
    el.className = "pg-hint"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<span class="pg-pill"></span><svg class="pg-arr" viewBox="0 0 24 24" width="26" height="26"><path d="M12 4v15M5 12l7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(el);
    return (pg.hint = el);
  }
  function pgShow() {
    const m = $("main"), st = $("study"), card = m.querySelector(".card-box");
    if (!st || !card || !st.style) return;
    const k = Math.min(1, pg.pull / pgFull()), to = pgNext(pg.dir);
    const move = (to ? PG_MOVE : PG_MOVE / 3) * (1 - Math.pow(1 - k, 2));        // the book's end gives way less
    pg.ty = -pg.dir * move;
    pgMovers().forEach(x => { x.style.transition = "none"; x.style.transform = `translateY(${pg.ty.toFixed(1)}px)`; });
    const el = pgHintEl(), r = m.getBoundingClientRect(), c = card.getBoundingClientRect();
    // the box it goes to, by name only (2026-10-10 사용자: no 이전 / 다음) — with a bare arrow on the box's side: ↓ over the pill at the bottom, ↑ under it at the top
    const text = to ? leafFull(to) : pg.dir > 0 ? "마지막 box예요" : "첫 box예요", pill = el.firstChild;
    if (pill.textContent !== text) pill.textContent = text;
    el.classList.toggle("is-end", !to);
    el.classList.toggle("is-up", pg.dir < 0);
    el.style.left = Math.round(c.left + c.width / 2) + "px";
    // (the same 12px from the box's top — its name line — and from its bottom: the page's edges, 2026-10-11 사용자)
    // (a box shorter than the page: the pill comes right under its bottom, not at the page's far bottom)
    el.style.top = Math.round(pg.dir > 0 ? Math.min(r.bottom - 12, c.bottom - pg.ty + 12 + (el.offsetHeight || 0)) : Math.max(r.top, 0) + 12) + "px";
    el.style.setProperty("--k", to ? k.toFixed(3) : "0");
    el.style.opacity = Math.min(1, k * 2.2).toFixed(2);
  }
  function pgRelease() {
    clearTimeout(pg.timer);
    pg.pull = 0; pg.ty = 0;
    pgMovers().forEach(x => { x.style.transition = reduceMotion ? "none" : "transform .38s cubic-bezier(.34,1.5,.5,1)"; x.style.transform = ""; });
    if (pg.hint) pg.hint.style.opacity = "0";
  }
  function pgTurn() {
    const dir = pg.dir;
    clearTimeout(pg.timer);
    pg.pull = 0;
    if (pg.hint) pg.hint.style.opacity = "0";
    pg.ty = 0;
    pgMovers().forEach(x => { x.style.transition = "none"; x.style.transform = ""; });
    pg.lock = Date.now() + 450;
    pg.edgeDir = 0;
    if (!boxStep(dir)) pgRelease();
  }
  function pgAdd(n, dir, letMs) {
    if (pg.dir !== dir) { pg.pull = 0; pg.dir = dir; }
    pg.pull += n;
    if (pg.pull >= pgFull() && pgNext(dir)) { pgTurn(); return; }
    pg.pull = Math.min(pg.pull, pgFull());
    pgShow();
    clearTimeout(pg.timer);
    pg.timer = setTimeout(pgRelease, letMs || PG_LET);
  }
  // what keeps its own scrolling: 6 · 9 when it has more than it shows, a list of friends, a text being written
  const pgSkip = t => {
    if (!t || !t.closest) return false;
    const sd = t.closest(".bx-side");
    return (!!sd && sd.scrollHeight > sd.clientHeight + 1) || !!t.closest(".fm-pick, textarea, input, select, [contenteditable='true'], .mk-tool, .mk-pop");
  };

  /* ---- wheel · touch · keys ---- */
  function pgWheel(e) {
    if (e.ctrlKey || !pgOn() || pgSkip(e.target)) return;
    const m = $("main");
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * m.clientHeight : e.deltaY;
    if (!dy || Math.abs(e.deltaX) > Math.abs(dy)) return;
    const now = Date.now(), dir = dy > 0 ? 1 : -1;
    if (now - pg.last > PG_GAP) pg.gStart = now;
    pg.last = now;
    if (now < pg.lock) { e.preventDefault(); pg.lock = now + PG_GAP; return; }      // the swing after a turn
    if (!pgEdge(m, dir)) { pg.edgeDir = 0; if (pg.pull) pgRelease(); return; }
    if (pg.edgeDir !== dir) { pg.edgeDir = dir; pg.edgeAt = now; }
    if (pg.gStart < pg.edgeAt) return;                    // this gesture ran into the edge: it stops there
    e.preventDefault();
    pgAdd(Math.abs(dy), dir);
  }
  function pgTouchStart(e) {
    pg.touch = null;
    if (!pgOn() || e.touches.length !== 1 || pgSkip(e.target)) return;
    const m = $("main");
    pg.touch = { y: e.touches[0].clientY, x: e.touches[0].clientX, top: pgEdge(m, -1), end: pgEdge(m, 1), on: false };
  }
  function pgTouchMove(e) {
    const t = pg.touch;
    if (!t || e.touches.length !== 1) return;
    const dy = t.y - e.touches[0].clientY, dx = t.x - e.touches[0].clientX, dir = dy > 0 ? 1 : -1;
    if (!t.on && (Math.abs(dy) < 6 || Math.abs(dx) > Math.abs(dy) || !(dir > 0 ? t.end : t.top) || !pgEdge($("main"), dir))) { if (Math.abs(dy) >= 6) pg.touch = null; return; }
    t.on = true;
    if (e.cancelable) e.preventDefault();
    pg.dir = dir;
    pg.pull = Math.min(pgFull(), Math.max(0, dir * dy) * pgFull() / pgFinger());
    pgShow();
    clearTimeout(pg.timer);
  }
  function pgTouchEnd() {
    const t = pg.touch;
    pg.touch = null;
    if (!t || !t.on) return;
    if (pg.pull >= pgFull() && pgNext(pg.dir)) pgTurn(); else pgRelease();
  }
  // Keys turn a box only when they are meant for the box: focus in main, or (nothing focused) the last press was in main — a press in 옆 칸 (유제·문제창·
  // 펫쌤) leaves focus on body, and its Space/↓ then dragged the 개념창 (2026-10-19 사용자, 컴비 문제창)
  let pgDownIn = true;
  function pgDown(e) { const t = e.target; pgDownIn = !!(t && t.closest && t.closest("#main")); }
  function pgKey(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !pgOn()) return;
    const t = e.target;
    if (t && t.closest && t.closest("input, textarea, select, button, a, [contenteditable='true'], dialog, #rail, .a-status, .who-pop")) return;
    const onPage = !t || t === document.body || t === document.documentElement;
    if (onPage ? !pgDownIn : !(t.closest && t.closest("#main"))) return;
    const dir = /^(PageDown|ArrowDown)$/.test(e.key) || (e.key === " " && !e.shiftKey) ? 1 : /^(PageUp|ArrowUp)$/.test(e.key) || (e.key === " " && e.shiftKey) ? -1 : 0;
    if (!dir || !pgEdge($("main"), dir)) return;
    e.preventDefault();
    pgAdd(pgFull() * 0.55, dir, 1200);
  }
  if (typeof document.addEventListener === "function" && typeof window.requestAnimationFrame === "function") {
    const m = $("main");
    m.addEventListener("wheel", pgWheel, { passive: false });
    m.addEventListener("touchstart", pgTouchStart, { passive: true });
    m.addEventListener("touchmove", pgTouchMove, { passive: false });
    m.addEventListener("touchend", pgTouchEnd);
    m.addEventListener("touchcancel", pgTouchEnd);
    document.addEventListener("keydown", pgKey);
    document.addEventListener("pointerdown", pgDown, true);
    window.addEventListener("resize", pgFit);
  }
