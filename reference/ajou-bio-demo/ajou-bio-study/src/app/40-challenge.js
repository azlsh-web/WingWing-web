  /* ---------------- 도전: one question at a time ---------------- */
  // (new is called 안 푼 것만, not 이어하기: that name is the 이어서 도전 bar's, which picks up a 도전 left unfinished, 42-resume.js)
  const RUN_KIND = { all: ["전체", "푼 문제도 처음처럼 다시"], new: ["안 푼 것만", "아직 안 푼 문제만"], wrong: ["복습", "틀렸던 문제"],
    quiz: ["웹과제", "웹과제에 나온 문제만"], ai: ["AI출제", "이 사이트에서 만든 문제만"], ex: ["연습문제", "교재 장 끝 문제"] };
  // the 오답노트's 책갈피 list runs too: they have a name for the end screen but no place in area 7's chooser
  const RUN_EXTRA = { bm: ["책갈피"] };
  const runKindName = k => (RUN_KIND[k] || RUN_EXTRA[k] || ["도전"])[0];
  const isLeft = id => { const s = statusOf(id); return s === "new" || s === "retry"; };
  // The questions of a unit, a whole 절 or a whole 장 (scope key), in note order.
  // 복습 = the ones I got wrong at some point.
  function runSets(key) {
    const s = scopeOf(key);
    const qs = s ? scopeQs(s) : [];
    return { all: qs, new: qs.filter(q => isLeft(q.id)), wrong: qs.filter(q => everWrong(q.id)), quiz: qs.filter(isQuiz), ai: qs.filter(q => !isQuiz(q) && !isEx(q)) };
  }
  function startRun(ids, opt) {
    ids = ids.filter(id => byId[id]);
    if (!ids.length) return;
    stopRun();
    // 이어 하기 (42-resume.js) starts again at question i with what was already got and peeked, so the result screen counts the whole 도전
    run = { ids, i: Math.min(Math.max(opt.i | 0, 0), ids.length - 1), kind: opt.kind, from: opt.from, scope: opt.scope || null, home: opt.home || null, got: { ...opt.got }, peeks: { ...opt.peeks }, stash: {}, praise: {}, streak: 0, done: false,
      back: opt.back || null, reOpen: {} };
    backTo = null;
    closeTools();
    ui.view = opt.from; saveUi();
    enterRunQuestion();
    renderAll();
    toMainTop();
  }
  // A question I already answered shows up fresh in a 도전. Its old record comes back if I move on without checking an answer.
  function enterRunQuestion() {
    const id = run.ids[run.i];
    const q = byId[id];
    // the 목차 follows along: the question's unit, or the 절/장 the 도전 was started from
    const sc = run.from === "unit" && scopeOf(run.scope);
    const ql = leafOfQ(q);
    ui.ch = unitById[q.u].ch;
    if (!isExLeaf(ql)) ui.units[ui.ch] = sc && sc.kind !== "unit" && (sc.ch === ui.ch || sc.kind === "subj") ? sc.key : ql ? ql.key : q.u;      // (a 연습문제 has no page for the 목차 to follow to)
    saveUi();
    const s = statusOf(id);
    if (run.kind !== "one" && !(id in run.got) && (s === "right" || s === "wrong" || esUnsure(id))) {      // (a 서술형 graded 애매 too)
      run.stash[id] = { ...P[id] };
      forgetTry(id);
      P[id] = { ...P[id], pick: null, ok: null };
      saveCache();
      queueWrite(id);
    }
  }
  function leaveRunQuestion() {
    if (!run || run.done) return;
    const id = run.ids[run.i];
    const was = run.stash[id];
    autoStop();      // a countdown to the next question ends with this one
    delete run.stash[id];
    delete draft[id]; delete esShown[id];
    if (was && P[id] && P[id].tries === was.tries) { P[id] = was; forgetTry(id); saveCache(); queueWrite(id); }
  }
  function stopRun() { if (!run) return; leaveRunQuestion(); autoStop(); run = null; closePeek(); }
  // A choice made on the card waits for › : the same button grades it (see runSides), so nothing moves until it is checked.
  // (a 서술형: something written and not sent yet — › sends it to be graded, 33-essay.js)
  const runPicked = id => draft[id] !== undefined && (canPick(id) || (isEssayId(id) && esFresh(byId[id]) && !esBusy[id] && String(draft[id]).trim() !== ""));
  // auto: the 같이 풀기 host's own move on (target/fb-presence.js) — nothing is asked
  function runGo(step, auto) {
    if (!run || run.done) return;
    if (togLocked()) return;      // 같이 풀기 (target/fb-presence.js): the host moves the 도전; those following can't step through it
    if (peekOn()) closePeek();    // (the 컨닝창 is about this question: it goes down first)
    if (step === -1 && run.ids.length < 2) return;      // one question: there is nothing before it
    if (step === 1 && run.kind !== "one" && runPicked(run.ids[run.i])) { const id = run.ids[run.i]; if (isEssayId(id)) essaySend(id); else check(id); return; }
    const j = run.i + step;
    const n = run.ids.length;
    // (another question: a memo or an answer being written on this one, or a 펫쌤 answer for another box, is asked about first, 23-side.js)
    if (!auto && typeLeaveAsk(() => runGo(step), { toQ: j < n ? run.ids[(j + n) % n] : null })) return;
    leaveRunQuestion();
    if (j >= n) { run.done = true; closePeek(); }      // the result screen (only after the last question I picked, however many boxes they span)
    else { run.i = (j + n) % n; enterRunQuestion(); }       // ← on the first question goes round to the last
    renderAll();
    toMainTop();
    const f = $("main").querySelector(run.done ? ".run-end-acts button" : ".q input:not([disabled])");
    if (f) f.focus({ preventScroll: true });
  }
  const runShowsEnd = () => !!run && run.done;
  // 그만하기 / 돌아가기: back where the 도전 started — the 개념 정리 of the unit (절, 장) I was in, or the 오답노트 at that question.
  // A unit started from its title on a 절/장 page goes back to that page, at that unit.
  // 나가기 (2026-10-11 사용자): back exactly where 도전 was pressed — the 목차's range and folds, the box on show, how far it was scrolled, area 6's window
  // (runBackSnap, taken by startPractice)
  function runBackSnap() {
    const m = $("main"), r = $("rail");
    return { ui: JSON.parse(JSON.stringify(ui)), fold: { ...secFold }, top: (m && m.scrollTop) || 0, rail: (r && r.scrollTop) || 0, side: sideNow() };
  }
  function runBackTo(b) {
    stopRun();
    Object.keys(ui).forEach(k => { delete ui[k]; });
    Object.assign(ui, JSON.parse(JSON.stringify(b.ui)));
    secFold = { ...b.fold };
    saveUi();
    renderAll();
    if (["memo", "sup", "ex"].includes(b.side) && sideNow() !== b.side) sideShow(b.side);
    const put = () => { const m = $("main"), r = $("rail"); if (m) m.scrollTop = b.top; if (r) r.scrollTop = b.rail; tocScopeDraw(); };
    put();
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(put);      // (once more after the pictures and math took their place)
    freshGo();
  }
  function endRun() {
    if (!run) return;
    if (run.back) { runBackTo(run.back); return; }
    const id = run.ids[Math.min(run.i, run.ids.length - 1)], from = run.from, unit = run.scope;
    const home = from === "unit" && run.home && scopeOf(run.home);
    stopRun();
    ui.view = from;
    // (one box at a time: a unit's 도전 started on a 절/장 page goes back to that unit's first box)
    const us = home && scopeOf(unit), lf = us && (us.leaf || us.leaves[0]);
    if (home) { if (home.kind !== "subj") ui.ch = home.ch; ui.units[ui.ch] = home.key; if (lf && us !== home && pageBoxes(home).includes(lf)) ui.at = lf.key; }
    saveUi();
    renderAll();
    const el = (from === "wrong" ? $("nb-" + id) : lf && $("main").querySelector ? $("main").querySelector(`[data-leaf="${lf.key}"]`) : null);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: from === "wrong" ? "center" : "start" }); else toMainTop();
    freshGo();      // a newer build waiting (84-fresh.js) is taken up here, with nothing left running
  }
  function runTally() {
    const ids = run.ids;
    let right = 0, wrong = 0, unsure = 0, fixed = 0;      // (unsure: a 서술형 the AI graded 애매 — in neither count, not skipped either; fixed: wrong first, then right — yellow, 2026-10-16 사용자)
    ids.forEach(id => { if (run.got[id] === "right") right++; else if (run.got[id] === "wrong") wrong++; else if (run.got[id] === "unsure") unsure++; else if (run.got[id] === "fixed") fixed++; });
    return { n: ids.length, right, wrong, unsure, fixed, skip: ids.length - right - wrong - unsure - fixed, peek: ids.filter(id => run.peeks[id]).length };
  }
  // the card in 5 (its memo is the memo window's: area 6, app/23-side.js)
  const runRow = (q, card) => card;
  function renderRun() {
    if (runShowsEnd()) { renderRunEnd(); return; }
    const id = run.ids[run.i], q = byId[id];
    const n = run.ids.length;
    if (run.kind === "one") {
      $("main").innerHTML = `<section class="run-head"><div class="run-top"><p class="uhead-sec">문제 보기</p>` +
        `<button type="button" class="link" data-act="run-stop">${runBack()} 돌아가기</button></div></section>` +
        runRow(q, `<article class="q run-q" id="q-${id}" data-id="${id}">${cardInner(q)}</article>`);
      return;
    }
    // (how far it has gone is area 2's 진행도: the dots of the box with 펫쌤 on the question's dot, 44-runprog.js)
    let h = `<section class="run-head" aria-label="도전 · ${runKindName(run.kind)} · ${n}문제 중 ${run.i + 1}번째" hidden></section>`;
    // (the pen works on the card before its answer too, 2026-10-22 사용자 — only 펫쌤에게 질문 waits for the answer: 50-marks.js penAskWhy)
    h += runRow(q, `<div class="run-stage"><div class="run-side" id="runPrev"></div><article class="q run-q" id="q-${id}" data-id="${id}">${cardInner(q)}</article><div class="run-side" id="runNext"></div></div>`);
    $("main").innerHTML = h;
    runSides(q);
  }
  const runBack = () => (run.from === "wrong" ? "오답노트로" : "개념 정리로");
  // ‹ 이전 and 정답 확인 / 건너뛰기 / 다음 문제 / 결과 보기 › are area 2's (#runBar, runBarSync); the hidden #runPrev / #runNext strips keep the same words for the scripts.
  // They never move: only the next one's wording and colour follow the card (runSides, also called when the card redraws and when a choice is made).
  const sideBtn = (act, cls, arrow, text, off) => `<button type="button" class="btn side-btn ${cls}" data-act="${act}" aria-label="${text}" title="${text}"${off ? " disabled" : ""}>` +
    `<span class="side-in"><span class="side-arrow" aria-hidden="true">${arrow}</span><span class="side-txt">${text}</span></span></button>`;
  // › says what it will do: a choice is picked → 정답 확인; the answer is open, or I missed and have not picked again → 다음 문제; nothing done → 건너뛰기.
  // (‹'s words cut short on #runBar: prevShort)
  function runNavText(q) {
    const open = answerOpen(q.id), last = run.i === run.ids.length - 1, picked = runPicked(q.id);
    const solo = run.ids.length < 2, back = run.i || solo;
    const next = picked ? "정답 확인" : last ? "결과 보기" : open || isChecked(q.id) ? "다음 문제" : "건너뛰기";
    // area 2's buttons (2:1): an arrow and a short word — ‹ 이전 (the first question: ‹ 끝으로, round to the last) · 건너뛰기 » / 다음 › / 결과 › / 확인 ✓
    const nextShort = { "정답 확인": "확인", "결과 보기": "결과", "다음 문제": "다음", "건너뛰기": "건너뛰기" }[next];
    const nextIcon = next === "건너뛰기" ? "»" : next === "정답 확인" ? "✓" : "›";
    return { prev: back ? "이전" : "마지막 문제로", prevShort: back ? "이전" : "끝으로", prevOff: solo, go: picked || open, next, nextShort, nextIcon };
  }

  function runSides(q) {
    const t = runNavText(q);
    const p = $("runPrev"), n = $("runNext");
    if (p) p.innerHTML = sideBtn("run-prev", "btn-ghost", "‹", t.prev, t.prevOff);
    if (n) n.innerHTML = sideBtn("run-next", t.go ? "btn-primary" : "btn-ghost", "›", t.next);
    updateAreaBtns();      // ‹ › in area 2 follow the card
  }
  // 문제 보기 (one question from a list): the bottom row goes back to where it came from, with the card's own buttons.
  function runNav(mid) {
    return `<div class="run-nav"><button type="button" class="btn btn-ghost nav-prev" data-act="run-stop">← ${runBack()}</button>${mid ? `<div class="run-mid">${mid}</div>` : ""}</div>`;
  }
  function renderRunEnd() {
    const t = runTally();
    const cheer = t.skip === t.n ? "한 문제도 안 풀고 끝났어요. 다음엔 진짜로 도전!" : mentOf(t.right, t.n);
    // 도전결과창: the words · the counts, then every question of the 도전 under its 목차 names (runEndList). 나가기 (area 3) leaves it at once
    $("main").innerHTML = `<section class="run-end"><p class="uhead-sec">도전 끝 · ${runKindName(run.kind)}</p><h2>${t.n}문제 중 ${t.right}문제를 한 번에 맞혔어요</h2>` +
      `<p class="run-cheer">${cheer}</p>` +
      `<ul class="run-tally"><li class="ok"><b>${t.right}</b>맞힌 문제</li>${t.fixed ? `<li class="warn"><b>${t.fixed}</b>고쳐서 맞힌 문제</li>` : ""}<li class="bad"><b>${t.wrong}</b>틀린 문제</li>${t.unsure ? `<li class="warn"><b>${t.unsure}</b>애매한 문제</li>` : ""}<li><b>${t.skip}</b>건너뛴 문제</li><li class="cheat"><b>${t.peek}</b>컨닝</li></ul>` +
      `<div class="re-list" id="reList">${runEndList()}</div></section>`;
    Object.keys(run.reOpen).forEach(id => { const c = reConEl(id); if (c) conFocus(c, (byId[id] || {}).rg || [], c); });
  }
  /* The result list (2026-10-11 사용자): the 목차 names over the questions as plain lines — 장 · N.M · N.M.K · box, a level by its type size and
     indent only (no toggles) — and per question one row: number (press: yellow = 책갈피; its rim = right / wrong / 애매 in this 도전, run.got —
     2026-10-12 사용자: only there) | the question | 문제 보기 (the card in area 6, app/23-side.js "rq") | 개념에서 보기 (the box's notes right under
     the row). 같이 풀기: the others' answers, not mine (my rims say it) — area 6's table (a phone: a line in each row), target/fb-presence.js coopPaint / coopStrip. */
  function reLevels(q) {
    const l = leafOfQ(q), u = unitById[q.u], ch = l ? l.ch : u ? u.ch : "";
    const out = [];
    if (chById[ch] && bookCh[ch]) out.push(["c:" + ch, `${chLab(chById[ch])} ${bookCh[ch].name}`, 1]);
    if (l && l.sec) out.push([l.sec.key, `${l.sec.code} ${l.sec.name}`, 2]);
    if (l && l.nmk && !l.nmk.flat && l.nmk.items.length) out.push([l.nmk.key, `${l.nmk.code} ${l.nmk.name}`, 3]);
    out.push([l ? l.key : "u:" + q.u, l ? leafFull(l) : u ? unitLabel(u) : "", 4]);
    return out;
  }
  // a question's box, its notes (titles too), for 개념에서 보기 and the 컨닝창; a box with no notes (연습문제): its unit's 개념 정리
  function qConHtml(q) {
    const l = leafOfQ(q);
    if (l && l.parts.length) return l.parts.map(p => titlesOf(p.c).map(t => `<p class="cb-title">${esc(t)}</p>`).join("") + notesBox(partD(p))).join("");
    const u = unitById[q.ru] || unitById[q.u];
    return u ? `<div class="study-body notes" data-ch="${u.ch}" data-unit="${u.id}" data-card="">${studyOf(u.id)}</div>` : "";
  }
  // the question's words for its row (inline looks only: no figures, no blocks)
  const reText = q => String(q.q || "").replace(/<(?!\/?(b|i|em|strong|sub|sup|span)\b)[^>]*>/g, "");
  function reRow(q) {
    const id = q.id, open = !!run.reOpen[id], see = sideNow() === "rq" && rqId === id;
    return `<li class="re-q" data-id="${id}" data-re="${id}">${starBtn(q)}<p class="re-t">${reText(q)}</p>` +
      `<button type="button" class="re-b re-see" data-act="re-see" aria-pressed="${see}">문제 보기</button>` +
      `<button type="button" class="re-b re-cb" data-act="re-con" aria-expanded="${open}" aria-pressed="${open}">개념에서 보기</button>` +
      coopStrip(id) + (open ? `<div class="re-con" id="rc-${id}">${qConHtml(q)}</div>` : "") + `</li>`;
  }
  function runEndList() {
    let h = "", prev = [], inList = false;
    run.ids.forEach(id => {
      const q = byId[id];
      if (!q) return;
      const lv = reLevels(q);
      let k = 0;
      while (k < lv.length && k < prev.length && lv[k][0] === prev[k][0]) k++;
      if (k < lv.length || !inList) {
        if (inList) h += `</ol>`;
        lv.slice(k).forEach(([, name, n]) => { h += `<p class="re-h lv${n}">${esc(name)}</p>`; });
        h += `<ol class="re-qs">`;
        inList = true;
      }
      prev = lv;
      h += reRow(q);
    });
    return h + (inList ? `</ol>` : "");
  }
  const reConEl = id => (typeof $("main").querySelector === "function" ? $("main").querySelector(`#rc-${id}`) : null);
  // 개념에서 보기: the box right under its row, or folded away again (the rest of the list is left as it is)
  function reConTap(id) {
    if (!runShowsEnd() || !byId[id]) return;
    if (run.reOpen[id]) delete run.reOpen[id]; else run.reOpen[id] = true;
    const li = typeof $("main").querySelector === "function" ? $("main").querySelector(`.re-q[data-re="${id}"]`) : null;
    if (!li || typeof li.insertAdjacentHTML !== "function") { renderMain(); return; }
    const b = li.querySelector('[data-act="re-con"]'), old = reConEl(id);
    if (old) old.remove();
    if (b) { b.setAttribute("aria-expanded", String(!!run.reOpen[id])); b.setAttribute("aria-pressed", String(!!run.reOpen[id])); }
    if (!run.reOpen[id]) { if (sideNow() === "co") coopPaint(); return; }
    li.insertAdjacentHTML("beforeend", `<div class="re-con" id="rc-${id}">${qConHtml(byId[id])}</div>`);
    const c = reConEl(id);
    if (canPaint()) paintMarks(c);
    richPaint(c);
    conFocus(c, byId[id].rg || [], c);
    if (sideNow() === "co") coopPaint();      // (the rows under it moved: the table follows)
  }
  // the question's part of a box tinted, scrolled to inside its own scroller (never the page around it)
  function conFocus(box, roots, scroller) {
    if (!box || typeof box.querySelector !== "function" || !roots.length) return;
    const els = [];
    roots.forEach(r => {
      const el = box.querySelector(`[data-sec="${r}"]`) || box.querySelector(`[data-b="${r}"]`);
      if (el) els.push(el); else box.querySelectorAll(`[data-b^="${r}."]`).forEach(x => els.push(x));
      // a pack box's heading (data-sec, WingWing lib/secmatch.js): its whole part — what follows it up to the next heading as high (2026-10-16 사용자)
      if (el && /^H[4-6]$/.test(el.tagName || "") && el.hasAttribute && el.hasAttribute("data-sec")) {
        const lv = +el.tagName[1];
        for (let n = el.nextElementSibling; n && !(/^H[4-6]$/.test(n.tagName) && +n.tagName[1] <= lv); n = n.nextElementSibling) els.push(n);
      }
    });
    els.forEach(el => el.classList.add("n-focus"));
    if (!els.length || !scroller || !scroller.getBoundingClientRect) return;
    scroller.scrollTop += els[0].getBoundingClientRect().top - scroller.getBoundingClientRect().top - 40;
  }
  // the number pressed in the list: only its circle is drawn again
  function reStar(id) {
    const m = $("main");
    if (!byId[id] || typeof m.querySelectorAll !== "function") return;
    m.querySelectorAll(`.re-q[data-re="${id}"] .q-star`).forEach(b => { b.outerHTML = starBtn(byId[id]); });
  }

  /* 컨닝 (before the answer shows): the question's box, read only, for a few seconds, then back to the question.
     컨닝 페이퍼 (after it shows): the same with no time limit, and the pen works there as in the box.
     2026-10-11 사용자: not a window in the middle any more but a sheet from the screen's bottom over 5 · 6 (a phone: the whole width), round on top,
     like a reels comment sheet: it covers the 도전창 (which keeps its size), half the screen high at first; its grip line only sets the height —
     dragged down it stops at PEEK_MIN, a press on it does nothing (2026-10-11 사용자: "드래그해서 영역 범위만 조절"). Under the grip the time left, a bar only; then the box's 개념창 | its 메모창 — everyone's memos (52-memowin.js).
     It goes down when the time is up, on Esc, on a press outside it or on 펫쌤 again. */
  const PEEK_SECS = 10;
  const PEEK_MAX = 3;          // 컨닝 per question in one 도전
  const PEEK_MIN = 120;        // px: the lowest the grip takes the sheet (the grip, the time bar and a few lines of the box still show)
  let peekTimer = 0, peekOutT = 0;
  let peekRg = [];            // the question's part of the box, kept tinted while the sheet is open
  const peekOn = () => !!$("peekNotes").dataset.q;      // (open = it holds a question; going down = not any more)
  function peekH(h) {
    const d = $("peek"), max = (window.innerHeight || 800) - (areaWide() ? 12 : 8);
    if (d.style && typeof d.style.setProperty === "function") d.style.setProperty("--ph", Math.round(Math.max(PEEK_MIN, Math.min(h, max))) + "px");
  }
  function openPeek(id) {
    const q = byId[id];
    if (!q) return;
    autoCancel();      // the 컨닝창 opening stops a countdown to the next question
    const free = !run, ro = !answerOpen(id), cheat = !free && ro;
    if (cheat && (run.peeks[id] || 0) >= PEEK_MAX) return;
    if (cheat) { run.peeks[id] = (run.peeks[id] || 0) + 1; updateAreaBtns(); }
    closeTools();
    const l = leafOfQ(q), d = $("peek"), box = $("peekNotes"), memo = $("peekMemo");
    $("peekTitle").textContent = free ? "개념 보기" : cheat ? "컨닝 중" : "컨닝 페이퍼";
    if (d.classList) d.classList.toggle("is-edit", !ro);
    box.dataset.q = id;
    if (ro) { box.setAttribute("data-ro", "1"); box.dataset.roWhy = "컨닝 중에는 표시할 수 없어요"; } else box.removeAttribute("data-ro");      // (50-marks.js penRoWhy)
    box.innerHTML = qConHtml(q);
    if (canPaint()) paintMarks(box);
    richPaint(box);
    // its 메모창: the box's — everyone's memos on that 개념 (2026-10-11 사용자: the question's own memos are in area 6 anyway)
    const key = l && l.parts.length ? "c:" + l.key : "";
    memo.hidden = !key;
    if (key && typeof memoWinRender === "function") memoWinRender(memo, key, { ro: ro }); else memo.innerHTML = "";      // (read only until the answer is open)
    clearTimeout(peekOutT);
    if (d.hidden) {
      if (d.style && typeof d.style.removeProperty === "function") d.style.removeProperty("--ph");      // (half the screen, each time it opens)
      d.hidden = false;
      if (d.classList && !reduceMotion) { d.classList.remove("is-out", "is-in"); void d.offsetWidth; d.classList.add("is-in"); }
    }
    peekRg = q.rg || [];
    conFocus(box, peekRg, $("peekCon"));
    rpSayHide();
    clearInterval(peekTimer);
    $("peekBarBox").hidden = !cheat;
    $("peekTime").textContent = "";
    if (!cheat) return;
    const end = Date.now() + PEEK_SECS * 1000;
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      $("peekTime").textContent = `${Math.ceil(left / 1000)}초`;
      $("peekBar").style.width = (left / (PEEK_SECS * 10)).toFixed(1) + "%";
      if (!left) closePeek();
    };
    tick();
    peekTimer = setInterval(tick, 200);
  }
  function closePeek() {
    clearInterval(peekTimer);
    peekTimer = 0;
    const d = $("peek");
    if (!d.hidden) {
      if (d.classList && !reduceMotion && typeof window.requestAnimationFrame === "function") {
        d.classList.remove("is-in"); d.classList.add("is-out");
        clearTimeout(peekOutT);
        peekOutT = setTimeout(() => { d.hidden = true; d.classList.remove("is-out"); }, 220);
      } else d.hidden = true;
    }
    peekDone();
  }
  // Tidy up after the sheet goes down: the pen's toolbar closes, the memo list is area 6's again (if it shows), the 진행도's 펫쌤 has the focus.
  function peekDone() {
    clearInterval(peekTimer);
    peekTimer = 0;
    const box = $("peekNotes");
    if (!box.dataset.q) return;       // already done
    closeTools();
    box.innerHTML = "";
    delete box.dataset.q;
    if (mwShown && mwShown.el === $("peekMemo")) mwShown = null;
    $("peekMemo").innerHTML = "";
    if (sideNow() === "memo") memoWinPaint(true);
    if (!run || run.done) return;
    updateAreaBtns();
    const b = typeof $("runBar").querySelector === "function" ? $("runBar").querySelector('[data-run-btn="peek"]') : null;
    if (b && b.focus) b.focus({ preventScroll: true });
  }
  // A mark made in the 컨닝 페이퍼: the box drawn again there, keeping the question's part tinted.
  function repaintPeek() {
    const box = $("peekNotes"), id = box.dataset.q;
    if (!peekOn() || !id || !byId[id] || !canPaint()) return;
    const c = $("peekCon"), st = c.scrollTop;
    box.innerHTML = qConHtml(byId[id]);
    paintMarks(box);
    richPaint(box);
    conFocus(box, peekRg, null);
    c.scrollTop = st;
  }
  // the grip: dragged (a mouse or a finger) or ↑ ↓ — the sheet's height only, never closing it (down to PEEK_MIN; a press = nothing).
  // It closes when the time is up, on 펫쌤 again, on Esc or on a press outside it
  if (typeof document.addEventListener === "function" && typeof window.requestAnimationFrame === "function") {
    const g = $("peekGrip");
    let dr = null;
    g.addEventListener("pointerdown", e => {
      if (e.button > 0) return;
      e.preventDefault();
      dr = { y0: e.clientY, h0: $("peek").getBoundingClientRect().height, id: e.pointerId };
      try { g.setPointerCapture(e.pointerId); } catch (x) { /* the moves still come */ }
      g.classList.add("is-drag");
    });
    g.addEventListener("pointermove", e => { if (dr && e.pointerId === dr.id) peekH(dr.h0 - (e.clientY - dr.y0)); });
    const end = e => {
      if (!dr || (e && e.pointerId !== dr.id)) return;
      dr = null;
      g.classList.remove("is-drag");
    };
    g.addEventListener("pointerup", end);
    g.addEventListener("pointercancel", end);
    g.addEventListener("keydown", e => {
      const k = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
      if (!k) return;
      e.preventDefault();
      peekH($("peek").getBoundingClientRect().height + k * 48);
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !peekOn() || e.defaultPrevented || e.isComposing) return;
      if (!tool.hidden || !pop.hidden) return;              // (the pen's toolbar takes that Esc first)
      e.preventDefault();
      closePeek();
    });
    // a press outside it puts it down (its time, Esc and 펫쌤 again too) — 2026-10-12 사용자
    document.addEventListener("pointerdown", e => {
      const t = e.target;
      if (!peekOn() || !t || !t.closest) return;
      if (t.closest('#peek, #mkTool, #mkPop, #colBar, dialog, [data-run-btn="peek"]')) return;
      closePeek();
    }, true);
  }
