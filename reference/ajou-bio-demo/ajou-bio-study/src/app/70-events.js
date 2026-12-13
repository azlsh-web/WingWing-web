  /* ---------------- events ---------------- */
  // (#main and area 6's #side take the same listeners: the memo window, the 예제's questions — app/23-side.js bodyOn)
  bodyOn("change", e => {
    const t = e.target;
    if (t.type !== "radio") return;
    const card = t.closest(".q");
    if (!card || !byId[card.dataset.id]) return;
    const id = card.dataset.id;
    if (!canPick(id) || t.disabled) return;
    draft[id] = +t.value;
    card.querySelectorAll(".opt").forEach(lab => lab.classList.toggle("is-picked", lab.querySelector("input").checked));
    const btn = card.querySelector('[data-act="check"]');
    if (btn) btn.disabled = false;
    // a 도전 (유제) grades the moment a choice is made, like the 개념 체크; › only moves on (a 문제 보기 keeps its 정답 확인 button)
    if (run && run.kind !== "one" && !run.done && run.ids[run.i] === id) check(id);
  });
  bodyOn("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.act;
    if (!act) return;
    if (act === "go-unit") { goScope(b.dataset.key); return; }
    if (act === "run-prev") { runGo(-1); return; }
    if (act === "run-next") { runGo(1); return; }
    if (act === "run-stop") { endRun(); return; }
    if (act === "run-quit") { openDialog($("runQuit")); return; }
    if (act === "auto-stop") { autoCancel(); return; }
    if (act === "back") { goBack(); return; }
    if (act === "re-see" || act === "re-con") { const li = b.closest(".re-q"); if (li) (act === "re-see" ? rqTap : reConTap)(li.dataset.re); return; }      // the result list (40-challenge.js)
    const markHost = b.closest("[data-m]");
    if (markHost && K[markHost.dataset.m]) {
      if (act === "mark-del") deleteMark(markHost.dataset.m);
      else if (act === "mark-go") { if (!leaveAsk(() => showMark(markHost.dataset.m))) showMark(markHost.dataset.m); }
      return;
    }
    const host = b.closest("[data-id]");
    if (!host || !byId[host.dataset.id]) return;
    const id = host.dataset.id;
    if ((act === "to-notes" || act === "goto") && leaveAsk(() => (act === "goto" ? gotoQuestion : showInUnit)(id))) return;      // (the 도전창 / a memo being written: asked first, app/23-side.js)
    if (act === "check") check(id);
    else if (act === "reveal") reveal(id);
    else if (act === "essay-send") essaySend(id);
    else if (act === "short-hint") shortHint(id);
    else if (act === "to-notes") showInUnit(id);
    else if (act === "peek") openPeek(id);
    else if (act === "goto") gotoQuestion(id);
    else if (act === "bookmark") toggleBookmark(id);
    else if (act === "memo-save") saveMemo(id);
    else if (act === "memo-open") openMemo(id);
  });
  bodyOn("keydown", e => { shortKey(e); });
  // area 3 (a phone: row 3): 메모 · 펫쌤 보충 설명 · 예제 — that window in area 6, or closed when it is the one open (app/23-side.js)
  $("toolBtns").addEventListener("click", e => { const b = e.target.closest ? e.target.closest("[data-side-btn]") : null; if (b && !b.disabled) sideTap(b.dataset.sideBtn); });
  bodyOn("input", e => {
    if (shortInput(e.target) || esInput(e.target)) return;
    const id = e.target.dataset && e.target.dataset.memo;
    if (id) memoEdit[id] = e.target.value;
  });
 // 목차: a chapter's head row is a toggle as a whole, like an N.M row: folded → the chapter opens and its whole page shows (the 목차
  // stays open on a phone: picking a row changes the page behind it, the 목차 button closes it). One rule for every toggle (장 · N.M · N.M.K, 2026-10-09 사용자):
  // a press shows all of its boxes and flips it — open → folded, folded → open — wherever the page was. A box row shows that box. The other rows are left as they are.
  // 설정's "목차 토글 펼칠 때 / 접을 때" (2026-10-20 사용자): "하위까지" makes the toggles under a 장 or an N.M row open or fold with it
  // (look.tocOpen · look.tocShut, "one" | "all"); "그 토글만" leaves them as they were. An N.M.K has only box rows under it.
  function railFlip(key, open) {
    secFold[key] = open;
    if ((open ? look.tocOpen : look.tocShut) !== "all") return;
    const ch = /^c:/.test(key) ? bookCh[key.slice(2)] : null, secs = ch ? ch.secs : secByKey[key] ? [secByKey[key]] : [];
    secs.forEach(g => {
      if (ch) secFold[g.key] = open;
      g.nmks.forEach(n => { if (!n.flat && n.items.length) secFold["k:" + n.key] = open; });
    });
  }
  $("rail").addEventListener("click", e => { if (!railRun(e, railClick)) railClick(e); });      // (the 도전창: leaving asks first, app/23-side.js)
  function railClick(e) {
    if (subjRailClick(e)) return;      // a subject row (the 목차's top: this subject's flips like any toggle, another one asks to go there) or + (82-dday.js)
    const hr0 = e.target.closest(".rc-row");
    const c = e.target.closest(".rc-fold") || (hr0 && !e.target.closest(".cnt-btn") ? hr0.querySelector(".rc-fold") : null);
    if (c && chById[c.dataset.ch]) {
      const key = "c:" + c.dataset.ch, open = chOpen(c.dataset.ch);
      railFlip(key, !open); goScope(key);
      return;
    }
    // N/M on a chapter, 절 or unit row: unfolds that row's four numbers under it, folds them again on a second press
    const cb = e.target.closest(".cnt-btn");
    if (cb) { statKey = statKey === cb.dataset.stat ? null : cb.dataset.stat; renderRail(); return; }
    // a 절 row is a toggle as a whole: its page shows and it flips
    const row = e.target.closest(".rail-sec");
    const t = e.target.closest(".sec-tog") || (row ? row.querySelector(".sec-tog") : null);
    if (t) {
      railFlip(t.dataset.key, t.getAttribute("aria-expanded") !== "true"); goScope(t.dataset.key);
      return;
    }
    // an N.M.K row with rows under it is a toggle as a whole, like an N.M row (its chevron is just part of the name): its page shows and it flips
    const hr = e.target.closest(".ru.has-tog");
    if (hr) {
      const tg = hr.querySelector(".ru-fold");
      secFold[tg.dataset.fold] = tg.getAttribute("aria-expanded") !== "true"; goScope(hr.dataset.scope);
      return;
    }
    const sc = e.target.closest("[data-scope]");
    if (sc) { goScope(sc.dataset.scope); return; }
    const tp = e.target.closest(".ru-topic");
    if (tp) { goScope(tp.dataset.key); return; }      // a topic: only that heading's part of its unit's 개념 정리
    const b = e.target.closest(".ru");
    if (b) { goScope(b.dataset.unit); }
  }
  // the four numbers unfolded under a donut fold away on a press anywhere else (a donut and the numbers themselves keep them)
  document.addEventListener("click", e => {
    const rs = e.target.closest && e.target.closest("[data-stat-reset]");
    if (rs) { statReset(rs.dataset.statReset); return; }
    if (statKey && !e.target.closest(".cnt-btn, .rc-stats")) { statKey = null; renderRail(); }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && statKey) { statKey = null; renderRail(); } });

  $("railToggle").addEventListener("click", () => { railOpen = !railOpen; renderRail(); });
  // a phone: in the ≡ menu, a box row closes the menu (its page shows); a toggle keeps it open (its boxes show behind it and it flips).
  // (read before the row's own handler changes it: capture)
  $("rail").addEventListener("click", e => {
    if (window.innerWidth > 900 || runLive() || !e.target.closest || e.target.closest(".cnt-btn")) return;
    const fold = e.target.closest(".sj-row, .sj-list, .rc-row, .rail-sec:not(.rail-ex), .ru.has-tog");      // (a chapter's 연습문제 row looks like an N.M row but is a box)
    const go = fold ? false : !!e.target.closest(".ru, .ru-topic, .rail-ex");
    if (go) setTimeout(() => subjShow(false), 0);
  }, true);
  // A 도전 in progress hides the 목차 so the question has the full width; it comes back once the 도전 ends.
  // (the result screen, run-fin: no #runBar, so the list takes area 2 too — 2 · 5, a phone all of row 2: 2026-10-11 사용자)
  function applyRunLive() { const w = $("wrap"); w.classList.toggle("run-live", !!run && run.kind !== "one"); w.classList.toggle("run-fin", !!run && run.kind !== "one" && !!run.done); }
  // 나가기 asks first (#runQuit): 머무르기 just closes it, 나가기 there ends the 도전 (the 개념창 again), then does what was pressed (a 목차 row)
  $("runQuit").addEventListener("click", e => {
    if (e.target.id === "runQuitYes") { closeDialog($("runQuit")); const then = runQuitThen; runQuitThen = null; leaveOk = true; try { mkPopDrop(); endRun(); if (then) then(); } finally { leaveOk = false; } return; }      // (what is being written or waited for: told in the same window, 23-side.js)
    if (e.target.id === "runQuitClose" || e.target.id === "runQuitNo" || e.target.id === "runQuit") { runQuitThen = null; closeDialog($("runQuit")); }
  });
  $("runQuit").addEventListener("close", () => { runQuitThen = null; });
  $("quitBtn").addEventListener("click", () => runLeaveAsk());
  // a phone: the 도전 in the top row and the 목차 menu never show together
  $("prBtn").addEventListener("click", () => { if (railOpen || subjOn()) subjShow(false); startPractice(); });
  // crossing 900px: the boxes' columns (areas 6 · 9) or a phone's one window, and where the 도전's buttons sit
  if (window.matchMedia) { const mq = window.matchMedia("(min-width: 901px)"); if (mq.addEventListener) mq.addEventListener("change", () => renderMain()); }
  // (컨닝창 ends by itself, with its grip, Esc, a press outside it or 펫쌤 again: 40-challenge.js)
  // in the 도전창, area 2 holds ‹ · 컨닝 · › (30-actions.js runBarSync)
  $("runBar").addEventListener("click", e => {
    const b = e.target.closest ? e.target.closest("[data-run-btn]") : null;
    if (!b || b.disabled || !run) return;
    if (b.dataset.runBtn === "prev" || b.dataset.runBtn === "fwd") { runGo(b.dataset.runBtn === "prev" ? -1 : 1); return; }
    // (펫쌤 again puts the 컨닝창 down, as its time, Esc and a press outside do: 2026-10-12 사용자)
    if (b.dataset.runBtn === "peek") { const id = run.ids[run.i]; if (peekOn()) closePeek(); else if (!runShowsEnd() && id) openPeek(id); }
  });
  // a dialog always opens at its normal place (a window moved by its top line goes home: part 46)
  const openDialog = d => { if (isAreaWin(d)) { if (!d.open) areaShow(d); return; } if (!d.open) winReset(d); if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", ""); };
  const closeDialog = d => { if (typeof d.close === "function") d.close(); else d.removeAttribute("open"); };
  // A yes / no question in the page's own window (#yesNo) → a promise of true / false. Never the browser's confirm(): it freezes the
  // whole page until it is answered, and that wait counts as the page's response time (INP). (no real DOM: the smoke tests' confirm)
  let ynDone = null;
  function askYes(o) {
    const d = $("yesNo");
    if (window.__WB_TEST__ || !d || typeof d.showModal !== "function") return Promise.resolve(typeof window.confirm === "function" ? !!window.confirm(o.title + "\n" + (o.text || "")) : true);
    if (ynDone) ynDone(false);
    $("yesNoTitle").textContent = o.title;
    $("yesNoText").textContent = o.text || "";
    $("yesNoText").hidden = !o.text;
    $("yesNoYes").textContent = o.yes || "확인";
    $("yesNoNo").textContent = o.no || "취소";
    return new Promise(ok => { ynDone = v => { ynDone = null; closeDialog(d); ok(v); }; openDialog(d); });
  }
  $("yesNo").addEventListener("click", e => {
    const b = e.target && e.target.closest ? e.target.closest("[data-yn]") : null;
    if (ynDone && (b || e.target.id === "yesNo")) ynDone(!!b && b.dataset.yn === "yes");
  });
  $("yesNo").addEventListener("close", () => { if (ynDone) ynDone(false); });      // Esc
  // 도전 고르기 (30-actions.js ppTap): 전체 · 틀린 것 · 별표, 그리고 시작
  $("prSet").addEventListener("click", e => {
    const b = e.target && e.target.closest ? e.target.closest("[data-pp]") : null;
    if (b) ppTap(b.dataset.pp); else if (e.target.id === "prSet") ppTap("x");
  });

  /* screen theme, text size and 풀이 setting: each viewer's own choice, kept in this browser only (it changes nothing for others) */
  const LOOK_KEY = "bio-midterm-workbook-look-v1";
  const SIZES = [["0.8", "아주 작게"], ["0.9", "작게"], ["1", "보통"], ["1.1", "크게"], ["1.2", "아주 크게"]];      // (작게 · 아주 작게: 2026-10-14 사용자)
  const PULLS = [["1", "약하게"], ["2", "보통"], ["3", "세게"]];       // 스크롤 저항: how far past a box's end I pull before the next box comes (22-pager.js)
  const BOXES = [["one", "하나씩"], ["all", "모두"]];       // 개념창 보기 (2026-10-20 사용자): one box at a time (22-pager.js) or every box of the 목차 row, one under another
  const AUTOS = [[0, "끄기"], [2, "2초"], [3, "3초"], [5, "5초"]];       // (the 자동 넘김 is off for good: look.auto stays 0 and its 풀이 setting is hidden)
  const TOCS = [["one", "그 토글만"], ["all", "하위까지 모두"]];       // 목차 토글 펼칠 때 · 접을 때 (railFlip)
  const OBS = [["off", "끄기"], ["on", "켜기"]];       // 오픈북 (2026-10-20 사용자): 도전 = 6영역에 문제 전부 (45-openbook.js), 끄면 도전창
  const OLDS = [["off", "끄기"], ["on", "켜기"]];       // 이전 문항 (2026-10-22 사용자): 켜면 pack 에서 빠졌지만 내 기록이 있는 유제가 그 box 에 다시 (00-setup.js relistOld)
  const look = { skin: "auto", size: "1", auto: 0, pull: "2", tocOpen: "one", tocShut: "one", boxes: "one", ob: "off", old: "off" };
  const savedLook = loadJSON(LOOK_KEY);
  if (savedLook && typeof savedLook === "object") {
    if (savedLook.skin === "auto" || THEMES.some(t => t.id === savedLook.skin)) look.skin = savedLook.skin;
    if (SIZES.some(([v]) => v === savedLook.size)) look.size = savedLook.size;
    if (PULLS.some(([v]) => v === savedLook.pull)) look.pull = savedLook.pull;
    if (BOXES.some(([v]) => v === savedLook.boxes)) look.boxes = savedLook.boxes;
    if (TOCS.some(([v]) => v === savedLook.tocOpen)) look.tocOpen = savedLook.tocOpen;
    if (TOCS.some(([v]) => v === savedLook.tocShut)) look.tocShut = savedLook.tocShut;
    if (OBS.some(([v]) => v === savedLook.ob)) look.ob = savedLook.ob;
    if (OLDS.some(([v]) => v === savedLook.old)) look.old = savedLook.old;
  }
  // A chosen theme sets data-skin on the root (its tokens win over the light/dark default); text size scales the page body.
  function applyLook() {
    const root = document.documentElement;
    if (root && root.dataset) { if (look.skin === "auto") delete root.dataset.skin; else root.dataset.skin = look.skin; }
    const wrap = $("wrap");
    if (wrap && wrap.style) {
      wrap.style.zoom = look.size === "1" ? "" : look.size;
      if (typeof wrap.style.setProperty === "function") wrap.style.setProperty("--zf", look.size);      // (shell.html .wrap: its height and width at that zoom still fill the screen)
    }
  }
  function renderLook() {
    const sample = `<span class="lp-row"><b></b><em></em></span><span class="lp-card"><i></i><i class="l2"></i><i class="hl"></i></span>`;
    const card = (id, name, desc, prev) => `<button type="button" class="look-card" aria-pressed="${look.skin === id}" data-skin-pick="${id}">${prev}` +
      `<span class="look-name">${esc(name)}</span><span class="look-desc">${esc(desc)}</span></button>`;
    $("lookGrid").innerHTML =
      card("auto", "기기 설정 따라가기", "기기가 밝은 화면이면 맑음, 어두운 화면이면 다크모드",
        `<span class="look-prev split" aria-hidden="true"><span data-skin="clear">${sample}</span><span data-skin="night">${sample}</span></span>`) +
      THEMES.map(t => card(t.id, t.name, t.desc, `<span class="look-prev" data-skin="${t.id}" aria-hidden="true">${sample}</span>`)).join("");
    $("lookSize").innerHTML = SIZES.map(([v, label]) => `<button type="button" aria-pressed="${look.size === v}" data-size="${v}" style="font-size:${r1(15 * +v)}px">${label}</button>`).join("");
    $("lookBoxes").innerHTML = BOXES.map(([v, label]) => `<button type="button" aria-pressed="${look.boxes === v}" data-boxes="${v}">${label}</button>`).join("");
    // (스크롤 저항 is the pull to the next box: nothing to pull with every box on the page)
    $("lookPull").hidden = $("lookPullLab").hidden = look.boxes === "all";
    $("lookPull").innerHTML = PULLS.map(([v, label]) => `<button type="button" aria-pressed="${look.pull === v}" data-pull="${v}">${label}</button>`).join("");
    $("lookTocOpen").innerHTML = TOCS.map(([v, label]) => `<button type="button" aria-pressed="${look.tocOpen === v}" data-toc-open="${v}">${label}</button>`).join("");
    $("lookOb").innerHTML = OBS.map(([v, label]) => `<button type="button" aria-pressed="${look.ob === v}" data-ob="${v}">${label}</button>`).join("");
    $("lookOb").hidden = $("lookObLab").hidden = $("lookObSub").hidden = PAGE.id === "cgl" || PAGE.id === "cv";      // (도전 버튼이 없는 과목)
    $("lookOld").innerHTML = OLDS.map(([v, label]) => `<button type="button" aria-pressed="${look.old === v}" data-old="${v}">${label}</button>`).join("");
    $("lookOld").hidden = $("lookOldLab").hidden = $("lookOldSub").hidden = !OLD_QS.length;      // (빠진 유제가 없는 과목)
    $("lookTocShut").innerHTML = TOCS.map(([v, label]) => `<button type="button" aria-pressed="${look.tocShut === v}" data-toc-shut="${v}">${label}</button>`).join("");
    $("lookAuto").innerHTML = AUTOS.map(([v, label]) => `<button type="button" aria-pressed="${look.auto === v}" data-secs="${v}">${label}</button>`).join("");
    $("lookPet").innerHTML = PET_SKINS.map(([id, name]) => `<button type="button" class="pet-sk" data-pet-skin="${id}" aria-pressed="${petS.skin === id}">${petSkScene(id)}<span>${name}</span></button>`).join("");
  }
  // a 펫쌤 tile of 설정: one little scene — 펫쌤 on its own floor (49-floor.js) with its snack (49-snack.js) beside it (2026-10-11 사용자).
  // Under the mouse it greets as a box's 펫쌤 does; pressed, it eats its snack as on the 진행도 (petSkEat; CSS .sk-*, still with reduced motion)
  const petSkScene = id => `<span class="sk-scene" aria-hidden="true"><span class="sk-floor">${petFloorSvg(id)}</span><span class="sk-pet">${petFace(id, false, false)}</span>` +
    `<span class="sk-snack">${petSnackSvg(id, 18)}</span></span>`;
  // the tile pressed (2026-10-13 사용자): 펫쌤 stays where it is and the snack comes to it — up in an arc to the front of its mouth, growing — and is
  // eaten there as on the 진행도 (three bites, crumbs flying: .rp-bite; ^^ and munching: .pv.is-eat; then a heart: .is-yum); then the snack is back
  const SK_FLY_MS = 420, SK_BACK_MS = 300, SK_EAT_ALL = SK_FLY_MS + RP_EAT_MS + SK_BACK_MS;
  function petSkEat(tile, id) {
    const pet = tile.querySelector(".sk-pet"), f = pet && pet.querySelector(".pv"), snack = tile.querySelector(".sk-snack");
    if (!f || !snack || rpStill() || typeof snack.animate !== "function") return;
    // from the snack's centre to 펫쌤's mouth (where .rp-bite sits: the middle, 76% down), as big as the bite there
    const a = snack.getBoundingClientRect(), p = pet.getBoundingClientRect();
    const dx = p.left + p.width / 2 - (a.left + a.width / 2), dy = p.top + p.height * .76 - (a.top + a.height / 2), sc = a.width ? (p.width * .62 / a.width).toFixed(2) : 1.6;
    const at = ms => ms / SK_EAT_ALL, eaten = SK_FLY_MS + RP_EAT_MS;
    tile.classList.add("is-eating");
    snack.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${(dx * .5).toFixed(1)}px,${(dy - 14).toFixed(1)}px) rotate(-20deg) scale(${((+sc + 1) / 2).toFixed(2)})`, opacity: 1, offset: at(SK_FLY_MS * .5) },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${sc})`, opacity: 1, offset: at(SK_FLY_MS) },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${sc})`, opacity: 0, offset: at(SK_FLY_MS + 150) },
      { transform: "scale(.4)", opacity: 0, offset: at(eaten) }, { transform: "none", opacity: 1 }], { duration: SK_EAT_ALL, easing: "ease-out" });
    setTimeout(() => {
      pet.insertAdjacentHTML("beforeend", `<span class="rp-bite" aria-hidden="true"><span class="rp-bite-s">${petSnackSvg(id, 32)}</span>${"<i></i>".repeat(6)}</span>`);
      f.classList.add("is-eat"); tile.classList.add("is-yum");
    }, SK_FLY_MS);
    setTimeout(() => { f.classList.remove("is-eat"); tile.classList.remove("is-yum"); pet.querySelectorAll(".rp-bite").forEach(x => x.remove()); }, eaten);
    setTimeout(() => tile.classList.remove("is-eating"), SK_EAT_ALL);
  }
  const r1 = n => Math.round(n * 10) / 10;
  // the gear at the top right of the profile window (build.js): 설정 takes area 6 in its place (app/23-side.js)
  $("lookBtn").addEventListener("click", () => sideShow("look"));
  $("look").addEventListener("click", e => {
    const t = e.target;
    if (t.id === "lookClose") { sideHide(); return; }
    const b = t.closest && t.closest("[data-skin-pick], [data-size], [data-secs], [data-pull], [data-boxes], [data-toc-open], [data-toc-shut], [data-ob], [data-old], [data-pet-skin]");
    if (!b) return;
    let sel;
    if (b.dataset.petSkin) {
      petS.skin = b.dataset.petSkin; petSave(); pcSnack(); renderLook(); if (!run) renderMain(); else runBarSync(); walkSync();      // (the 도전창: the 진행도's 펫쌤 and its snack at once)
      const p = $("look").querySelector(`[data-pet-skin="${b.dataset.petSkin}"]`);
      if (p && p.focus) p.focus();
      if (p) petSkEat(p, b.dataset.petSkin);
      return;
    }
    if (b.dataset.skinPick) { look.skin = b.dataset.skinPick; sel = `[data-skin-pick="${b.dataset.skinPick}"]`; }
    else if (b.dataset.secs !== undefined) { look.auto = +b.dataset.secs; sel = `[data-secs="${b.dataset.secs}"]`; }
    else if (b.dataset.pull) { look.pull = b.dataset.pull; sel = `[data-pull="${b.dataset.pull}"]`; }
    else if (b.dataset.boxes) {
      look.boxes = b.dataset.boxes; sel = `[data-boxes="${b.dataset.boxes}"]`;
      if (!run) { renderMain(); boxShowCur(); walkSync(); }      // the page drawn the new way, at the box I was on (20-render.js); the 목차's marks follow (49-petwalk.js)
    }
    else if (b.dataset.ob) {
      look.ob = b.dataset.ob; sel = `[data-ob="${b.dataset.ob}"]`;
      if (look.ob !== "on" && sideNow() === "ob") sideHide();      // (꺼지면 열려 있던 오픈북 창도 닫는다)
      updateAreaBtns();      // (도전 버튼의 title: 45-openbook.js)
      obLookSet();           // (the page: the whole subject with 오픈북 on, the box's own row off; the 목차's red line with it: 45-openbook.js)
    }
    else if (b.dataset.old) {
      look.old = b.dataset.old; sel = `[data-old="${b.dataset.old}"]`;
      if (relistOld() && !run) { renderMain(); renderRail(); renderStats(); }      // (as when the account's records bring one back: 60-store.js)
    }
    else if (b.dataset.tocOpen) { look.tocOpen = b.dataset.tocOpen; sel = `[data-toc-open="${b.dataset.tocOpen}"]`; }
    else if (b.dataset.tocShut) { look.tocShut = b.dataset.tocShut; sel = `[data-toc-shut="${b.dataset.tocShut}"]`; }
    else { look.size = b.dataset.size; sel = `[data-size="${b.dataset.size}"]`; }
    saveJSON(LOOK_KEY, look);
    applyLook();
    renderLook();
    const again = $("look").querySelector(sel);      // keep keyboard focus on the choice just made
    if (again && again.focus) again.focus();
  });
  $("sync").addEventListener("click", e => { if (e.target.id === "syncRetry") retryFailed(); });

