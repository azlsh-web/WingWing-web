  /* ---------------- actions ---------------- */
  function commit(id, rec) { P[id] = rec; saveCache(); queueWrite(id); refresh(id); }

  // The ★ turns yellow only for a 복습 right at once: a question missed before this 문제집 도전, and this 도전's first check of it
  // (missed again in this try, then right: the rim stays red).
  const revFirst = id => !!(run && run.from === "wrong" && !run.done && run.ids[run.i] === id && !(id in run.got) && (run.stash[id] || {}).wrongs > 0);
  function check(id) {
    const pick = draft[id];
    if (pick === undefined || !canPick(id)) return;
    const q = byId[id];
    if (q.essay || (!q.short && misses(q).has(pick))) return;
    if (togHold(id)) return;                      // 같이 풀기 (target/fb-presence.js): graded once everyone on the question has picked
    const prev = P[id] || blank();
    const again = isChecked(id);                  // a pick still stands: this check goes on with the same attempt (복습 횟수 counts only fresh ones)
    if (again && !q.short) (ruledOut[id] = ruledOut[id] || {})[prev.pick] = true;   // checking again after a wrong pick
    const ok = q.short ? shortJudge(q, pick).ok : pick === q.a;
    if (q.short) shortTxt[id] = String(pick);     // 단답 (31-short.js): the typed text stays on the card; the record keeps pick 0 = right, 1 = wrong
    const rev = ok && (revFirst(id) ? true : prev.rev === true);      // right at the first pick in a 문제집 도전 after being wrong before it: the ★'s rim goes yellow (a wrong check clears it)
    delete draft[id];
    if (run && !run.done && run.ids[run.i] === id && !(id in run.got)) {      // a 도전 counts the first check
      run.got[id] = ok ? "right" : "wrong";
      praiseStart(id, ok);
    } else if (ok && run && !run.done && run.ids[run.i] === id && run.got[id] === "wrong") run.got[id] = "fixed";      // wrong first, then right: a yellow dot, not red (2026-10-16 사용자)
    petReact(id, ok, () => starRedraw(id));       // the number (펫쌤) reacts, then turns into its circle (in the 도전창 the 진행도's 펫쌤 reacts instead)
    rpHit(id, ok);
    commit(id, { ...prev, pick: q.short ? (ok ? 0 : 1) : pick, ok, tries: prev.tries + 1, wrongs: prev.wrongs + (ok ? 0 : 1), miss: ok ? prev.miss : q.short ? 1 : pick, at: new Date().toISOString(), luck: false, rev });
    if (!ok) { const card = $("q-" + id); const next = card && card.querySelector("input:not([disabled]),textarea.sh-in:not([disabled])"); if (next) next.focus({ preventScroll: true }); }
    else if (run) { const nb = $("runBar").querySelector('[data-run-btn="fwd"]'); if (nb) nb.focus({ preventScroll: true }); }
  }
  function reveal(id) {
    if (answerOpen(id)) return;
    if (!isChecked(id)) {
      // a 단답 can show its answer before any try (2026-10-16 사용자: "정답을 그냥 보는 버튼도 있어야 해"): it counts as a wrong try — red in a 도전
      const q = byId[id];
      if (!q || !q.short || !canPick(id)) return;
      const prev = P[id] || blank();
      if (run && !run.done && run.ids[run.i] === id && !(id in run.got)) run.got[id] = "wrong";
      revealed[id] = true;
      delete draft[id];
      commit(id, { ...prev, pick: 1, ok: false, tries: prev.tries + 1, wrongs: prev.wrongs + 1, miss: 1, at: new Date().toISOString(), luck: false, rev: false });
      rpHit(id, false);
      return;
    }
    revealed[id] = true;
    delete draft[id];
    refresh(id);
    const card = $("q-" + id);
    const btn = card && card.querySelector('[data-act="retry"]');
    if (btn) btn.focus();
  }
  function forgetTry(id) { delete revealed[id]; delete ruledOut[id]; delete draft[id]; delete esShown[id]; delete esErr[id]; delete shortTxt[id]; delete shHint[id]; }
  // (서술형: my answer goes to the AI to be graded — 33-essay.js essaySend / esGrade)
  // Redraw one card; an open memo editor keeps its focus and cursor across the redraw.
  function redrawCard(id, focusSel) {
    mwChanged();                     // (the 메모창 of a question: its answer may be open now, 52-memowin.js)
    const card = $("q-" + id);
    if (!card) return;
    const typing = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.memo === id ? document.activeElement : null;
    const sel = typing ? [typing.selectionStart, typing.selectionEnd] : null;
    card.innerHTML = cardInner(byId[id]);
    edFitAll(card);
    richPaint(card);
    memoWinPaint(true);              // (the question's memo is in the memo window, app/23-side.js)
    const side = $("memoWinBody");
    if (run) runSides(byId[id]);
    const find = s => card.querySelector(s) || (side && side.querySelector ? side.querySelector(s) : null);
    const el = focusSel ? find(focusSel) : typing ? find(`[data-memo="${id}"]`) : null;
    if (!el) return;
    el.focus();
    if (sel && el.setSelectionRange) el.setSelectionRange(sel[0], sel[1]);
  }

  /* memos: the memo window's 메모 쓰기 opens the box (with the saved text); 저장 keeps what is typed and closes it (an empty box deletes the memo) */
  function openMemo(id) {
    if (!byId[id] || memoEdit[id] !== undefined) return;
    if (sideKind !== "memo") sideShow("memo");
    memoEdit[id] = M[id] ? M[id].text : "";
    redrawCard(id, `[data-memo="${id}"]`);
  }
  function saveMemo(id) {
    if (memoEdit[id] === undefined) return;      // (no box open)
    const text = memoEdit[id].trim().slice(0, MEMO_MAX);
    delete memoEdit[id];
    if (text === (M[id] ? M[id].text : "")) return redrawCard(id);      // (nothing changed: the box just closes)
    if (text) M[id] = { text, at: new Date().toISOString(), local: true };      // "local" until the account sends it back
    else delete M[id];
    saveMemoCache();
    queueMemo(id);
    redrawCard(id);
  }
  /* 책갈피 */
  function toggleBookmark(id) {
    if (!byId[id]) return;
    if (B[id]) delete B[id]; else B[id] = { at: new Date().toISOString(), local: true };      // "local" until the account sends it back
    saveBmCache();
    queueBm(id);
    if (run && runShowsEnd()) reStar(id);      // (the result list's number; the card in area 6 below, if it is that question)
    if (run) redrawCard(id, '[data-act="bookmark"]'); else refresh(id);      // the card's button, or the 오답노트 list
  }
  // Wide screens: #main scrolls on its own inside the frame (the window stays put); on a phone the window scrolls.
  function mainScrolls() { return typeof getComputedStyle === "function" && /^(auto|scroll)$/.test(getComputedStyle($("main")).overflowY); }
  function toMainTop(smooth) {
    if (mainScrolls()) { const m = $("main"); if (m.scrollTop > 0) m.scrollTo ? m.scrollTo({ top: 0, behavior: smooth && !reduceMotion ? "smooth" : "auto" }) : (m.scrollTop = 0); return; }
    const top = $("main").getBoundingClientRect().top + window.scrollY - 12;
    if (window.scrollY > top) window.scrollTo({ top, behavior: smooth && !reduceMotion ? "smooth" : "auto" });
  }
  // Open a unit, a whole 절 or a whole 장 (scope key) from the 목차.
  function goScope(key, instant) {
    const s = scopeOf(key);
    if (!s) return;
    if (leaveAsk(() => goScope(key, instant))) return;      // (out of the 도전창, or away from a memo being written: asked first, 23-side.js)
    stopRun();
    // (the whole subject: the page stays in the chapter it is in — its boxes run through every chapter)
    ui.view = "unit"; if (s.kind !== "subj") ui.ch = s.ch; ui.units[ui.ch] = key; ui.at = null; saveUi();      // (the row's first box)
    // coming to a unit (or an N.M.K 절) from elsewhere opens the chapter and the N.M row it is under so it shows (unless I closed them myself)
    if (s.kind !== "subj" && !(("c:" + s.ch) in secFold)) secFold["c:" + s.ch] = true;
    if (s.secKey && !(s.secKey in secFold)) secFold[s.secKey] = true;
    backTo = null;
    renderAll();
    toMainTop(!instant);
  }
  // "문제 보기": that question by itself, as I left it — answer and notes showing — with a way back.
  function gotoQuestion(id) {
    if (!byId[id]) return;
    startRun([id], { kind: "one", from: "unit", scope: byId[id].u });
  }
  /* 도전 (area 3; a phone: the middle of row 1) = every question of the 목차 row on screen (a chapter's: its 연습문제 too), in page order, always from the start.
     Nothing is asked before it starts (2026-10-08 사용자: no 처음부터 / 이어하기, no 웹과제 / AI출제 / 전체); the result shows once all of them are done.
     In a 도전 (the 도전창) 펫쌤 보충 설명 · 예제 · 도전 are one 나가기, and area 2 (a phone: the top of row 2) has ‹ · 컨닝 · › (#runBar).
     오픈북 (45-openbook.js): the questions of what the 개념창 shows — 하나씩: the box on the page (as 펫쌤 보충 설명 · 예제), 모두: the whole subject (2026-10-22 사용자);
     a 목차 toggle pressed (장 · N.M · N.M.K): every question of its boxes, either way, while the page is on one of them (2026-10-22 사용자, as 도전) */
  function pracScope() {
    if (run) return null;
    const all = look.ob === "on" && scopeOf(SUBJ_SCOPE);
    if (!all) return curScope();
    const b = boxCur(), p = obPick && scopeOf(obPick);
    // 목차에서 고른 줄(box · 절 · 장)의 문제만, 페이지가 그 안에 있는 동안 — box 를 골랐으면 그 box 만 (2026-10-23 사용자)
    if (p && b && (p.kind === "unit" || p.kind === "sec" || p.kind === "ch") && p.leaves.includes(b)) return p;
    if (boxesAll()) return all;
    return b ? scopeOf(b.key) : all;
  }
  const pracQs = () => { const s = pracScope(); return s ? scopeQs(s) : []; };
  function startPractice() {
    if (run && run.kind !== "one") { runLeaveAsk(); return; }
    const s = pracScope(), qs = pracQs();
    if (!qs.length) return;
    if (typeLeaveAsk(startPractice)) return;
    ppOpen(qs, ids => startRun(ids, { kind: "all", from: "unit", scope: s.key, back: runBackSnap() }));      // (나가기 comes back to here)
  }
  // the 도전 고르기 window (#prSet): 전체 · 틀린 것 · 별표(책갈피) 가운데 고르고 시작 (2026-10-23 사용자) — 틀린 것과 별표를 같이 고르면
  // 둘의 합집합. 어느 장·과목에서나, 오픈북(45-openbook.js)에서도 늘 같은 창을 띄운다(없는 쪽은 0 으로 흐리게). 고른 것은 이번 방문 동안 남는다
  const ppSel = { all: true, wrong: false, star: false };
  let ppSets = null, ppGo = null;
  const ppKeep = (qs, sel) => sel.all ? qs : qs.filter(q => (sel.wrong && everWrong(q.id)) || (sel.star && !!B[q.id]));
  function ppOpen(qs, go) {
    const wrong = qs.filter(q => everWrong(q.id)), star = qs.filter(q => B[q.id]);
    const d = $("prSet");
    if (window.__WB_TEST__ || !d || typeof d.showModal !== "function") { go(qs.map(q => q.id)); return; }      // (the smoke tests' page: at once, every question)
    ppSets = { all: qs, wrong, star };
    ppGo = go;
    if (!wrong.length) ppSel.wrong = false;
    if (!star.length) ppSel.star = false;
    if (!ppSel.wrong && !ppSel.star) ppSel.all = true;
    ppPaint();
    openDialog(d);
  }
  const ppIds = () => ppSel.all ? ppSets.all.map(q => q.id) : ppSets.all.filter(q => (ppSel.wrong && ppSets.wrong.includes(q)) || (ppSel.star && ppSets.star.includes(q))).map(q => q.id);
  function ppPaint() {
    const d = $("prSet");
    d.querySelectorAll("[data-pp]").forEach(b => {
      const k = b.dataset.pp;
      if (k === "x") return;
      if (k === "go") { const n = ppIds().length; b.disabled = !n; b.textContent = `문제 ${n}개 도전`; return; }
      b.setAttribute("aria-pressed", String(!!ppSel[k]));
      b.disabled = !ppSets[k].length;
      b.querySelector(".cnt").textContent = String(ppSets[k].length);
    });
  }
  function ppTap(k) {
    if (!ppSets) return;
    const d = $("prSet");
    if (k === "go") { const ids = ppIds(), go = ppGo; ppSets = ppGo = null; closeDialog(d); if (ids.length && go) go(ids); return; }
    if (k === "x") { ppSets = ppGo = null; closeDialog(d); return; }
    if (k === "all") { ppSel.all = true; ppSel.wrong = ppSel.star = false; }
    else { ppSel[k] = !ppSel[k]; ppSel.all = !ppSel.wrong && !ppSel.star; }
    ppPaint();
  }
  // a wide screen (over 900px) or a phone; the smoke tests' page has no width (a phone).
  // In a browser it asks the media query the CSS uses (the phone layout is max-width:900px): reading innerWidth right after a big box is drawn
  // makes the browser lay the whole page out there and then (컴그학습공동체 1회차: 0.85s at 4× CPU, 2026-10-18); a media query does not.
  const AREA_MQ = typeof window.matchMedia === "function" && typeof MediaQueryList === "function" ? window.matchMedia("not all and (max-width: 900px)") : null;
  const areaWide = () => (AREA_MQ ? AREA_MQ.matches : typeof window.innerWidth === "number" && window.innerWidth > 900);
  // area 3 (a phone: rows 1 and 3) and area 2 in a 도전, after every page draw and every answer: 도전, or in the 도전창 나가기 there and ‹ · 컨닝 · › in area 2
  const boxQuestionsSoon = l => !!l && l.units.length > 0 && l.units.every(u => u.questionsSoon) && !l.qs.length &&
    !checksFor({ group: boxGroup(l) }).length && !petCardsOfLeaf(l).length;
  function updateAreaBtns() {
    const live = !!run && run.kind !== "one", n = pracQs().length;
    const b = $("prBtn"), soon = !run && boxQuestionsSoon(boxCur(curScope()));
    const tag = $("prSoon");
    if (tag) tag.hidden = !soon;
    b.disabled = !live && !n && sideNow() !== "ob";      // (오픈북 하나씩 on a box with no questions: its window stays, and this closes it)
    b.title = soon ? "Coming Soon" : n ? `이 목차의 문제 ${n}개를 처음부터 풀기` : "여기에는 풀 문제가 없어요";
    // on its top right: how many of them I have not solved yet, none once all are (2026-10-22 사용자: as 예제's, 23-side.js exN)
    const left = n ? pracQs().filter(q => !isChecked(q.id) && !answerOpen(q.id)).length : 0;
    const bn = $("prN");
    if (bn) { bn.hidden = live || !left; bn.textContent = left ? (left > 999 ? "999+" : String(left)) : ""; }
    b.setAttribute("aria-label", soon ? "도전 · Coming Soon" : n && !live ? `도전 · 문제 ${n}개${left ? ` · 안 푼 문제 ${left}개` : " · 다 풀었어요"}` : "도전");
    toolSync();
    runBarSync();
  }
  // area 2 in the 도전창 (a phone: the top of row 2): ‹ 이전 · the 진행도 (the box's dots, 펫쌤 on the question's dot = the 컨닝 button) · 다음 ›
  // — none on the result screen (44-runprog.js draws it)
  function runBarSync() {
    const bar = $("runBar"), live = !!run && run.kind !== "one";
    const q = live && !runShowsEnd() ? byId[run.ids[run.i]] : null;
    bar.hidden = !q;
    if (!q) { rpStop(); if (bar.innerHTML) bar.innerHTML = ""; return; }
    rpSync(bar, q);
  }
