  /* ---------------- area 6: one window at a time (v3, 2026-10-11 사용자) ----------------
     The 개념창 (no 도전) and the 도전창 (a 도전 on, its result too). Area 6 (a phone: over its rows) shows one of 메모 · 펫쌤 보충 설명 · 예제 ·
     the profile window · 설정 — the button that opened it is pressed, a second press closes it. 메모 (the first button of area 3; a phone: the last of
     row 3) is the box's memo window (a 도전: the question's), 펫쌤 보충 설명 and 예제 are the box's (not in a 도전: there the three right of 메모
     are one 나가기). The 펫쌤 채팅 (the pen's 질문) is a layer over whatever area 6 shows: its × closes it and what was under it shows again.
     A phone: 메모 covers rows 1 and 2, 펫쌤 보충 설명 · 예제 row 2, the profile · 설정 · 채팅 rows 2 and 3 (CSS .a-side[data-kind]).
     What is inside the memo window is memoWinRender(body, key) when it exists (another part: the memo list), else my own note / memo editor. */
  const SIDE_KINDS = ["memo", "sup", "ex", "who", "look", "pp", "rq", "co", "zn"];      // (pp: 기출에서 보기, app/42-pastpop.js — a phone: the whole screen; rq: the result screen's 문제 보기;
  // co: a 같이 풀기's result screen, everyone's answers line by line beside the list — a wide screen only, what area 6 goes back to, target/fb-presence.js)
  let rqId = "";                      // the question 문제 보기 shows in area 6 (the 도전 result screen, 40-challenge.js)
  let sideKind = "";
  const runLive = () => !!run && run.kind !== "one";
  function sideNow() { return sideKind; }
  // what the memo window is about: "c:<page key>" for the box on the page, "q:<id>" for the question of a 도전 ("" with neither).
  // A 도전's question: its window opens, but until its answer is open it only says the memos come with the answer (52-memowin.js; 2026-10-11 사용자)
  function memoWinKey() {
    if (run) return run.done ? "" : "q:" + run.ids[run.i];
    if (ui.view !== "unit") return "";
    const l = boxCur();
    return l ? "c:" + l.key : "";
  }
  // the page's two scrolling parts take the same clicks and keys (the memo window's editor, the 예제's questions, the pen on 펫쌤's cards)
  function bodyOn(type, fn, opt) {
    $("main").addEventListener(type, fn, opt);
    const s = $("side");
    if (s && typeof s.addEventListener === "function") s.addEventListener(type, fn, opt);
  }
  const bodyEls = () => [$("main"), $("side")].filter(el => el && typeof el.querySelectorAll === "function");
  const bodyQ = sel => { for (const el of bodyEls()) { const x = el.querySelector(sel); if (x) return x; } return null; };
  const sideBox = () => (!run && ui.view === "unit" ? boxCur() : null);
  const sideHas = kind => { const l = sideBox(); return !!l && boxHas(l, kind === "sup" ? "pet" : "ex"); };
  function sideShow(kind) {
    if (SIDE_KINDS.indexOf(kind) < 0) return;
    if ((kind === "sup" || kind === "ex") && !sideBox()) return;
    if (kind === "memo" && !memoWinKey()) return;
    if (kind === "rq" && !(runShowsEnd() && byId[rqId])) return;
    if (kind === "co" && !(runShowsEnd() && coopOn() && areaWide())) return;
    if (kind === "zn" && mockNow === null) return;      // (정리 노트: a 모의고사 page's, app/57-mock.js)
    if (sideKind === "memo" && kind !== "memo" && memoLeaveAsk(() => sideShow(kind))) return;      // (a memo being written: asked first)
    // one screen at a time (2026-10-13 사용자): a phone's 목차 (≡) and the 과목 추가 form give way
    if (!areaWide() && railOpen) subjShow(false);
    if (saOn()) saShow(false);
    if (sideKind && sideKind !== kind) sideOff(sideKind);
    sideKind = kind;
    if (kind === "memo" || kind === "sup" || kind === "ex") { ui.side = kind; saveUi(); }
    const s = $("side");
    if (s.classList) s.classList.add("is-on");
    s.dataset.kind = kind;
    if (kind === "memo") { $("memoWin").hidden = false; memoWinPaint(true); memoWinStart(); }
    else if (kind === "sup" || kind === "ex") sideRender();
    else if (kind === "who") { $("whoPop").hidden = false; $("whoBtn").setAttribute("aria-expanded", "true"); renderWho(); }
    else if (kind === "look") { renderLook(); areaShow($("look")); }
    else if (kind === "pp") $("ppWin").hidden = false;
    else if (kind === "rq") rqPaint(true);
    else if (kind === "co") coopPaint();
    else if (kind === "zn") znShow();
    toolSync();
    menuSync();
  }
  // a window going away: what is being written in the memo window is kept (saved), as 저장 would
  function sideOff(kind) {
    if (kind === "memo") {
      $("memoWin").hidden = true;
      if (typeof memoWinRender !== "function") {
        const k = memoWinAt;
        if (k.startsWith("c:") && cnEdit[k.slice(2)] !== undefined) cnSave(k.slice(2));
        else if (k.startsWith("q:") && memoEdit[k.slice(2)] !== undefined) saveMemo(k.slice(2));
      }
      memoWinAt = "";
    } else if (kind === "sup") $("supWin").hidden = true;
    else if (kind === "ex") $("exWin").hidden = true;
    else if (kind === "who") { $("whoPop").hidden = true; $("whoBtn").setAttribute("aria-expanded", "false"); }
    else if (kind === "look") { const d = $("look"); if (d.open) closeDialog(d); }
    else if (kind === "pp") pastSideOff();
    else if (kind === "rq") { const w = $("rqWin"); w.hidden = true; w.innerHTML = ""; delete w.dataset.id; rqId = ""; reSeeSync(); }
    else if (kind === "co") { const w = $("coWin"); w.hidden = true; w.innerHTML = ""; delete w.dataset.sig; }
    else if (kind === "zn") znOff();
    ttsSync();      // (a 펫쌤 보충 설명 card being read goes away with its window: 49-tts.js)
  }
  // 문제 보기 on the result screen: the question's card in area 6 (as in the 오답노트: its answer and notes; one not solved can be solved there)
  function rqPaint(force) {
    const w = $("rqWin"), q = byId[rqId];
    if (!q) return;
    const keep = !force && w.dataset.id === rqId ? w.scrollTop || 0 : 0;
    w.innerHTML = `<article class="q run-q" id="q-${q.id}" data-id="${q.id}">${cardInner(q)}</article>`;
    w.dataset.id = rqId;
    w.hidden = false;
    w.scrollTop = keep;
    if (force) { if (canPaint()) paintMarks(w); richPaint(w); edFitAll(w); }
    reSeeSync();
  }
  function rqTap(id) {
    if (!runShowsEnd() || !byId[id]) return;
    if (sideKind === "rq" && rqId === id) { sideHide(); return; }
    rqId = id;
    if (sideKind === "rq") rqPaint(true); else sideShow("rq");
  }
  // the 문제 보기 buttons of the list: the one whose card shows is pressed
  function reSeeSync() {
    const m = $("main");
    if (typeof m.querySelectorAll !== "function") return;
    m.querySelectorAll('[data-act="re-see"]').forEach(b => { const li = b.closest(".re-q"); b.setAttribute("aria-pressed", String(sideKind === "rq" && !!li && li.dataset.re === rqId)); });
  }
  function sideHide() {
    if (!sideKind) return;
    const kind = sideKind;
    sideKind = "";
    sideOff(kind);
    if (kind === "memo" || kind === "sup" || kind === "ex") { ui.side = ""; saveUi(); }
    const s = $("side");
    if (s.classList) s.classList.remove("is-on");
    delete s.dataset.kind;
    toolSync();
    menuSync();
    if (kind !== "co" && runShowsEnd() && coopOn() && areaWide()) sideShow("co");      // (a window over the table closed: the table again)
  }
  // a button of area 3 (row 3): that window, or closed when it is the one open
  function sideTap(kind) {
    closeTools();
    if (sideKind === kind) { if (kind === "memo" && memoLeaveAsk(() => sideTap(kind))) return; sideHide(); return; }
    if ((kind === "sup" || kind === "ex") && !sideHas(kind)) return;
    sideShow(kind);
  }
  // after every page drawing (renderMain): the open window follows the box (the question); 펫쌤 보충 설명 · 예제 give way in a 도전
  function sideRender() {
    if (sideKind === "sup" || sideKind === "ex") {
      const l = sideBox();
      if (!l) { sideHide(); return; }
      const el = $(sideKind === "sup" ? "supWin" : "exWin"), keep = el.dataset.key === l.key ? el.scrollTop || 0 : 0;
      el.innerHTML = sideKind === "sup" ? petSide(l) : exSide(l);
      el.dataset.key = l.key;
      el.hidden = false;
      el.scrollTop = keep;
    }
    if (sideKind === "memo") { if (memoWinKey()) memoWinPaint(false); else sideHide(); }
    if (sideKind === "rq") { if (runShowsEnd() && byId[rqId]) rqPaint(false); else sideHide(); }
    if (sideKind === "co") { if (runShowsEnd() && coopOn() && areaWide()) coopPaint(); else sideHide(); }
    memoBadgeRefresh();
    toolSync();
  }

  /* ---- the memo window ---- */
  let memoWinAt = "";                 // the key it shows
  const memoWriting = key => (key.startsWith("c:") ? cnEdit[key.slice(2)] !== undefined : key.startsWith("q:") ? memoEdit[key.slice(2)] !== undefined : false);
  // force: draw it again (it opened, the note changed); else only when it is about another box (question) — an editor open in it keeps its words and caret
  function memoWinPaint(force) {
    if (sideKind !== "memo") return;
    const key = memoWinKey(), body = $("memoWinBody");
    if (typeof memoWinRender === "function") {
      if (!force && key === memoWinAt) return;
      memoWinAt = key;
      memoWinRender(body, key);
      return;
    }
    if (!force && key === memoWinAt && memoWriting(key)) return;
    memoWinAt = key;
    body.innerHTML = memoWinMine(key);
    edFitAll(body);
    richPaint(body);
  }
  // (until the memo list comes) my own: the box's 내 노트 (its pen / 저장), or the question's memo (메모 쓰기 / 저장)
  function memoWinMine(key) {
    const k = key.slice(2);
    if (key.startsWith("c:")) return cnPane(k) || `<div class="mw-acts">${cnBtn(k)}</div>`;
    const q = byId[k];
    if (!q) return "";
    const btn = memoEdit[k] !== undefined ? `<button type="button" class="btn btn-primary btn-sm" data-act="memo-save">저장</button>` :
      `<button type="button" class="btn btn-ghost btn-sm" data-act="memo-open">메모 쓰기</button>`;
    return `<div class="mw-q" data-id="${esc(k)}"><div class="mw-acts">${btn}</div>${memoBox(q)}</div>`;
  }
  // opened on a box with no note yet: the editor is there at once
  function memoWinStart() {
    if (typeof memoWinRender === "function") return;
    const key = memoWinAt;
    if (key.startsWith("c:") && !CN[key.slice(2)] && cnEdit[key.slice(2)] === undefined) cnAct("open", key.slice(2));
  }
  // how many memos the box (question) has — everyone's — on the 메모 button's corner (0: none shown). The memo list calls it when its data changes.
  function memoBadgeRefresh() {
    const el = $("memoN");
    if (!el) return;
    const key = memoWinKey(), n = key && typeof memoWinCount === "function" ? memoWinCount(key) | 0 : 0;
    el.hidden = !n;
    el.textContent = n ? (n > 999 ? "999+" : String(n)) : "";
    $("memoBtn").setAttribute("aria-label", n ? `메모 ${n}개` : "메모");
  }

  // the 예제 button's corner: how many of this box's 예제 are not answered yet (0: none shown); 47-check.js calls it when an answer is written
  function exBadge() {
    const el = $("exN"), l = sideBox(), n = l && typeof checksFor === "function" ? checksFor({ group: boxGroup(l) }).filter(c => pickOf(c) === undefined).length : 0;
    if (!el) return;
    el.hidden = !n;
    el.textContent = n ? (n > 999 ? "999+" : String(n)) : "";
    const b = $("exBtn");
    if (b) b.setAttribute("aria-label", n ? `예제 · 안 푼 문제 ${n}개` : "예제");
  }

  /* ---- 펫쌤에게 질문: the layer over area 6 ---- */
  const chatOn = () => !$("petChat").hidden;
  function chatShow() { $("petChat").hidden = false; menuSync(); }
  function chatHide() { $("petChat").hidden = true; menuSync(); }

  /* ---- area 3 (a phone: rows 1 and 3): 메모 · 펫쌤 보충 설명 · 예제 · 도전, or 메모 · 나가기 in the 도전창 ---- */
  let toolSkin = null;
  const SUP_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.4-4.4"/></svg>';
  function toolSync() {
    const live = runLive(), sup = $("supBtn"), ex = $("exBtn"), memo = $("memoBtn");
    if (!sup || !ex || !memo) return;
    if (!toolSkin) { toolSkin = 1; sup.innerHTML = SUP_ICON; ex.innerHTML = BX_EX + '<span class="tl-n" id="exN" hidden></span>'; }      // (펫쌤 보충 설명: a magnifier, 2026-10-11 사용자 — the same line as the other icons)
    [[sup, "sup", "펫쌤 보충 설명", bxNone("pet")], [ex, "ex", "예제", bxNone("ex")]].forEach(([b, kind, name, none]) => {
      const has = sideHas(kind);
      b.hidden = live;
      b.disabled = !has && sideKind !== kind;
      b.title = has ? name : none;
      b.setAttribute("aria-pressed", String(sideKind === kind));
    });
    exBadge();
    memo.disabled = !memoWinKey() && sideKind !== "memo";
    memo.title = "메모";
    memo.setAttribute("aria-pressed", String(sideKind === "memo"));
    $("prBtn").hidden = live;
    $("quitBtn").hidden = !live;
    znSync();
  }
  // 나가기: asks first (#runQuit), then the 개념창 — and what was pressed, if anything
  let runQuitThen = null;
  function runLeaveAsk(then) {
    if (!runLive()) return;
    if (run.done) { endRun(); if (then) then(); return; }      // (the result screen: nothing left to lose)
    runQuitThen = then || null;
    const w = $("runQuitMemo"), lw = leaveWhy();
    if (w) {                            // (what is being written or waited for goes too: the same window says so)
      const lines = (lw.wait ? [PET_WAIT_LEAVE] : []).concat(lw.why);
      w.textContent = lines.join("\n");
      w.hidden = !lines.length;
    }
    openDialog($("runQuit"));
  }
  /* Leaving the 도전창 any other way than 나가기 (a 목차 row, another subject, a memo's 열기, 개념에서 보기 …) asks the same first, and what was
     pressed goes on after 나가기 there; the result screen asks nothing. Leaving the memo window with words being written in it (closed,
     another window over area 6, another box or question) asks too, with the same look (2026-10-12 사용자). true: asked (then() comes after a yes). */
  function leaveAsk(then) {
    if (runLive() && !run.done) { runLeaveAsk(then); return true; }
    return typeLeaveAsk(then);
  }
  /* 입력하던 중에 떠나면 (2026-10-13 사용자: 뭐든지 입력을 하던 중에 이탈하려 하면 같은 팝업): one window says what would go — a memo or a 펜 메모
     being written, an answer typed in a 도전 and not sent, a question typed to 펫쌤 (it stays in that box's chat input), a 펫쌤 answer still on its way (the
     question stays in that box's chat, and the answer, when it comes, is kept there too: 49-petchat.js). Always the same window: 나갈까요? · 나가기 · 머무르기
     (2026-10-13 사용자: 같은 맥락이라 그때그때 다를 필요 없음).
     o.memo: only the memo window counts (switching area 6's windows); o.toQ: the question a 도전 goes to; o.all: every memo (closing the page). */
  const PET_WAIT_LEAVE = "펫쌤 답이 아직 안 왔어요. 나가도 보낸 질문은 그 box 채팅에 남아요.";
  const cardMemoDirty = () => Object.keys(memoEdit).some(id => String(memoEdit[id]).trim() !== (M[id] ? M[id].text : "").trim());
  // an answer typed in a 도전 and not sent: a 단답 not checked, a 서술형 not graded (moving to another question takes it away: leaveRunQuestion)
  function runTyped(id) {
    const q = byId[id], t = typeof draft[id] === "string" ? draft[id].trim() : "";
    if (!q || !t) return false;
    if (q.short) return true;
    return isEssayId(id) && esFresh(q) && !esBusy[id] && t !== ((P[id] && P[id].es && P[id].es.t) || "").trim();
  }
  function leaveWhy(o) {
    o = o || {};
    const why = [];
    if (memoDirty(o.all) || cardMemoDirty()) why.push("작성 중인 메모가 저장되지 않을 수 있어요.");
    if (o.memo) return { why, wait: false };
    if (mkPopDirty()) why.push("펜 메모에 쓰던 글이 저장되지 않아요.");
    if (run && !run.done && run.ids && runTyped(run.ids[run.i])) why.push("이 문제에 쓰던 답이 지워져요.");
    const pet = petLeaving(o.toQ);
    if (pet.typed) why.push("펫쌤에게 쓰던 질문은 그 box 채팅 입력창에 그대로 남아 있어요.");
    return { why, wait: pet.wait };
  }
  // the words of the window (#yesNo) for leaving: one title, one line for each thing that goes, 나가기 · 머무르기 — the same everywhere
  const leaveQuestion = lw => ({ title: "나갈까요?", text: (lw.wait ? [PET_WAIT_LEAVE] : []).concat(lw.why).join("\n"), yes: "나가기", no: "머무르기" });
  let leaveOk = false;
  function typeLeaveAsk(then, o) {
    if (leaveOk) return false;
    const lw = leaveWhy(o);
    if (!lw.why.length && !lw.wait) return false;
    askYes(leaveQuestion(lw)).then(yes => {
      if (!yes) return;
      leaveOk = true;      // (what was written is still kept on its box in this tab, as before: there again if it comes back — not saved)
      try { if (!(o && o.memo)) mkPopDrop(); then(); } finally { leaveOk = false; }
    });
    return true;
  }
  // the memo window's words not saved: the input's, or an edit changed from what it was (52-memowin.js keeps both in cnEdit by mwDraft)
  function memoDirty(all) {
    const key = mwShown && sideKind === "memo" ? mwShown.key : "";
    if (!key && !all) return false;
    return Object.keys(cnEdit).some(dk => {
      const w = mwDkOf[dk];
      if (!w || (!all && w.key !== key)) return false;
      const t = String(w.key === key ? mwRead(dk) : cnEdit[dk] || "").trim();
      if (w.mid === "+") return !!t;
      const x = mwMine(w.key).find(m => m.mid === w.mid);
      return t !== (x ? x.text.trim() : "");
    });
  }
  // leaving only the memo window (area 6 shows another, or shuts): the memo being written is asked about (typeLeaveAsk)
  const memoLeaveAsk = then => typeLeaveAsk(then, { memo: true });
  // closing the tab or reloading it: the browser's own question, while a 도전 is on (not its result), something is being written or a 펫쌤 answer is on its way
  // (pageLeaveOk: another subject's page, already asked in the page's own window)
  let pageLeaveOk = false;
  if (typeof window.addEventListener === "function") window.addEventListener("beforeunload", e => {
    if (pageLeaveOk) return;
    const lw = leaveWhy({ all: true });
    if ((runLive() && !run.done) || lw.why.length || lw.wait) { e.preventDefault(); e.returnValue = ""; }
  });
  // the boxes the 도전 is on
  const runLeafSet = () => new Set(run ? run.ids.map(id => leafOfQ(byId[id])).filter(Boolean) : []);
  // the 도전창's 목차: open only the rows that hold its boxes (the chapter, N.M, N.M.K of each), every other row folded (renderRail draws with this)
  function runFold() {
    const f = {};
    CHAPTERS.forEach(c => {
      f["c:" + c.id] = false;
      const bc = bookCh[c.id];
      if (bc) bc.secs.forEach(sec => { f[sec.key] = false; sec.nmks.forEach(n => { f["k:" + n.key] = false; }); });
    });
    runLeafSet().forEach(l => {
      f["c:" + l.ch] = true;
      if (l.sec) f[l.sec.key] = true;
      if (l.nmk) f["k:" + l.nmk.key] = true;
    });
    return f;
  }
  // a press on the 목차 in the 도전창 (go = what the press does, 70-events.js): leaving the 도전 asks first (#runQuit), then the press goes on;
  // the result screen goes at once (2026-10-12 사용자: "도전창을 나가게 되는 상황이면 진짜 나갈 건지 한 번 물어봐" — before it, nothing happened).
  // Only the presses that leave: a donut's numbers and the 과목 list's ≡ stay; another subject from the list goes there after 나가기 (its own
  // "이동할까요?" is not asked again). true when it was taken here.
  function railRun(e, go) {
    if (!e || !runLive()) return false;
    const t = e.target;
    if (!t || !t.closest || t.closest(".cnt-btn, [data-sj-menu], [data-del]")) return false;
    const pick = t.closest("[data-pick]");
    if (pick) { const sid = pick.getAttribute("data-pick"); runLeaveAsk(() => subjGo(sid)); return true; }
    if (!t.closest("button, a, [data-scope], .ru, .ru-topic, .rc-row, .rail-sec, .sj-row, [data-add]")) return true;
    runLeaveAsk(() => go(e));
    return true;
  }
