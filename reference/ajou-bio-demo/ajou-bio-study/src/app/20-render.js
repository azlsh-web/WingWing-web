  /* ---------------- rendering ---------------- */
  // Right first time (r), right again after a miss (f: yellow in the bars), wrong now (w),
  // being retried (t); quiz: how many are real 웹과제 questions.
  function countOf(qs) {
    let r = 0, f = 0, w = 0, t = 0;
    qs.forEach(q => {
      const s = statusOf(q.id);
      if (s === "right") { if (everWrong(q.id)) f++; else r++; }
      else if (s === "wrong") w++; else if (s === "retry") t++;
    });
    return { total: qs.length, r, f, w, t, solved: r + f + w + t, quiz: qs.filter(isQuiz).length };
  }

  const chapterCounts = ch => countOf(bookCh[ch].qs);
  // A 목차 row's name (already escaped), with a ★ after it when real 웹과제 questions are in the row, or (a pack page) a box under it has a flag —
  // 교수님 강조 · 기출에서 보기 in its 개념, or a 유제 marked 교수님 강조 · 기출 · 기출 변형 (box.flag, subject-from-pack.js) — never on the chapter's head row or
  // in the list of chapters. The ★ is stuck to the name's last word, so a name that wraps never leaves it alone on a line; the hover
  // text and the text for a screen reader (inside the name button, so it reads with the name) say what it is.
  const flagLeaves = key => (leafByKey[key] ? [leafByKey[key]] : (nmkByKey[key] || secByKey[key] || {}).leaves || []);
  // (2026-10-14 사용자, 컴그학습공동체: 칠한 ★ 는 기출이 나온 곳만, 교수님 강조만 있으면 ☆ — box.flag "prof"; 다른 과목의 flag true 는 예전처럼 ★)
  const hasFlag = key => !!key && flagLeaves(key).some(l => l.flag);
  const hasPast = key => !!key && flagLeaves(key).some(l => l.flag && l.flag !== "prof");
  function nameWithStar(name, n, key) {
    const flag = hasFlag(key), past = flag && hasPast(key), prof = flag && !past;
    if (!n.quiz && !flag) return name;
    const all = flagLeaves(key).every(l => !l.flag || l.flag === true);
    const what = prof ? "교수님 강조 표시가 있어요" : all && PAGE.id !== "cgl" ? "교수님 강조·기출 표시가 있어요" : "기출 표시가 있어요";
    const tip = [n.quiz ? `웹과제 ${n.quiz}문제` : "", flag ? what : ""].filter(Boolean).join(" · "), cut = name.lastIndexOf(" ") + 1;
    return `${name.slice(0, cut)}<span class="rail-last">${name.slice(cut)}<span class="rail-star${prof && !n.quiz ? " is-prof" : ""}" aria-hidden="true" title="${tip}">${prof && !n.quiz ? "☆" : "★"}</span><span class="sr-only"> ${tip}</span></span>`;
  }
  // the four numbers of a set of questions: 푼 (pressed: its records start over) · 지금 맞힌 (green) · 지금 틀린 (red) · 별표 친 (yellow, the 책갈피)
  // (2026-10-12 사용자: 별표 친 문제 in place of 표시 안 한 오답)
  function statCells(qs, solvedLabel, key) {
    let solved = 0, right = 0, wrong = 0, star = 0;
    qs.forEach(q => {
      const s = statusOf(q.id);
      if (s !== "new") solved++;
      if (s === "right") right++;
      if (s === "wrong") wrong++;
      if (B[q.id]) star++;
    });
    return `<button type="button" class="stat stat-reset" data-stat-reset="${esc(key || "")}"${solved ? "" : " disabled"}><b>${solved} <small>/ ${qs.length}</small></b><span>${solvedLabel} (눌러서 초기화)</span></button>` +
      `<div class="stat ok"><b>${right}</b><span>지금 맞힌 문제</span></div>` +
      `<div class="stat bad"><b>${wrong}</b><span>지금 틀린 문제</span></div>` +
      `<div class="stat warn"><b>${star}</b><span>별표 친 문제</span></div>`;
  }
  // 푼 문제 (눌러서 초기화): asks, then the records of the 도전 questions in it go (right · wrong · what was picked); memos, 별표, marks stay
  function statReset(key) {
    const sc = scopeOf(key), qs = sc ? scopeQs(sc).filter(q => P[q.id]) : [];
    if (!qs.length || runLive()) return Promise.resolve(false);
    return askYes({ title: "문제 풀이 기록을 초기화할까요?", text: `푼 문제 ${qs.length}개의 기록(맞힘·틀림·고른 답)이 지워져요. 메모·별표는 그대로예요.`, yes: "초기화", no: "취소" }).then(yes => {
      if (!yes) return false;
      qs.forEach(q => { delete P[q.id]; forgetTry(q.id); queueWrite(q.id); });
      saveCache();
      renderAll();
      return true;
    });
  }
  function renderStats() {
    // (the four numbers unfolded under a row's donut in the 목차 are drawn with the 목차: renderRail)
    updateAreaBtns();           // 예제 · 유제 in area 7 count the same records (30-actions.js)
  }

  /* ---------------- 목차 ----------------
     Every chapter shows as a head row; the ones I opened (the chapter I'm in, at first) have their rows under it: its 들어가며, the N.M rows (folded until
     opened) with the N.M.K rows under them, its 마무리. Every level folds the same way: the whole row is a toggle (the ›/▾ is only part of its
     name) — folded: it opens and its page shows, open: it folds and the page stays — and opening or closing one changes none of
     the others. On a phone it all unfolds under the 목차 button.
     Every name is the book's (toc-book.js, TOCB in the page): chapter · N.M · N.M.K · the ■ rows (one row per ■ = one box) · 들어가며 / 마무리. An N.M.K with no ■ in it
     is the row of its 들어가며 box.
     Every row: a name (opens its page or folds) and a donut button (unfolds its four numbers under it). The 도전 is the 유제 button in area 7. */
  const CHEV = d => `<svg class="rc-chev" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">` +
    `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHEV_R = "M5.5 3l5 5-5 5";
  // One donut per row, a button that unfolds that row's four numbers under it (one row at a time). The ring runs clockwise from 12 o'clock:
  // right first time (r, --ok), fixed right (f, --warn), wrong now (w, --bad); what is left (not tried, or being retried) stays an
  // empty track. In the middle: the 진도율 (share tried, solved / total, right or wrong), rounded; a row with no question is an empty ring with a dash.
  const DN_R = 13, DN_C = 2 * Math.PI * DN_R;
  const donut = n => {
    const pc = n.total ? Math.round((n.solved / n.total) * 100) : null;
    let from = 0;
    const arc = (cls, x) => {
      const len = n.total ? (x / n.total) * 100 : 0, o = from;
      from += len;
      return len > 0 ? `<circle class="${cls}" cx="15" cy="15" r="${DN_R}" pathLength="100" stroke-dasharray="${len.toFixed(2)} ${(100 - len).toFixed(2)}" stroke-dashoffset="${(-o).toFixed(2)}"/>` : "";
    };
    return `<svg class="dn" viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><circle class="dn-t" cx="15" cy="15" r="${DN_R}"/>` +
      `<g transform="rotate(-90 15 15)">${arc("dn-r", n.r)}${arc("dn-f", n.f)}${arc("dn-w", n.w)}</g>` +
      `<text class="dn-n${pc === 100 ? " dn-100" : ""}" x="15" y="15" text-anchor="middle" dominant-baseline="central">${pc === null ? "–" : pc + "%"}</text></svg>`;
  };
  const cntBtn = (key, name, n) => {
    const on = statKey === key, pc = n.total ? Math.round((n.solved / n.total) * 100) : 0;
    const info = n.total ? `진도 ${pc}%, 푼 문제 ${n.solved}/${n.total}, 틀림 ${n.w}${n.f ? `, 고침 ${n.f}` : ""}` : "문제 없음";
    return `<button type="button" class="cnt-btn" data-stat="${key}" aria-expanded="${on}" ` +
      `aria-label="${name} 기록 ${on ? "접기" : "보기"} — ${info}" title="${info}">${donut(n)}</button>`;
  };
  const statLabel = sc => (sc.kind === "ch" ? `${chLab(chById[sc.ch])} 푼 문제` : sc.kind === "subj" ? "전체 푼 문제" : "푼 문제");
  const subStats = key => {
    const sc = statKey === key && scopeOf(key);
    return sc ? `<div class="stats rc-stats rc-stats-sub">${statCells(scopeQs(sc), statLabel(sc), key)}</div>` : "";
  };
  const chHead = c => `<span class="rc-no">${chLab(c)}</span><span class="rc-title">${esc(bookCh[c.id].name)}</span>`;

  // a chapter's head row: one toggle as a whole, like an N.M row (the ›/▾ is part of its name button): folded → the chapter opens and its
  // whole page shows; open → it folds and the page stays. · its donut (unfolds its four numbers under it).
  // A chapter I have not opened shows only this row.
  const chOpen = id => (("c:" + id) in secFold ? !!secFold["c:" + id] : id === ui.ch);
  // a folded row that hides the row I'm on (the page's box is inside it) stands out like that row itself (has-cur): folding never loses where I am
  const curCls = hid => (hid ? " has-cur" : "");
  function railChapterHead(c, on, cs) {
    // 아직 강의 전인 장(타과목 pack 의 soon): 펼칠 것 없이 이름과 Coming Soon 표시, 누르면 본문에 Coming Soon (app/32-soon.js)
    if (c.soon) return `<div class="rc-top"><div class="rs rs-ch rc-row lv1 rc-soon"><button type="button" class="rc-fold" data-soon-ch="${c.id}" aria-label="${chLab(c)} ${esc(bookCh[c.id].name)} — 아직 강의 전, Coming Soon">` +
      `<span class="rc-name">${chHead(c)}</span><span class="soon-tag">Coming Soon</span></button></div></div>`;
    const k = chapterCounts(c.id), open = chOpen(c.id), key = "c:" + c.id, hid = !open && !!cs && cs.ch === c.id && cs.key !== key;
    return `<div class="rc-top"><div class="rs rs-ch rc-row lv1${curCls(hid)}" data-scope="${key}" aria-current="${on(key)}">` +
      `<button type="button" class="rc-fold" data-ch="${c.id}" aria-expanded="${open}" aria-label="${chLab(c)} ${esc(bookCh[c.id].name)} ${open ? "접기" : "펼치기"}">` +
      `${CHEV(CHEV_R)}<span class="rc-name">${chHead(c)}</span></button>` +
      `${cntBtn(key, `${chLab(c)}`, k)}</div></div>${subStats(key)}`;
  }
  // an N.M row (a 절 in 1·2장, the book's N.M heading in 3·4장): the whole row folds; folded until I open it
  function railFoldRow(key, name, n, on, cs) {
    const open = !!secFold[key], hid = !open && !!cs && cs.secKey === key;
    return `<div class="rs rail-sec lv2${curCls(hid)}" data-scope="${key}" aria-current="${on(key)}">` +
      `<button type="button" class="sec-tog" data-key="${key}" aria-expanded="${open}" aria-label="${esc(name)}${n.quiz ? ` (웹과제 ${n.quiz}문제)` : ""} ${open ? "접기" : "펼치기"}">` +
      `${CHEV(CHEV_R)}<span>${nameWithStar(esc(name), n, key)}</span></button>${cntBtn(key, name, n)}</div>${subStats(key)}`;
  }
  // an N.M.K row (cls "ru-head", or "ru-l1" when nothing is under it) or a topic row under it ("ru-topic", data-key);
  // only the donut on the row — 틀림·고침 are spelled out on hover and in its label.
  // kids: the keys of the rows under it — then a chevron folds them (folded unless I'm on this row or one under it, or I opened it)
  const kidsOpen = (key, kids, on) => ("k:" + key) in secFold ? !!secFold["k:" + key] : on(key) || kids.some(on);
  function railRow(cls, attr, key, label, n, on, kids, holds, tag = "") {      // tag: html after the name inside its button (not in the labels: a soon ■'s Coming Soon)
    const fk = kids ? "k:" + key : "", open = kids && kidsOpen(key, kids, on);
    if (kids && holds && !open) cls += " has-cur";
    // a row with rows under it is one toggle as a whole, like an N.M row (.sec-tog): its chevron is part of the name button, not a button of its own
    const name = kids
      ? `<button type="button" class="ru-open ru-fold" data-fold="${fk}" aria-expanded="${open}" aria-label="${label}${n.quiz ? ` (웹과제 ${n.quiz}문제)` : ""} ${open ? "접기" : "펼치기"}">${CHEV(CHEV_R)}<span>${nameWithStar(label, n, key)}</span></button>`
      : `<button type="button" class="ru-open">${nameWithStar(label, n, key)}${tag}</button>`;
    return `<div class="ru ${cls}${kids ? " has-tog" : ""}" ${attr} aria-current="${on(key)}"><span class="ru-name">${name}</span>` +
      `${cntBtn(key, label, n)}</div>${subStats(key)}`;
  }
  // a leaf's row: its ■ name (or 들어가며 / 마무리)
  // (l.soon: a ■ whose notes are not in Notion yet — 6장, build.js — shows a Coming Soon tag after its name)
  function railLeaf(l, cls, on, byScope) {
    return railRow(cls, byScope ? `data-scope="${l.key}"` : `data-key="${l.key}"`, l.key, esc(l.name), countOf(l.qs), on, null, false, l.soon ? '<span class="soon-tag rail-soon">Coming Soon</span>' : "");
  }
  // an N.M.K row and its leaves (들어가며, then the ■ rows); one with no ■ under it is just the row of its 들어가며 box
  function railNmk(n, cs, on) {
    const inside = !!cs && cs.kind !== "unit" && cs.key !== n.key && cs.leaves.some(l => n.leaves.includes(l));
    const label = esc(`${n.code} ${n.name}`), cnt = countOf(n.qs);
    const holds = !!cs && cs.key !== n.key && cs.leaves.every(l => n.leaves.includes(l));      // the page is one of its boxes (has-cur when folded)
    if (!n.items.length) return railRow("ru-l1 lv3" + (inside ? " is-in" : ""), `data-scope="${n.intro.key}"`, n.intro.key, label, cnt, on, null);
    const kids = n.leaves.map(l => l.key);
    return railRow("ru-head lv3" + (inside ? " is-in" : ""), `data-scope="${n.key}"`, n.key, label, cnt, on, kids, holds) +
      (kidsOpen(n.key, kids, on) ? n.leaves.map(l => railLeaf(l, "ru-topic lv4", on)).join("") : "");
  }
  // a chapter's 연습문제 row: the last row of the chapter, the same level and look as an N.M row (bold, pink) but with no chevron — a box of its own
  // whose page only says what it is (its questions come in the 도전, area 7)
  function railExRow(l, on) {
    return `<div class="rs rail-sec rail-ex lv2" data-scope="${l.key}" aria-current="${on(l.key)}">` +
      `<button type="button" class="ex-open">${esc(l.name)}</button>${cntBtn(l.key, l.name, countOf(l.qs))}</div>${subStats(l.key)}`;
  }
  // everything under the open chapter's head row: its 들어가며, the N.M rows with their N.M.K rows, its 마무리, its 연습문제
  function railBody(c, cs, on) {
    const bc = bookCh[c.id];
    let h = "";
    bc.intro.forEach(l => { h += railLeaf(l, "ru-l1 lv2", on, true); });
    bc.secs.forEach(sec => {
      h += railFoldRow(sec.key, `${sec.code} ${sec.name}`, countOf(sec.qs), on, cs);
      // (a subject page whose 절 holds its boxes directly — a "flat" N.M.K, subject-from-pack.js — lists the ■ rows right under the N.M row)
      if (secFold[sec.key]) sec.nmks.forEach(n => { h += n.flat ? n.leaves.map(l => railLeaf(l, "ru-l1 lv3", on, true)).join("") : railNmk(n, cs, on); });
    });
    bc.outro.forEach(l => { h += railLeaf(l, "ru-l1 lv2", on, true); });
    (bc.ex || []).forEach(l => { h += railExRow(l, on); });
    // N장 한 페이지 정리 (2026-10-14 사용자): the chapter's one printed page, opened in a tab of its own; its PDF beside it (build.js c.onepage)
    if (bc.onepage) h += `<div class="rs rail-sec rail-op lv2"><a class="ex-open" href="${esc(bc.onepage.html)}" target="_blank" rel="noopener">${chLab(bc)} 한 페이지 정리</a>` +
      (bc.onepage.pdf ? `<a class="op-pdf" href="${esc(bc.onepage.pdf)}" download="${chLab(bc)} 한 페이지 정리.pdf" title="PDF로 받기">PDF</a>` : "") + `</div>`;
    return `<div class="rc-body" data-ch="${c.id}">${h}</div>`;
  }
  // How many levels a chapter's 목차 has (2 to 4: 장 · N.M · N.M.K · box), by its make-up, not by what is open: each level's type size follows it
  // (the top and the bottom level are the same size in every chapter; the levels between step down evenly, CSS .rc[data-d])
  const railDepth = bc => (bc.secs.some(s => s.nmks.some(n => !n.flat && n.items.length)) ? 4 : bc.secs.some(s => s.nmks.length) ? 3 : 2);
  function renderRail() {
    // the 도전창 (2026-10-11 사용자): only the rows that hold the 도전's boxes are open, every other row folded — drawn so; what I opened myself is kept for after
    if (!runLive()) { renderRailNow(); return; }
    const mine = secFold;
    secFold = runFold();
    try { renderRailNow(); } finally { secFold = mine; }
  }
  function renderRailNow() {
    // coming to a chapter some other way opens it (as I left it, if I had folded it myself); the other chapters stay as they are
    if (ui.ch !== railCh) { railCh = ui.ch; if (!(("c:" + ui.ch) in secFold)) secFold["c:" + ui.ch] = true; }
    const cs = obMark() || curScope(), csOn = mockNow === null ? cs : null;      // what the page shows (a 모의고사 page: no other row is, app/57-mock.js; 오픈북: the row pressed, 45-openbook.js)
    const on = key => !!csOn && csOn.key === key;
    if (cs && cs.secKey && !(cs.secKey in secFold)) secFold[cs.secKey] = true;       // the N.M the page is in shows its rows
    // (the chapters sit under this subject's row, the top of the 목차: 82-dday.js subjRail)
    const h = subjRail(on, csOn, () => mockRows() + CHAPTERS.map(c => `<section class="rc${!c.soon && chOpen(c.id) ? " is-open" : ""}" data-d="${c.soon ? 2 : railDepth(bookCh[c.id])}">${railChapterHead(c, on, csOn)}${!c.soon && chOpen(c.id) ? railBody(c, csOn, on) : ""}</section>`).join(""));      // (생명과학 모의고사 N회: the first chapters, app/57-mock.js)
    const rail = $("rail");
    // On a wide screen the 목차 box scrolls (a chapter's head row sticks at its top while its rows pass under it);
    // keep where it was scrolled to across redraws (they happen after every answer).
    const keep = rail.scrollTop || 0;
    // the red line: the 도전's range — in the 도전창 and its result screen too, the range the 도전 was started on (2026-10-11 사용자)
    // (오픈북: always the whole subject, so no line — 45-openbook.js)
    rail.innerHTML = h + `<div class="toc-scope" id="tocScope" data-sc="${esc(runLive() ? run.scope || "" : cs && look.ob !== "on" ? cs.key : "")}" aria-hidden="true" hidden></div>`;
    rail.scrollTop = keep;
    subjFit();                            // the subject's name on one line, whole (82-dday.js)
    tocScopeDraw();
    tocPetSync();                         // 펫쌤 stands on a donut of the new 목차 (49-petwalk.js)
    rail.classList.toggle("is-open", railOpen);
    $("railToggle").setAttribute("aria-expanded", String(railOpen));
    $("railToggleText").innerHTML = `<b>${chLab(curCh())}</b> ${esc(curCh().title)}${cs ? ` <span>· ${esc(scopeName(cs))}</span>` : ""}`;
    if (!rail.getBoundingClientRect) return;
    const cur = rail.querySelector('[aria-current="true"], .has-cur');      // and the unit (or 절) I'm on in view (or the folded row that holds it)
    if (!cur) return;
    const a = rail.getBoundingClientRect(), b = cur.getBoundingClientRect();
    if (!a.height) return;
    if (b.top < a.top) rail.scrollTop += b.top - a.top;      // (just into view, at the nearer edge: not to its middle any more, 2026-10-20 사용자)
    else if (b.bottom > a.bottom) rail.scrollTop += b.bottom - a.bottom;
  }
  /* the 도전's range in the 목차 (2026-10-11 사용자): one red line down the left of the rows that 도전 would run now (the 목차's range: curScope — the
     same questions as 도전's badge), from just over the first to just under the last (a box around them looked busier: the line replaced it);
     the rows I look at keep their own tint. The whole subject: beside everything under its row. The 도전창: none. */
  function tocScopeRows(rail, s) {
    if (s.kind === "subj") { const b = rail.querySelector(".sj-body"); return b ? [b, b] : []; }
    if (s.kind === "ch") { const r = rail.querySelector(`.rc-row[data-scope="${s.key}"]`), c = r && r.closest(".rc"); return c ? [c, c] : []; }
    const leaves = new Set(s.leaves), inSc = key => { if (key === s.key) return true; const t = scopeOf(key); return !!t && t.leaves.length > 0 && t.leaves.every(l => leaves.has(l)); };
    const rows = [...rail.querySelectorAll(".rc-row, .rail-sec, .ru")].filter(el => inSc(el.dataset.scope || el.dataset.key || ""));
    if (!rows.length) return [];
    let last = rows[rows.length - 1];
    if (last.nextElementSibling && last.nextElementSibling.classList.contains("rc-stats-sub")) last = last.nextElementSibling;      // (its numbers unfolded under it)
    return [rows[0], last];
  }
  function tocScopeDraw() {
    const rail = $("rail"), box = $("tocScope");
    if (!box || typeof rail.querySelector !== "function" || !rail.getBoundingClientRect) return;
    const s = box.dataset.sc && scopeOf(box.dataset.sc), ends = s ? tocScopeRows(rail, s) : [];
    if (!ends.length) { box.hidden = true; return; }
    const R = rail.getBoundingClientRect(), a = ends[0].getBoundingClientRect(), b = ends[1].getBoundingClientRect();
    if (!a.height && !b.height) { box.hidden = true; return; }
    const top = a.top - R.top + rail.scrollTop - rail.clientTop, pad = 2, gap = 8;      // (px: past the ends · left of the rows' left edge, clear of a chosen row's own bar: 2026-10-11 사용자)
    box.style.top = (top - pad).toFixed(1) + "px";
    box.style.height = (b.bottom - a.top + 2 * pad).toFixed(1) + "px";
    box.style.left = Math.max(0, Math.min(a.left, b.left) - R.left - rail.clientLeft - gap).toFixed(1) + "px";
    box.hidden = false;
  }
  if (typeof window.addEventListener === "function" && typeof window.requestAnimationFrame === "function") {
    window.addEventListener("resize", () => tocScopeDraw());
    if (typeof ResizeObserver === "function") new ResizeObserver(() => tocScopeDraw()).observe($("rail"));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => tocScopeDraw());
  }
  // Under a card whose answer shows: whether a question I missed is checked off yet (a mark in its part of the 개념 정리).
  function noteControls(q) {
    if (!everWrong(q.id)) return "";
    return checkedOff(q.id) ? `<span class="nstate">✓ ${T.done}</span>` : `<span class="nmsg info">컨닝 페이퍼에서 이 부분에 형광펜·밑줄·메모를 남기면 체크돼요</span>`;
  }

  // The card head's right end: 컨닝 (in a 도전).
  // 컨닝 as a pill: before the answer "▤ 2/3" = how many are left of the most allowed (greyed and off at 0; how many seconds is told in the
  // 컨닝 window only), after it "▤ 컨닝 페이퍼" (no limit, marking allowed)
  function peekPill(q) {
    if (!run || run.kind !== "one") return "";      // in a 도전 the 컨닝 button is area 7's (1 + 2, see updateAreaBtns)
    if (answerOpen(q.id)) return `<button type="button" class="pill-btn btn-peek" data-act="peek"><span aria-hidden="true">▤</span> 컨닝 페이퍼</button>`;
    const left = PEEK_MAX - (run.peeks[q.id] || 0);
    const tip = `컨닝하기: 개념 정리를 ${PEEK_SECS}초 동안 보기 (${PEEK_MAX}번 중 ${left}번 남음)`;
    return `<button type="button" class="pill-btn btn-peek" data-act="peek"${left > 0 ? "" : " disabled"} title="${tip}" aria-label="${tip}"><span aria-hidden="true">▤</span> ${left}/${PEEK_MAX}</button>`;
  }
  // The number badge of a card is a circle with the number in it, like the one of 개념 체크 (예제) (2026-10-11 사용자: no more ★). Its rim says how it
  // went: green = right at the first try (or right at once in a 복습 of the 오답노트: was-fix), red = wrong now or not right at the first try (plain: not
  // solved yet; the state is data-mark too). Pressing it fills it yellow = my 책갈피 on this question. Outside the 도전창 it is 펫쌤 thinking until it is
  // answered, reacting, then the circle (49-pet.js petMood); in the 도전창 it is the plain circle — the 진행도's 펫쌤 reacts there (44-runprog.js), and
  // the rim follows this 도전's first check of it (run.got).
  const NUM_RING = `<svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="23"/></svg>`;
  const REVEAL_BTN = `<button type="button" class="btn btn-ghost btn-sm" data-act="reveal">정답 보기</button>`;
  function starBtn(q) {
    const r = P[q.id], on = !!B[q.id], live = runLive(), got = live ? run.got[q.id] : undefined;
    let rim = esUnsure(q.id) ? "unsure" : !r || !r.tries || r.ok === null ? "" : r.ok === false ? "wrong" : r.wrongs === 0 ? "right" : r.rev ? "fix" : "wrong";
    if (got === "right" && rim === "wrong" && r.ok) rim = "right";      // (missed some day before, right at once in this 도전)
    // the 도전창 (2026-10-11 사용자): the circle is the number only, yellow when it is a 책갈피 — right or wrong is kept (P, run.got) but not shown
    // there. Its result (2026-10-12 사용자): the rim is this 도전's own (run.got, what the 진행도's dots showed), and nowhere else in the result
    if (live) rim = runShowsEnd() ? { right: "right", wrong: "wrong", unsure: "unsure", fixed: "fixed" }[got] || "" : "";
    const said = { right: "한 번에 맞혔어요", wrong: r && r.ok ? "한 번에 못 맞혔어요" : "틀렸어요", fix: "오답노트에서 복습했어요", unsure: "애매하다고 채점됐어요", fixed: "고쳐서 맞혔어요" }[rim];
    const mood = live ? "" : petMood(q.id, !on && (q.essay ? esFresh(q) : !isChecked(q.id)));      // 펫쌤 thinks until it is answered, reacts, then the circle (49-pet.js)
    return `<button type="button" class="ck-no q-star${rim ? " was-" + rim : ""}${on ? " on" : ""}" data-act="bookmark" aria-pressed="${on}"${mood ? ` data-pet="${mood}"` : ""} data-mark="${rim === "fix" || rim === "fixed" ? "right" : rim || "none"}" ` +
      `title="${said ? said + " · " : ""}번호를 누르면 노란색으로 채워지고 책갈피에 꽂혀요" aria-label="${q.n}번 문제 책갈피">${petNumIn(mood, q.n, NUM_RING)}</button>`;
  }
  // the reaction is over: only the number turns into its circle (the card keeps its focus and scroll)
  function starRedraw(id) {
    const card = $("q-" + id), b = card && card.querySelector ? card.querySelector(".q-star") : null;
    if (b && byId[id]) b.outerHTML = starBtn(byId[id]);
  }
  // 메모 at the head's right end, like a 개념 box's (2026-10-10 사용자): the memo icon opens the box under the question, then the button is 저장
  // (v3: in a 도전 the question's memo is area 3's 메모 button — the memo window, app/23-side.js; a card shown outside a 도전 keeps its own)
  const memoBtn = q => memoEdit[q.id] !== undefined ? `<button type="button" class="btn btn-primary btn-sm cn-btn is-save" data-act="memo-save">저장</button>` :
    `<button type="button" class="cn-btn cn-pen-b" data-act="memo-open" aria-label="내 메모" title="내 메모">${CN_MEMO}</button>`;
  const cardTools = q => peekPill(q) + (run ? "" : memoBtn(q));
  // 서술형 (essay) card: no options — a box for my answer and a send button; the AI grades it (33-essay.js esCard)
  function cardInner(q) {
    const r = P[q.id];
    const s = statusOf(q.id);
    const checked = isChecked(q.id);
    const done = answerOpen(q.id);
    const out = misses(q);                      // wrong picks of this attempt, marked red
    const pick = done ? r.pick : draft[q.id];   // while still picking, only the new choice is selected
    let h = `<div class="q-head">${starBtn(q)}${quizTag(q)}` +
      `<span class="q-tools">${cardTools(q)}</span></div>`;
    // (코드 블록이 든 문제 글은 <div>: <p> 안의 <pre> 는 브라우저가 <p> 를 거기서 끝내 뒤 글이 펜 밖으로 나간다)
    const qTag = /<pre\b/.test(q.q) ? "div" : "p";
    h += `<${qTag} class="q-text" id="qt-${q.id}" data-tx="q:${q.id}:q">${q.q}</${qTag}>`;
    if (q.fig) h += `<figure class="q-fig">${FIG[q.fig]}${q.legend ? LEGEND : ""}</figure>`;
    if (q.box) h += `<div class="q-box">${q.box.map((t, i) => `<p data-tx="q:${q.id}:b${i}">${t}</p>`).join("")}</div>`;
    if (q.essay) h += esCard(q);
    else if (q.short) h += shortCard(q);
    else {
    h += `<div class="opts${done ? " done" : ""}" role="radiogroup" aria-labelledby="qt-${q.id}">`;
    q.o.forEach((t, i) => {
      const isPick = pick === i;
      const isAns = done && i === q.a;
      const isMiss = out.has(i);
      const cls = "opt" + (isPick ? " is-picked" : "") + (isAns ? " is-answer" : "") + (isMiss ? " is-miss" : "");
      h += `<div class="opt-row"><label class="${cls}"><input type="radio" name="r-${q.id}" id="r-${q.id}-${i}" value="${i}"${isPick ? " checked" : ""}${done || isMiss ? " disabled" : ""}>` +
        `<span class="opt-dot" aria-hidden="true"></span><span class="opt-key">${LETTERS[i]}.</span><span class="opt-text" data-tx="q:${q.id}:o${i}">${t}</span></label></div>`;
      if (isAns) h += `<p class="why-miss why-ans" role="note" aria-label="정답 풀이" data-tx="q:${q.id}:e">${q.e}</p>`;
      else if (isMiss && q.w && q.w[i]) h += `<p class="why-miss" role="note" aria-label="고른 오답 풀이" data-tx="q:${q.id}:w${i}">${missNote(q, i)}</p>`;
      else if (done && q.w && q.w[i]) h += `<p class="why-miss" role="note" aria-label="안 고른 오답 풀이" data-tx="q:${q.id}:w${i}">${q.w[i]}</p>`;   // once the answer shows, every option's note: answer green, the rest red
    });
    h += `</div>`;
    }
    const one = run && run.kind === "one";
    const inRun = run && !one && !run.done;      // (the result screen's card in area 6 is solved like any other: 정답 확인)
    // In a 도전 there is no 정답 확인 button: › (beside the card) grades the choice. 문제 보기 and the 오답노트 have no › , so they keep it.
    const checkBtn = inRun || q.essay ? "" : `<button type="button" class="btn btn-primary" data-act="check"${draft[q.id] === undefined ? " disabled" : ""}>정답 확인</button>`;
    const row = items => inRun ? (items ? `<div class="q-actions qa-solo"><div class="qa-m">${items}</div></div>` : "") : `<div class="q-actions">${checkBtn}${items}</div>`;
    if (q.essay ? esFresh(q) : !checked) {
      // a 단답 has 정답 보기 before any try too, also in a 도전 (2026-10-16 사용자): it counts as a wrong try (30-actions.js reveal)
      if (!q.essay) h += row(q.short ? REVEAL_BTN : "");
      h += (memo69() ? "" : memoBox(q)) + SHARE.qBox(q);
      if (one) h += runNav("");
    } else if (!q.essay && !done) {
      // Wrong, answer still hidden: choose again among the options left (› grades it), or give up and see the answer.
      // No 단원 위치 yet: its last step is often the answer's own word (e.g. "› 생태계").
      h += row(inRun && !q.short ? "" : REVEAL_BTN);
      h += (memo69() ? "" : memoBox(q)) + SHARE.qBox(q);
      if (one) h += runNav("");
    } else {
      // Answer showing: 단원 위치 (with the check state and my tries), my memo, then one row at the bottom —
      // ← 이전 · 다음 문제 →   (컨닝 페이퍼·책갈피·메모 are in the card's head)
      const mid = "";      // (a 서술형 is written and sent again in its own box: no 다시 풀기)
      // 틀린 단답은 정답이 보여도 다시 써서 확인할 수 있다 (10-state.js shRedo): 도전 중에는 › 가, 아니면 바로 밑의 정답 확인이 채점한다
      const redo = q.short && shRedo(q.id) && !inRun ? checkBtn : "";
      if (redo && !one && !run) h += `<div class="q-actions">${redo}</div>`;
      if (!run) h += `<div class="where"><p class="where-lab">${T.where}</p>${crumbs(q)}` +
        `<div class="where-row">${noteControls(q)}</div></div>`;
      h += (memo69() ? "" : memoBox(q)) + SHARE.qBox(q);
      h += one ? runNav(mid || redo) : run ? row(mid) : (mid ? `<div class="q-actions">${mid}</div>` : "");
    }
    return h;
  }

  // A real quiz question says so (and which one) on its card and in the lists.
  // A 연습문제 (the textbook's end-of-chapter question) says so too: 교재 N장 연습문제 M번.
  // a pack 유제's flags (q.fl, subject-from-pack.js): 기출 = the 소스(족보) question as it was · 기출 변형 = made after one · 교수님 강조 = made from what the lectures stressed
  const FLAG_NAME = { past: "기출", var: "기출 변형", prof: "교수님 강조" };
  const flagTags = q => (q.fl || []).filter(f => FLAG_NAME[f]).map(f => `<span class="q-real q-fl q-fl-${f}" title="${esc(f === "prof" ? "강의에서 교수님이 강조한 내용으로 만든 문제" : q.ref || FLAG_NAME[f])}">${FLAG_NAME[f]}</span>`).join("");
  const quizTag = q => (isQuiz(q) ? `<span class="q-real" title="웹과제에 나온 문제">웹과제 ${q.k.ch}장 ${q.k.no}번</span>` : isEx(q) ? `<span class="q-real q-ex" title="교재 ${q.x.ch}장 끝 문제">교재 ${q.x.ch}장 연습문제 ${q.x.no}번</span>` : "") + flagTags(q) +
    (q.old ? `<span class="q-real q-old" title="내용이 새로 바뀌기 전의 문제예요. 내 기록이 있어서 남겨 두었어요">이전 문항</span>` : "");

  // "3.1.2 유사분열 세포주기 › ■ 소제목 › 항목": the Notion headings to open, in order, as written there — but the N.M.K and the ■ by the book's words
  // (the ■ only where the Notion step is the heading that the book's ■ text took the place of in the card, c.o).
  function bookLoc(q) {
    const loc = q.loc && q.loc.length ? q.loc.slice() : [unitById[q.u].title], m = /^(\d+(?:\.\d+)+)\s+(.*)$/.exec(loc[0]), n = m && nmkByKey["s:" + m[1]];
    if (n) loc[0] = `${n.code} ${n.name}`;
    const l = leafOfQ(q);
    if (l && l.kind === "item" && loc.length > 1 && l.parts[0].c.o === loc[1]) loc[1] = l.name;
    return loc;
  }
  function crumbs(q) {
    const loc = bookLoc(q);
    return `<ol class="crumbs" aria-label="${T.where}">${loc.map((s, i) => {
      const m = i === 0 && /^(\d+(?:\.\d+)+)\s+(.*)$/.exec(s);
      return `<li${i === loc.length - 1 ? ` class="last"` : ""}>${m ? `<span class="crumb-no">${m[1]}</span> ${esc(m[2])}` : esc(s)}</li>`;
    }).join("")}</ol>`;
  }

  // in a 도전 (and 문제 보기) the question's memo is in the memo window (area 6, app/23-side.js), never on the card
  const memo69 = () => !!run;
  // 내 메모: the box under the question (a 도전 on a wide screen: beside it) while the head's 메모 button has it open (저장 closes it). A saved memo shows only once the answer is open —
  // while I am still solving, what I wrote last time stays hidden (2026-10-10 사용자). Memos can be shown to friends (target/fb-share.js, SHARE.qBox).
  function memoBox(q) {
    const id = q.id;
    if (memoEdit[id] !== undefined) return `<div class="memo memo-free"><textarea class="memo-input" id="memo-${id}" data-memo="${id}" rows="4" maxlength="${MEMO_MAX}" aria-label="내 메모" placeholder="헷갈린 점, 외울 포인트, 다음에 볼 것…">${esc(memoEdit[id])}</textarea></div>`;
    return M[id] && answerOpen(id) ? `<div class="memo memo-free is-saved"><p class="memo-text">${esc(M[id].text)}</p></div>` : "";
  }

  // After "개념 정리에서 보기" / "위치로" (both in the 오답노트): a bar that leads back there.
  function backBar() {
    if (!backTo) return "";
    const q = backTo.id ? byId[backTo.id] : null;
    return `<div class="back-bar"><button type="button" class="btn btn-primary btn-sm" data-act="back">← 오답노트로 돌아가기</button>${q ? `<span>${esc(q.c)}</span>` : ""}</div>`;
  }
  // Every button that starts a 도전 looks the same: filled, ▶, and (how many questions come). Going somewhere else is a text link with ›.
  const goLabel = (label, n) => `<i aria-hidden="true">&#9654;&#65038;</i>${label}${typeof n === "number" ? ` <span class="go-n">(${n})</span>` : ""}`;
  const goBtn = (label, n, attrs, cls) => `<button type="button" class="btn btn-go${cls ? " " + cls : ""}" ${attrs}>${goLabel(label, n)}</button>`;
  /* ---------------- 본문: the page is cards ----------------
     A page is the boxes of the 목차 row I opened, one after another — no heading lines of the 목차 on it (no 장, N.M or N.M.K line): a ■ row shows its one box,
     an N.M.K row its 들어가며 box and its ■ boxes, an N.M row or a 장 all the boxes under it. A box (a leaf of the book's table, toc-book.js): its bold ■ title (the book's words; 들어가며 / 마무리), the 개념 체크 slot and the notes of each site card it holds.
     CARDS (build.js): {unit id: [{k, t: topic block id, title, ts: the title lines to draw above the notes, html}]}. A unit that sits inside another one (HOST: u07, u08 in u06) has no cards of its own. */
  const studyOf = uid => STUDY[uid] || (CARDS[uid] || []).map(c => c.html).join("");
  // The notes a box shows, from what its .notes carries in data- (a repaint after a new mark, marksChanged, shows the same part again; the 펫쌤 and 질문 ask with the same):
  // a card ({unit, card}), a topic ({unit, topic}), a whole unit ({unit}), a whole N.M.K ({s}) or a whole leaf ({leaf}).
  const boxHtml = d => {
    if (d.leaf) { const l = leafByKey[d.leaf]; return l ? l.parts.map(p => p.c.html).join("") : ""; }
    const cs = CARDS[d.unit] || [];
    if (d.card !== undefined && d.card !== "") return (cs[+d.card] || {}).html || "";
    if (d.s) { const n = nmkByKey["s:" + d.s]; return n ? n.leaves.map(l => boxHtml({ leaf: l.key })).join("") : ""; }
    if (d.topic) { const c = cs.find(x => x.t === d.topic); return c ? c.html : ""; }
    return studyOf(d.unit);
  };
  const notesBox = d => `<div class="study-body notes" data-ch="${d.ch}" data-unit="${d.unit}"${d.topic ? ` data-topic="${d.topic}"` : ""} data-card="${d.card}">${boxHtml(d)}</div>`;
  // the bold title line over a card's notes: what build.js set (c.ts: the box's ■ where its notes do not open with the Notion heading the ■ took the place of)
  const titlesOf = c => (Array.isArray(c.ts) ? c.ts : []);
  // a title line can be marked too (2026-10-09 사용자: box 안 글은 제목까지 전부): tt:<unit>:<card>[.<n>] (boxLeafOf finds its box by it)
  const titleTx = (p, i) => `tt:${p.u.id}:${p.c.k}${i ? "." + i : ""}`;
  // What a part of a box asks the 개념 체크 about (and where its marks, notes and checks live)
  const partD = p => { const d = { ch: p.u.ch, unit: p.u.id, card: p.c.k }; if (p.c.t) d.topic = p.c.t; return d; };
  const leafName = l => l.name;
  /* One box at a time (2026-10-10 사용자): the page (5) shows one box of the 목차 row I opened (boxCur: ui.at, else the row's first); pulling on past
     its end (or its top) turns to the next box (or the one before), with some resistance (22-pager.js). Its name is the box's own head line (.box-ttl, sticky in the box: they move as one).
     v3 (2026-10-11 사용자): the box has no buttons of its own — 메모 · 펫쌤 보충 설명 · 예제 are area 3's (a phone: row 3), and what they open is
     area 6's one window (app/23-side.js). */
  const pageBoxes = s => (s ? s.leaves.filter(l => !isExLeaf(l)) : []);
  // 설정 · 개념창 보기 "모두" (2026-10-20 사용자): every box of the row, one under another, each under its own sticky name line; boxCur is then the
  // box I am looking at (ui.at, kept by the scrolling: 22-pager.js boxFollow), and nothing turns a box
  const boxesAll = () => look.boxes === "all";
  function boxCur(s) { const ls = pageBoxes(s || curScope()); return ls.find(l => l.key === ui.at) || ls[0] || null; }
  const BX_EX = `<svg viewBox="0 0 32 32" width="19" height="19" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="21" height="21" rx="3.5"/><path d="M10.5 16.5l4 4 7.5-9"/></g></svg>`;
  const boxGroup = l => l.parts.map(partD);
  const boxHas = (l, kind) => (kind === "ex" ? checksFor({ group: boxGroup(l) }).length > 0 : petCardsOfLeaf(l).length > 0);
  const bxNone = kind => (kind === "ex" ? "이 내용은 예제가 없어요" : "이 내용은 펫쌤 설명이 없어요");
  // the 예제 window of a box: its 개념 체크
  function exSide(l) {
    const s = ckSlot({ group: boxGroup(l) });
    return `<aside class="ex-side${s ? "" : " is-empty"}" aria-label="예제 · ${esc(leafName(l))}"><p class="ex-t">예제 · ${esc(leafName(l))}</p>${s || `<p class="ex-none">이 내용은 예제가 없어요</p>`}</aside>`;
  }
  // a box: its notes (its own first title line is drawn as the head line .box-ttl instead: CSS hides it in the box)
  function leafCard(l) {
    const p0 = l.parts[0];
    const card = `<article class="card-box" id="cb-${p0.u.id}-${p0.c.k}" data-leaf="${l.key}" aria-label="${esc(l.name)}">` +
      l.parts.map(p => titlesOf(p.c).map((t, i) => `<p class="cb-title" data-tx="${titleTx(p, i)}">${esc(t)}</p>`).join("") + notesBox(partD(p))).join("") + `</article>`;
    ckReg({ group: boxGroup(l) });
    return card;
  }
  // the box's name over it: its title line (a bold cb-title, or the n-ttl heading its notes open with), else its 목차 name
  // (b: the n-ttl heading's Notion block, so the pen marks the name line as that block: 50-marks.js ROOT_SEL — the heading itself is hidden)
  function boxTitleOf(l, withBlock) {
    for (const p of l.parts) {
      const t = titlesOf(p.c);
      if (t.length) return withBlock ? { h: esc(t[0]), b: "", tx: titleTx(p, 0) } : esc(t[0]);
      const m = /<h\d class="n-h [^"]*n-ttl[^"]*"([^>]*)><span class="bt">([\s\S]*?)<\/span><\/h\d>/.exec(p.c.html || "");
      if (m) { const h = m[2].replace(/<[^>]+>/g, ""), b = (/data-b="([^"]+)"/.exec(m[1]) || [])[1] || ""; return withBlock ? { h, b } : h; }
    }
    return withBlock ? { h: esc(l.name), b: "" } : esc(l.name);
  }
  // the box's name line: the first thing in #study, sticky at the top of the page while the box scrolls under it — the same element as the box's
  // (2026-10-11 사용자: pulled past the box's end it must move with the box as one, never apart); its height is kept (two lines at most), so nothing moves when it comes.
  // The pen works on it (2026-10-14 사용자): an n-ttl name is that heading's block (data-b > .bt); a bold cb-title name is that line's text (data-tx titleTx);
  // a 목차 name alone is a text of its own (data-tx "ttl:<box>")
  const boxTtl = (l, noId) => {
    const t = boxTitleOf(l, true);
    return `<div class="box-ttl"${noId ? "" : ' id="boxTtl"'} role="heading" aria-level="2" data-ch="${esc(l.ch)}"${t.b ? ` data-b="${esc(t.b)}"` : ""}>` +
      `<span${t.b ? ' class="bt"' : ` data-tx="${esc(t.tx || "ttl:" + l.key)}"`}>${t.h}</span>${ttsBtn("b:" + l.key, "이 box")}</div>`;      // (its right end: 읽어 주기, 49-tts.js)
  };
  // (fb-share.js still asks for a box's own window on a phone: a friend's note is the memo window's now)
  function boxWinOpen() { sideShow("memo"); }
  // close what covers a phone's row 2 — the 펫쌤 채팅 (≡ is its red ×), else 펫쌤 보충 설명 · 예제 · the profile · 설정; false when nothing does
  function menuShut() {
    if (areaWide()) return false;
    if (chatOn()) { petDropShow(false); return true; }
    if (sideKind && sideKind !== "memo") { sideHide(); return true; }
    return false;
  }
  const MENU_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>';
  const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/></svg>';      // (the same size as ≡)
  // (2026-10-13 사용자: a window over row 2 no longer turns ≡ into × — ≡ and the buttons of row 3 / the profile show one screen at a time, 82-dday.js menuPress)
  function menuSync() {
    const b = $("menuBtn"), narrow = !areaWide(), chat = narrow && chatOn();
    // a phone's 도전창 (2026-10-11 사용자): with nothing over it, ≡'s place is 나가기 — a red × (row 1 has no room for the word)
    const quit = narrow && !chat && runLive();
    const k = chat ? "chat" : quit ? "quit" : "menu", name = chat ? "펫쌤 채팅 닫기" : quit ? "도전 나가기" : "과목 · 목차";
    if (b.dataset.k === k) return;
    b.dataset.k = k;
    b.className = "menu-btn" + (chat || quit ? " is-chat-x" : "");      // every × is red (2026-10-11 사용자)
    b.innerHTML = chat || quit ? CLOSE_ICON : MENU_ICON;
    b.setAttribute("aria-label", name);
    b.title = name;
  }
  // The page below the 목차 row: the one box it is at. A chapter's 연습문제 has no notes: its page says what it is.
  function renderUnit() {
    const s = curScope(), cur = boxCur(s);
    ckPageReset();             // the boxes of this page, in order (47-check.js)
    let h;
    if (s.kind === "unit" && isExLeaf(s.leaf)) h = `<section class="ex-page"><h2>${esc(s.leaf.name)}</h2><p>교재 ${chLab(chById[s.ch])} 끝에 있는 연습문제를 풀어 보는 곳이에요.</p><p><b>도전</b>을 누르면 ${s.leaf.qs.length}문제를 차례로 풀어요.</p></section>`;
    else h = backBar() +
      `<section class="study cards${boxPage(s) ? "" : " study-group"}${cur && boxesAll() ? " study-all" : ""}" id="study">${!cur ? "" : boxesAll()
        ? pageBoxes(s).map((l, i) => `<div class="bx-one" data-bx="${l.key}">${boxTtl(l, i > 0)}${leafCard(l)}</div>`).join("")      // (#boxTtl: the first one's, 53-boxedit.js)
        : boxTtl(cur) + leafCard(cur)}</section>`;
    $("main").innerHTML = h;
    menuSync();
  }

  /* a 총정리 한 페이지 box (pack box.wide → card.wide) takes areas 2 · 3 · 5 · 6 whole (shell.html .box-wide, 오소입 2026-10-16 사용자) — only while it is
     the box I am on: 개념창 보기 모두 shows the whole subject, and the 총정리 box at its end hid area 3 on every box (2026-10-21 사용자). With 모두 the box
     I am on stays where it was on the screen when the column widens or narrows (22-pager.js boxFollow · boxShow call this as I scroll) */
  let boxWideOn = false;
  function boxWideSync() {
    const b = run ? null : boxCur(curScope()), wide = !!(b && b.parts && b.parts.some(p => p.c && p.c.wide)), w = $("wrap");
    if (boxWideOn === wide) return;
    boxWideOn = wide;
    const m = $("main"), el = b && boxesAll() && m.querySelector && m.querySelector(`.bx-one[data-bx="${b.key}"]`);
    const top = el && el.getBoundingClientRect ? el.getBoundingClientRect().top : null;
    w.classList.toggle("box-wide", wide);
    if (top !== null) { const s = walkScroller(), d = el.getBoundingClientRect().top - top; if (d) s === m ? (m.scrollTop += d) : window.scrollBy(0, d); }
  }

  function renderMain() {
    boxWideSync();
    if (run) renderRun(); else renderUnit();
    menuSync();                            // (a phone: ≡, × or 도전 나가기)
    sideRender();               // area 6's window follows the box (the question): app/23-side.js
    paintMain();
    boxFaces();                 // who else is looking at the box: their faces on its top left edge (target/fb-presence.js)
    bodyEls().forEach(el => { richPaint(el); edFitAll(el); });      // math and diagrams of a pack page (21-rich.js); an open editor's height (51-notes.js)
    updateAreaBtns();           // area 3 (and 2 in a 도전) follows the page
    pgFit();                    // 6 · 9 is as tall as the page (22-pager.js)
    petSync();                  // the 펫쌤 panel follows the page (part 49)
    ttsSync();                  // 읽어 주기 stops when what it reads is gone (49-tts.js)
  }
  function renderAll() { applyRunLive(); renderStats(); renderRail(); renderMain(); setSync(); }

  // Re-render one question in place (keeps scroll position and other cards' drafts).
  function refresh(id) {
    if (run) renderMain();                 // the buttons under a 도전 card change with its state
    else redrawCard(id);
    renderStats();
    renderRail();
  }

