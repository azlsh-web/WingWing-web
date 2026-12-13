  /* ---------------- 펫쌤 in the 목차: stands in the donut's place on the row of the box I am looking at (2026-10-10 사용자) ----------------
     The box I am looking at (seenBox, also what the others see as my place: fb-presence.js boxInView): a line a third of the way down the notes
     (#main where it scrolls by itself, else the window from #main's top) — the box that line is in; in the gap between two boxes, the one above.
     At the very top of the page it is the first box, scrolled to the very bottom the last one (a short last box never reaches the line).
     Its row in the 목차 (the box's own row, or the folded row that holds it) shows 펫쌤 where the donut is; that donut is hidden meanwhile and a
     click on 펫쌤 does what the donut does (unfolds the row's four numbers). With no box on the page (a 도전, a page of its own) it stands on the
     row that is highlighted. When the box changes because I scrolled, the folded rows that hide its row open, so the row shows; the 목차 scrolls
     to keep it in view. The page scrolling drags it a little that way (down or up), and it springs back when the scrolling stops.
     Standing, now and then it tilts its head or does its own move; a click anywhere else on the page pets it. Grabbed, it can be carried
     anywhere, flailing; thrown, it flies on and slides to a stop; then it sticks its tongue out there and goes back to its place.
     In the 도전창 (2026-10-11 사용자) it is a soul (see-through, eyes shut, floating) on the row of the box the 진행도 is on (rpTocKey, 44-runprog.js),
     and only when a box is done does it wake: cheers, hops to the next box's row, cheers again, and is a soul again (walkRunHop).
     It is drawn over the page (position: fixed) at the donut's place, and hidden where something covers that place (a window over the 목차,
     the sticky chapter row, a 목차 that is not on screen). Only in a real browser (requestAnimationFrame): the smoke tests have none. */
  const WALK_TEASE = 1600, WALK_PET = 1300;     // ms of 메롱 where it is put down, of being petted
  const WALK_HOP = 0.38, WALK_HOME = 0.5;       // s: to another row, back to its place after a drop
  const WALK_PULL = 7;                          // px at most that the scrolling drags it
  const walk = { on: false, look: 0, away: false, btn: null, x: 0, y: 0, timer: 0, idle: 0, drag: null, rest: null, skin: null, pet: 0, raf: 0, hop: false,
    pull: 0, pullT: 0, lastTop: null, seen: "", hand: 0, page: "", dragged: false, wake: false };
  const walkEl = () => $("tocPet");
  const walkIn = () => walkEl().querySelector(".tp-in");
  const walkFaceEl = () => { const w = walkEl(); return w && w.querySelector ? w.querySelector(".pv") : null; };
  const walkStill = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the page's scroller: the notes (#main) when they scroll by themselves (a wide screen), else the window
  function walkScroller() {
    const m = $("main");
    if (m && m.scrollHeight - m.clientHeight > 1 && /auto|scroll/.test(getComputedStyle(m).overflowY)) return m;
    return document.scrollingElement || document.documentElement;
  }
  // the box I am looking at (its leaf key), or "" with no box on the page
  function seenBox() {
    if (typeof document.querySelectorAll !== "function") return "";
    let boxes = Array.from(document.querySelectorAll("#main .card-box[data-leaf]"));
    if (!boxes.length) return "";
    if (typeof boxes[0].getBoundingClientRect !== "function") return boxes[0].dataset.leaf || "";
    const m = $("main");
    if (!m.getClientRects().length && walk.seen) return walk.seen;      // (the notes hidden — a phone's ≡ menu over them: still the box I was on)
    const shown = boxes.filter(el => el.getClientRects().length);       // (only the boxes drawn: a page that shows one box at a time hides the rest)
    if (shown.length) boxes = shown;
    const s = walkScroller(), room = s.scrollHeight - s.clientHeight;
    if (room > 1 && s.scrollTop >= room - 2) return boxes[boxes.length - 1].dataset.leaf || "";
    if (s.scrollTop <= 1) return boxes[0].dataset.leaf || "";
    const own = s === m, r = m.getBoundingClientRect();
    const top = own ? r.top : Math.max(0, r.top), bottom = own ? r.bottom : window.innerHeight;
    const line = top + (bottom - top) / 3;
    let b = boxes[0];
    boxes.forEach(el => { if (el.getBoundingClientRect().top <= line) b = el; });
    return b.dataset.leaf || "";
  }
  // the box I am looking at now: the one found last (or found now, where 펫쌤 does not run)
  function seenNow() { return walk.on ? walk.seen : seenBox(); }
  // the folded rows that hide a box's row open (the chapter, its N.M, its N.M.K): true when one did (none when its row shows already)
  const walkRow = k => $("rail").querySelector(`[data-scope="${k}"], [data-key="${k}"]`);
  function walkUnfold(key) {
    const l = leafByKey[key];
    if (!l || !$("rail").querySelector || walkRow(key)) return false;
    const want = [SUBJ_SCOPE, "c:" + l.ch];      // (the subject's row first: the top of the 목차)
    if (l.sec) want.push(l.sec.key);
    if (l.nmk && !l.nmk.flat && l.nmk.items.length) want.push("k:" + l.nmk.key);
    want.forEach(k => { secFold[k] = true; });
    return true;
  }
  // the 목차 keys from a row up to the subject: a box (its N.M.K, N.M, 장, 과목), an N.M.K, an N.M, a 장, the subject ("all")
  function walkChain(key) {
    const l = leafByKey[key], n = nmkByKey[key], g = secByKey[key];
    if (l) return [l.key, l.nmk && l.nmk.key, l.sec && l.sec.key, "c:" + l.ch, SUBJ_SCOPE].filter(Boolean);
    if (n) return [n.key, n.sec.key, "c:" + n.ch, SUBJ_SCOPE];
    if (g) return [g.key, "c:" + g.ch, SUBJ_SCOPE];
    return /^c:/.test(key || "") ? [key, SUBJ_SCOPE] : key === SUBJ_SCOPE ? [key] : [];
  }
  // where 펫쌤 stands: the row of the box I look at (or, folded away, the row that holds it and shows; with no box on the page — a 도전 — the
  // row of the page) and the row right above it, the two rows marked in the 목차 (toc-seen, toc-up); its donut is the button it stands on
  const walkRows = () => { const cs = curScope(); return walkChain(runLive() ? rpTocKey || (cs && cs.key) : walk.seen || (cs && cs.key)).map(walkRow).filter(Boolean); };
  function walkTarget() {
    const rail = $("rail");
    if (!rail || !rail.querySelector) return null;
    const rows = walkRows();
    const row = rows[0], b = row && row.querySelector(".cnt-btn");
    return b ? { b, row, up: rows[1] || null } : null;
  }
  // the face, drawn again when the skin or the rest changes (its mood classes are set on it afterwards)
  function walkFace() {
    const w = walkEl();
    if (!walk.on || !w) return;
    const rest = petResting() && !walk.wake;
    w.classList.toggle("is-soul", runLive() && !walk.wake);
    if (walk.skin === petS.skin && walk.rest === rest) return;
    walk.skin = petS.skin; walk.rest = rest;
    walkIn().innerHTML = petFace(petS.skin, rest, false, "", true);
  }
  function walkMood(m, on) { const f = walkFaceEl(); if (f) f.classList.toggle("is-" + m, !!on); }
  const walkCalm = () => ["do", "tilt", "tease", "petted", "held"].forEach(m => walkMood(m, false));
  function walkMove(x, y, secs) {
    const w = walkEl(), d = (walkStill() ? 0 : secs || 0) + "s";
    walk.x = x; walk.y = y;
    w.style.transitionDuration = d;
    w.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  // is the donut's place on screen and not under something else (a window, the sticky chapter row)?
  function walkShows(b, r) {
    if (!r.width || !r.height || typeof document.elementsFromPoint !== "function") return !!r.width;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) return false;
    const top = document.elementsFromPoint(cx, cy).find(el => !walkEl().contains(el));
    // (the 도전창's 목차 takes no press: its rows let the pointer through, so elementsFromPoint skips them and finds the 목차 itself — an ancestor
    //  of the donut, nothing over it. 2026-10-11: that hid 펫쌤's soul and its hop between boxes in the 도전창)
    return !!top && (b.contains(top) || top.contains(b));
  }
  // to its place: the donut of its row (a hop when the row is another one); hidden where the place does not show
  // (its eyes are looked to in the same frame: gazeFrame, after the reading and before the moving)
  function walkPlace() {
    walk.raf = 0;
    if (gz.raf) { cancelAnimationFrame(gz.raf); gz.raf = 0; }
    if (!walk.on || walk.drag || walk.away) { if (walk.on) gazeFrame(null, false); return; }
    const w = walkEl(), t = walkTarget(), b = t && t.b;
    walkMark(t);
    walk.btn = b;
    if (!b || !$("rail").getClientRects().length) { gazeFrame(null, false); w.hidden = true; return; }      // (no 목차 on screen: no 펫쌤 there)
    const r = b.getBoundingClientRect(), shows = walkShows(b, r);
    gazeFrame({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, shows);
    const moved = walk.hop && !w.hidden && shows;
    walk.hop = false;
    walkMove(r.left + r.width / 2 - 15, r.top + r.height / 2 - 15, moved ? WALK_HOP : 0);
    w.hidden = !shows;
    clearTimeout(walk.look);
    if (!shows) walk.look = setTimeout(walkSoon, 600);   // (a window over it closes without a scroll or a drawing: look again)
  }
  // the marks move to the rows of now: toc-seen (the box I look at, its donut hidden under 펫쌤: pet-here) and toc-up (the row above it)
  function walkMark(t) {
    $("rail").querySelectorAll(".toc-seen, .toc-up, .pet-here").forEach(el => el.classList.remove("toc-seen", "toc-up", "pet-here"));
    if (!t) return;
    t.b.classList.add("pet-here");
    if (boxesAll() && !run) return;        // (개념창 보기 모두: no tint on the row of the box I look at — 펫쌤 on its donut is enough, 2026-10-20 사용자)
    t.row.classList.add("toc-seen");
    if (t.up) t.up.classList.add("toc-up");
  }
  const walkSoon = () => { if (walk.on && !walk.raf) walk.raf = requestAnimationFrame(walkPlace); };
  // the 목차 keeps the row in view: only as far as it takes, to the nearer edge (2026-10-20 사용자: no more to its middle — "목차 중간에 뜨게 하는 거 없애줘";
  // the glide to the middle after another box is gone too)
  function walkShowRow() {
    const rail = $("rail"), t = walkTarget(), b = t && t.b;
    if (!b || !rail.getBoundingClientRect) return;
    const a = rail.getBoundingClientRect(), r = b.getBoundingClientRect();
    if (!a.height || !r.height) return;
    if (r.top < a.top + 40) rail.scrollTop += r.top - a.top - 40;      // (under the stuck subject and chapter rows)
    else if (r.bottom > a.bottom) rail.scrollTop += r.bottom - a.bottom;
  }
  // the box I look at may have changed: by my own scrolling (a wheel, a key, a touch, the scrollbar just now: open what hides its row), or
  // otherwise (a new page, the jump to its top) quietly
  const WALK_HAND = 1500;
  function walkLook(byScroll) {
    const k = run ? "" : seenBox();
    if (k === walk.seen) return;
    walk.seen = k; walk.hop = true;
    if (byScroll) boxFollow(k);            // (개념창 보기 모두: area 3 · 6 follow the box I scroll to, 22-pager.js — not a page just drawn at its top)
    toolSync();
    if (byScroll && Date.now() - walk.hand < WALK_HAND && k && walkUnfold(k)) renderRail();
    walkSoon();
  }
  // standing: now and then its own move or a tilt of the head
  function walkIdle() {
    clearTimeout(walk.idle);
    walk.idle = setTimeout(() => {
      if (walk.on && !walk.drag && !petResting() && Date.now() - walk.pet > WALK_PET) {
        const mood = Math.random() < 0.55 ? "do" : "tilt";
        walkMood(mood, true); setTimeout(() => walkMood(mood, false), 1700);
      }
      walkIdle();
    }, 7000 + Math.random() * 9000);
  }
  // the page scrolled: drag it a little that way, let it spring back when the scrolling stops; another box → another row
  function walkPull(dy) {
    const i = walkIn();
    walk.pull = Math.max(-WALK_PULL, Math.min(WALK_PULL, walk.pull + dy * 0.25));
    i.style.transitionDuration = walkStill() ? "0s" : ".12s"; i.style.transitionTimingFunction = "ease-out";
    i.style.transform = `translateY(${walk.pull.toFixed(1)}px) scaleY(${(1 + Math.abs(walk.pull) / 60).toFixed(3)})`;
    clearTimeout(walk.pullT);
    walk.pullT = setTimeout(() => {
      walk.pull = 0;
      i.style.transitionDuration = walkStill() ? "0s" : ".45s"; i.style.transitionTimingFunction = "cubic-bezier(.34,1.8,.5,1)";
      i.style.transform = "";
    }, 140);
  }
  function walkScroll(e) {
    if (!walk.on) return;
    const t = e.target === document ? document.scrollingElement || document.documentElement : e.target;
    if (t === walkScroller()) {
      const top = t.scrollTop, dy = walk.lastTop === null ? 0 : top - walk.lastTop;
      walk.lastTop = top;
      if (!walk.drag && !petResting() && dy) walkPull(dy);
      walkLook(true);
    }
    walkSoon();                                           // (the 목차 or the page moved the donut)
  }
  /* ---- 펫쌤's eyes while it just stands: on where I am likely looking (2026-10-11 사용자: "사용자가 보고 있을 것 같은 곳을 같이 봐 주라") ----
     The 개념창: the 목차's 펫쌤 looks over at the box I am looking at (areas 2+5, to its right) and follows, up and down, where in it I am likely
     reading (gazeSpot): the words picked with the pen (a selection in the box, on screen), else the pointer while it moves over the box (and
     GAZE_PTR after), else my place by how far the box is scrolled — near its top at its start, its middle halfway, its end at the end (a box
     that fits on the screen: a third of the way down it).
     The 도전창: 펫쌤 on the 진행도 (area 2, a phone's row 1) looks down at the question card under it (gazeRunSpot), at a choice while the
     pointer is on it.
     Only the eyes and a touch of the face move, slowly (CSS .is-gaze: --gx, --gy, each -1…1); a mood of its own (carried, 메롱, petted, a cheer,
     a pat, eating, eyeing the snack, resting, a soul, an 이모티콘) draws its own eyes and wins. Reduced motion: one fixed way (to the box's side, down).
     The page's layout is read once a frame: in walkPlace's frame (a scroll, a drawing), or gazeSoon's when only the pointer or the selection moved. */
  const GAZE_REACH = { x: 400, y: 220 }, GAZE_RUN_REACH = { x: 160, y: 160 };      // px away at which the eyes are all the way over
  const GAZE_PTR = 2500;                                                          // ms the pointer counts after it last moved
  const gz = { raf: 0, ptr: null, ptrT: 0, ptrTimer: 0, over: null, toc: "", run: "" };
  // the eyes' way from the face's centre to the spot: x, y each in -1…1, and no farther than 1 all told (a far spot keeps its way: the two are
  // shrunk together, not each cut at 1 — or every spot down and to the right would look the same)
  function petGaze(from, to, reach) {
    const R = reach || GAZE_REACH;
    if (!from || !to) return { x: 0, y: 0 };
    let x = (to.x - from.x) / R.x, y = (to.y - from.y) / R.y;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    return { x: Math.trunc(x * 100) / 100 || 0, y: Math.trunc(y * 100) / 100 || 0 };      // (toward 0: never past the rim)
  }
  // where in the box I am likely reading: box (its rect), view (the top and bottom of the notes on screen), sel / ptr (points, or null)
  function gazeSpot(o) {
    const b = o && o.box, v = o && o.view;
    if (!b || !v || !(b.bottom > b.top)) return null;
    const top = Math.max(b.top, v.top), bottom = Math.min(b.bottom, v.bottom), cx = (b.left + b.right) / 2;
    if (bottom <= top) return { x: cx, y: b.bottom <= v.top ? v.top : v.bottom };      // (the box off the screen: toward it)
    const inside = p => !!p && p.x >= b.left && p.x <= b.right && p.y >= top && p.y <= bottom;
    if (inside(o.sel)) return { x: o.sel.x, y: o.sel.y };
    if (inside(o.ptr)) return { x: o.ptr.x, y: o.ptr.y };
    const room = (b.bottom - b.top) - (v.bottom - v.top);
    const k = room > 1 ? 0.15 + 0.7 * Math.max(0, Math.min(1, (v.top - b.top) / room)) : 1 / 3;
    return { x: cx, y: top + (bottom - top) * k };
  }
  // the 도전창: the choice the pointer is on (its rect: the pointer's place in it, else its middle), else the top of the question card (the question)
  function gazeRunSpot(o) {
    const c = o && o.card, p = o && o.opt, m = o && o.ptr;
    if (p && p.bottom > p.top) return m && m.x >= p.left && m.x <= p.right && m.y >= p.top && m.y <= p.bottom ? { x: m.x, y: m.y } : { x: (p.left + p.right) / 2, y: (p.top + p.bottom) / 2 };
    if (!c || !(c.bottom > c.top)) return null;
    return { x: (c.left + c.right) / 2, y: c.top + Math.min(120, (c.bottom - c.top) / 4) };
  }
  // the words picked in the notes (their middle), or null
  function gazeSel(m) {
    const s = typeof window.getSelection === "function" ? window.getSelection() : null;
    if (!s || s.isCollapsed || !s.rangeCount || !m.contains(s.anchorNode)) return null;
    const r = s.getRangeAt(0).getBoundingClientRect();
    return r.width || r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }
  // the 목차's 펫쌤 (from: its centre): its way, or null where it does not just stand (a 도전, carried, resting)
  function gazeTocRead(from) {
    if (run || walk.drag || walk.away || petResting()) return null;
    const side = { x: 1, y: 0 };
    if (walkStill()) return side;
    const m = $("main");
    if (!m.getClientRects().length) return side;
    const el = Array.from(m.querySelectorAll(".card-box[data-leaf]")).find(e => e.dataset.leaf === walk.seen && e.getClientRects().length);
    if (!el) return side;
    const s = walkScroller(), own = s === m, r = m.getBoundingClientRect();
    const view = { top: own ? r.top : Math.max(0, r.top), bottom: own ? r.bottom : window.innerHeight };
    const ptr = gz.ptr && Date.now() - gz.ptrT < GAZE_PTR ? gz.ptr : null;
    const spot = gazeSpot({ box: el.getBoundingClientRect(), view, ptr, sel: gazeSel(m) });
    return spot ? petGaze(from, spot) : side;
  }
  // 펫쌤 on the 진행도: its way, or null with no 진행도
  function gazeRunRead() {
    const bar = $("runBar"), pet = run && bar && !bar.hidden ? bar.querySelector(".rp-pet") : null;
    if (!pet) return null;
    const down = { x: 0, y: 1 };
    if (walkStill()) return down;
    const card = document.querySelector("#main .run-q"), p = pet.getBoundingClientRect();
    if (!card || !p.width) return down;
    const opt = gz.over && card.contains(gz.over) ? gz.over.getBoundingClientRect() : null;
    const spot = gazeRunSpot({ card: card.getBoundingClientRect(), opt, ptr: opt ? gz.ptr : null });
    return spot ? petGaze({ x: p.left + p.width / 2, y: p.top + p.height / 2 }, spot, GAZE_RUN_REACH) : down;
  }
  function gazeWrite(el, g, key) {
    if (!el) return;
    const v = g ? g.x + " " + g.y : "";
    if (gz[key] === v && el.classList.contains("is-gaze") === !!g) return;
    gz[key] = v;
    el.classList.toggle("is-gaze", !!g);
    if (g) { el.style.setProperty("--gx", String(g.x)); el.style.setProperty("--gy", String(g.y)); }
  }
  // one frame: all the reading first, then the writing (from: the 목차 펫쌤's centre, shows: is it on screen)
  function gazeFrame(from, shows) {
    gz.raf = 0;
    const w = walkEl();
    const t = shows && w ? gazeTocRead(from || { x: walk.x + 15, y: walk.y + 15 }) : null, r = gazeRunRead();
    gazeWrite(w, t, "toc");
    if (run) gazeWrite($("runMid"), r, "run");
  }
  const gazeSoon = () => {
    if (!walk.on || gz.raf || walk.raf) return;      // (a walkPlace coming looks to the eyes too)
    gz.raf = requestAnimationFrame(() => { const w = walkEl(); gazeFrame(null, !!w && !w.hidden && !walk.drag && !walk.away); });
  };
  function gazeInit() {
    document.addEventListener("pointermove", e => {
      if (e.pointerType === "touch") return;              // (a finger scrolls; it is not where I read)
      gz.ptr = { x: e.clientX, y: e.clientY }; gz.ptrT = Date.now();
      gazeSoon();
      clearTimeout(gz.ptrTimer);
      gz.ptrTimer = setTimeout(gazeSoon, GAZE_PTR + 50);  // (the pointer left alone: back to my place in the box)
    }, { capture: true, passive: true });
    document.addEventListener("pointerover", e => {
      const o = e.target && e.target.closest ? e.target.closest(".run-q .opt-row") : null;
      if (o !== gz.over) { gz.over = o; if (run) gazeSoon(); }
    }, { capture: true, passive: true });
    document.addEventListener("pointerout", e => { if (!e.relatedTarget && gz.over) { gz.over = null; if (run) gazeSoon(); } }, { capture: true, passive: true });
    document.addEventListener("selectionchange", gazeSoon);
    // 펫쌤 on the 진행도 got to another dot: from there
    document.addEventListener("transitionend", e => { if (run && e.target && e.target.classList && e.target.classList.contains("rp-pet")) gazeSoon(); }, true);
  }
  // a click anywhere (not on it): petted for a moment
  function walkPetted(e) {
    const w = walkEl(), f = walkFaceEl();
    if (!walk.on || walk.drag || !f || petResting() || w.hidden || (e.target && w.contains(e.target))) return;
    walkCalm();
    void f.getBoundingClientRect();                     // (from the start again if it was being petted already)
    walkMood("petted", true);
    const at = walk.pet = Date.now();
    setTimeout(() => { if (walk.pet === at) walkMood("petted", false); }, WALK_PET);
  }
  // after every page drawing (petApply) and a new skin: a 도전 starting or ending, another skin, a new page
  function walkSync() {
    if (!walk.on) return;
    walkFace();
    const pg = run ? "run" : String(ui.units[ui.ch] || "");
    if (pg !== walk.page) { walk.page = pg; walk.lastTop = null; }
    walkLook(false);
    walkSoon();
  }
  // the 도전창: a box is done — awake, it cheers, hops to the next box's row (key), cheers there and is a soul again, then done().
  // false (nothing is done) where it does not show (a phone: the 목차 is under ≡; reduced motion): the row changes at once.
  // alive(): the 진행도 still waits for it (a press in between draws the 진행도 at once; then the row is the 진행도's own).
  function walkRunHop(key, done, alive) {
    const w = walkEl();
    walk.hops = (walk.hops || 0) + 1;            // (how many box changes it was told of: the smoke tests read it)
    if (!walk.on || walkStill() || !w || w.hidden || walk.drag || walk.away || !areaWide()) { rpTocKey = key; walkSoon(); return false; }
    walk.wake = true; walkFace(); walkMood("joy", true);
    setTimeout(() => { if (alive()) { rpTocKey = key; walkShowRow(); walk.hop = true; walkSoon(); } }, 520);
    setTimeout(() => { walkMood("joy", false); void w.getBoundingClientRect(); walkMood("joy", true); }, 960);
    setTimeout(() => { walkMood("joy", false); walk.wake = false; walkFace(); if (alive()) done(); }, 1700);
    return true;
  }
  // the 목차 was drawn again (renderRail): the donut is a new one
  const tocPetSync = () => { if (walk.on) { walk.btn = null; walkSoon(); } };

  // let go while moving fast: it flies on that way and slides to a stop (slowing as it goes, bouncing off the screen's edges), still
  // flailing; let go standing still, it stops right there
  const WALK_FLING_MS = 90, WALK_FRICTION = 0.93, WALK_FLING_MIN = 0.35;      // ms of carry that count · speed kept per 16ms · px/ms to fly at all
  function walkFling(g, then) {
    const p = g.pts, a = p[0], b = p[p.length - 1], dt = b && a && b.t - a.t;
    const fresh = b && performance.now() - b.t < 60;                           // (held still before letting go: no throw)
    let vx = dt > 0 && fresh ? (b.x - a.x) / dt : 0, vy = dt > 0 && fresh ? (b.y - a.y) / dt : 0;
    if (walkStill() || Math.hypot(vx, vy) < WALK_FLING_MIN) { then(); return; }
    const w = walkEl(), maxX = window.innerWidth - 30, maxY = window.innerHeight - 30;
    let x = walk.x, y = walk.y, last = performance.now();
    w.style.transitionDuration = "0s";
    const next = () => setTimeout(() => step(performance.now()), 16);      // (a timer, not a frame: a hidden tab still lands it)
    const step = now => {
      const d = Math.min(48, now - last); last = now;
      x += vx * d; y += vy * d;
      if (x < 0 || x > maxX) { x = Math.max(0, Math.min(maxX, x)); vx = -vx * 0.6; }      // a bounce off the edge
      if (y < 0 || y > maxY) { y = Math.max(0, Math.min(maxY, y)); vy = -vy * 0.6; }
      const k = Math.pow(WALK_FRICTION, d / 16);
      vx *= k; vy *= k;
      walk.x = x; walk.y = y;
      w.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      if (Math.hypot(vx, vy) > 0.02) next(); else then();
    };
    next();
  }

  function walkInit() {
    const w = walkEl();
    if (!w || typeof window.requestAnimationFrame !== "function") return;
    walk.on = true;
    walkFace();
    walk.seen = run ? "" : seenBox();
    walk.page = run ? "run" : String(ui.units[ui.ch] || "");
    walkPlace();
    walkIdle();
    document.addEventListener("scroll", walkScroll, { capture: true, passive: true });
    document.addEventListener("click", walkPetted, true);
    // my own scrolling: a wheel, a touch, a scrolling key, a press on the page's scrollbar (not a press on a 목차 row: its page jumps to the top)
    const hand = () => { walk.hand = Date.now(); };
    window.addEventListener("wheel", hand, { capture: true, passive: true });
    window.addEventListener("touchmove", hand, { capture: true, passive: true });
    window.addEventListener("keydown", e => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key)) hand(); }, true);
    window.addEventListener("pointerdown", e => { if (e.target === walkScroller() || e.target === document.documentElement) hand(); }, true);
    window.addEventListener("resize", () => { walkLook(false); walkSoon(); });
    gazeInit();
    // a phone's ≡ opens the 목차 over the page: the box I was on shows there too (what hides its row opens, the 목차 scrolls to it)
    $("menuBtn").addEventListener("click", () => setTimeout(() => {
      if (walk.seen && walkUnfold(walk.seen)) renderRail();
      walkShowRow(); walkSoon();
    }, 0));
    // the 목차 itself shown or hidden (a phone's ≡ panel: 과목변경 puts the list in its place, a row closes it…): its size changes, so 펫쌤 looks
    // again whether its donut shows — hidden whenever the 목차 is not on screen, whatever hid it (2026-10-11 사용자)
    if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(() => { walkLook(false); walkSoon(); }); ro.observe($("main")); ro.observe($("rail")); }
    // grab it and carry it anywhere: it flails; let go, it sticks its tongue out there, then goes back to its place
    w.addEventListener("pointerdown", e => {
      if (e.button !== 0 || petResting() || walk.away) return;
      walk.drag = { sx: e.clientX, sy: e.clientY, x0: walk.x, y0: walk.y, moved: false, id: e.pointerId, pts: [] };
      try { w.setPointerCapture(e.pointerId); } catch (err) { /* (a pointer that is already gone) */ }
      e.preventDefault();                                // (no text selection, no focus jump while carrying it)
    });
    w.addEventListener("pointermove", e => {
      const g = walk.drag;
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (!g.moved && Math.hypot(dx, dy) < 4) return;
      if (!g.moved) { g.moved = true; walkCalm(); walkMood("held", true); w.classList.add("is-carried"); }
      walkMove(g.x0 + dx, g.y0 + dy, 0);
      const now = performance.now();
      g.pts.push({ x: walk.x, y: walk.y, t: now });
      while (g.pts.length > 2 && now - g.pts[0].t > WALK_FLING_MS) g.pts.shift();      // (the last moments of the carry: how fast it was thrown)
    });
    const drop = e => {
      const g = walk.drag;
      if (!g || e.pointerId !== g.id) return;
      walk.drag = null;
      walk.dragged = g.moved;
      if (!g.moved) return;
      walk.away = true;                                  // put down (or thrown, it slides to a stop): 메롱 there first, then back to its place
      walkFling(g, () => {
        walkMood("held", false);
        walkMood("tease", true);
        setTimeout(() => {
          walkMood("tease", false);
          const t = walkTarget(), r = t && t.b.getBoundingClientRect();
          if (r && r.width) walkMove(r.left + r.width / 2 - 15, r.top + r.height / 2 - 15, WALK_HOME);
          setTimeout(() => { walk.away = false; w.classList.remove("is-carried"); walkPlace(); }, walkStill() ? 0 : WALK_HOME * 1000);
        }, WALK_TEASE);
      });
    };
    w.addEventListener("pointerup", drop);
    w.addEventListener("pointercancel", drop);
    // a click on it (not a carry) is a click on the donut it stands for: the row's four numbers
    w.addEventListener("click", e => {
      e.stopPropagation();
      if (walk.dragged) { walk.dragged = false; return; }
      if (walk.btn) walk.btn.click();
    });
  }
  walkInit();
