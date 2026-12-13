  /* ---------------- 도전 진행도: area 2 in the 도전창 (a phone: the top of row 2), 2026-10-11 사용자 ----------------
     ‹ 이전 (2:1) · the 진행도 · 다음 › (2:1). The 진행도 = one dot per question of the box the question is in (a 도전 runs over its boxes one
     after another, runBoxAt). 펫쌤 — as big as when it is carried out of the 목차 (1.7×) — sits on the question's dot: it thinks along while I
     pick, pats me when I miss, cheers when I hit and then eyes the snack (petSnackSvg, 49-snack.js) that lies on the next dot, the only dot with
     one; on to the next question it hops there and eats it happily. The box done, it goes into › and is gone; the 목차's 펫쌤 (a soul all along
     the 도전) wakes, cheers and hops to the next box's row (walkRunHop, 49-petwalk.js) while the next box's name slides by in the 진행도's place
     (a wide screen and a phone alike: 2026-10-11 사용자), then 펫쌤 pops out of ‹ onto the first dot and the dots come up. Back over a box it goes the other way (into ‹, out of ›).
     펫쌤 is the 컨닝 button (data-run-btn="peek": title = what it does, data-peek = how many are left). Thinking long on a question, it says now
     and then in a grey bubble beside it that it can help (inside area 2: nothing of the question is covered, a phone too).
     More dots than room: the ones around the question show, … at the ends, and the row slides along as I go.
     펫쌤 sits on its own floor (.rp-floor, 49-floor.js: a nest, water …), drawn behind the dots so the question's dot shows on it; it slides
     from dot to dot with 펫쌤 and flattens away / spreads out again in a box change (rpFloorGo).
     The smoke tests have no real page: there only the HTML is drawn (rpReal). */
  // The dots spread evenly over the room between ‹ and › (one slot each, its dot in the middle); only when a slot would be narrower than
  // RP_MIN_W (about as wide as 펫쌤's face, so the snack next to it still shows) do the ones around the question show with … at the ends
  // (2026-10-11 사용자). A phone (row 1's middle, between ≡ and the profile): three dots at most — the question's and the two beside it — and … (2026-10-11 사용자).
  const RP_MIN_W = 40, RP_PHONE_N = 3, RP_MORE = 14;          // px: the narrowest slot · a phone's dots · the … at an end
  const RP_BTN_W = 96, RP_BTN_P = 80, RP_GAP = 8;           // area 2's ‹ › (2:1: 96×48, a phone 80×40) and the gap beside them
  // the snack: as big as its dot's slot lets it be (CSS: 32px at most on a wide screen, 26px on a phone) — "간식이 너무 작대" (2026-10-11 사용자);
  // eaten (RP_EAT_MS): it sits in front of 펫쌤's mouth and goes in three bites, crumbs flying, then a heart
  const RP_SNACK = 32, RP_EAT_MS = 1800;
  const RP_SAY = ["제가 도와드릴까요?", "제가 도움이 될지도 몰라요..", "저를 눌러보세요! ><", "막히면 저를 눌러 봐요", "개념 정리, 살짝 보여 드릴까요?", "같이 볼래요? 저를 눌러요"];
  const RP_SAY_FIRST = 25000, RP_SAY_EVERY = 30000, RP_SAY_MS = 5000;      // ms: thinking this long → the first bubble · the next ones · how long one stays
  let rpv = null;            // what area 2 shows: {run, key, i, id, got, skin, dots (what the dots were drawn from), busy (a box change going on), moodT}
  let rpTok = 0;             // the box change going on (a newer one, or a press in between, ends it)
  let rpTocKey = "";         // the box row the 목차's 펫쌤 stands on in the 도전창 (49-petwalk.js walkTarget): it moves only when a box is done
  let rpSayT = 0, rpSayH = 0, rpSayLast = "";
  let rpReact = null;        // 펫쌤's reaction going on: {id, mood (joy · pat · eat), fx, until} — kept here, so any drawing of area 2 in between keeps it
  const rpStill = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rpReal = bar => typeof bar.querySelector === "function" && typeof window.requestAnimationFrame === "function" && typeof document.createElement === "function";
  // the box of question i of the 도전: the questions in a row from the same box (a, b: the first and the last), k = i's place among them
  function runBoxAt(i) {
    const keyAt = j => { const q = byId[run.ids[j]], l = q && leafOfQ(q); return l ? l.key : "u:" + (q ? q.u : ""); };
    const key = keyAt(i);
    let a = i, b = i;
    while (a > 0 && keyAt(a - 1) === key) a--;
    while (b < run.ids.length - 1 && keyAt(b + 1) === key) b++;
    return { key, a, b, k: i - a, leaf: leafByKey[key] || null };
  }
  // what area 2 should show now: the box's questions, the window of dots that fit (m from a), the 컨닝 button's words
  function rpState(bar) {
    const bx = runBoxAt(run.i), ids = run.ids.slice(bx.a, bx.b + 1), id = run.ids[run.i], n = ids.length;
    const wide = areaWide();
    // the room: the 진행도's own place (#runMid: between ‹ and › on a wide screen; a phone: the middle of row 1, ‹ › being in row 3), else
    // the bar less its two buttons
    const mid = typeof bar.querySelector === "function" ? bar.querySelector("#runMid") : null;
    const room = mid && mid.clientWidth > 0 ? mid.clientWidth : bar.clientWidth > 0 ? bar.clientWidth - 2 * ((wide ? RP_BTN_W : RP_BTN_P) + RP_GAP) : 0;
    let m = n, a = 0, st = room ? room / n : 0;
    if (!wide ? n > RP_PHONE_N : room && st < RP_MIN_W) {
      m = !wide ? RP_PHONE_N : Math.max(3, Math.floor((room - 2 * RP_MORE) / RP_MIN_W));
      st = room ? (room - 2 * RP_MORE) / m : 0;
      a = Math.max(0, Math.min(n - m, bx.k - Math.floor((m - 1) / 2)));
    }
    const open = answerOpen(id), left = PEEK_MAX - (run.peeks[id] || 0), got = run.got[id] || "";
    const tip = open ? "컨닝 페이퍼: 개념 정리를 시간 제한 없이 보기" : `컨닝하기: 개념 정리를 ${PEEK_SECS}초 동안 보기 (${PEEK_MAX}번 중 ${left}번 남음)`;
    // its mood: a reaction going on (joy · pat · eat), else eyeing the next snack once the question is right (at the first check or later), else thinking along
    const r = rpReact && rpReact.id === id && rpReact.until > Date.now() ? rpReact : null, rec = P[id];
    const want = got === "right" || (isChecked(id) && !!rec && rec.ok === true);
    return { key: bx.key, leaf: bx.leaf, ids, n, k: bx.k, m, a, e: m < n ? 1 : 0, st, id, got, want, react: r, mood: r ? r.mood : want ? "want" : "think", fx: r ? r.fx : want ? "want" : "",
      tip, left, off: !open && left <= 0 };
  }
  // ‹ › are an arrow each, nothing more (2026-10-11 사용자): what they do now (이전 / 마지막 문제로 · 건너뛰기 / 다음 문제 / 결과 보기 / 정답 확인) is
  // their title and name; 다음 when it goes on from an answer (is-go) is the accent colour
  const RP_ARROW = d => `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
  const rpPrevHtml = t => `<button type="button" class="rb-b rb-prev" data-run-btn="prev" title="${t.prev}" aria-label="${t.prev}"${t.prevOff ? " disabled" : ""}>${RP_ARROW("M19 12H5M11 6l-6 6 6 6")}</button>`;
  const rpNextHtml = t => `<button type="button" class="rb-b rb-next${t.go ? " is-go" : ""}" data-run-btn="fwd" title="${t.next}" aria-label="${t.next}">${RP_ARROW("M5 12h14M13 6l6 6-6 6")}</button>`;
  // the dots: done ones green (right at the first check) / red (wrong) / yellow (a 서술형 graded 애매, 33-essay.js) / grey (passed by), the question's under 펫쌤, the snack on the next one.
  // o.fresh: the next snack has just come
  function rpDots(s, o) {
    o = o || {};
    return s.ids.map((id, j) => {
      const g = run.got[id], cls = j === s.k ? " is-now" : g === "right" ? " is-ok" : g === "wrong" ? " is-bad" : g === "unsure" ? " is-unsure" : g === "fixed" ? " is-fix" : j < s.k ? " is-skip" : "";
      const snack = s.want && j === s.k + 1 ? `<span class="rp-snack${o.fresh ? " is-new" : ""}${s.mood === "want" ? " is-wish" : ""}">${petSnackSvg(petS.skin, RP_SNACK)}</span>` : "";
      return `<li class="rp-dot${cls}${snack ? " has-snack" : ""}">${snack}</li>`;
    }).join("");
  }
  const rpDotsKey = s => s.key + "|" + s.k + "|" + s.want + "|" + (s.mood === "want") + "|" + s.ids.map(id => run.got[id] || "").join(",");
  const rpVars = s => `--m:${s.m};--a:${s.a};--e:${s.e};--k:${s.k}${s.st ? `;--st:${s.st.toFixed(2)}px` : ""}`;
  const rpSr = s => `${s.n}문제 중 ${s.k + 1}번째`;
  const rpPetAttrs = s => `${s.off ? " disabled" : ""} title="${s.tip}" aria-label="${s.tip}" data-peek="${s.left}/${PEEK_MAX}"${s.fx ? ` data-fx="${s.fx}"` : ""}`;
  function rpHtml(s, wait) {
    return `<div class="rp${wait ? " is-wait" : ""}" data-box="${esc(s.key)}" style="${rpVars(s)}"><span class="sr-only rp-sr">${rpSr(s)}</span>` +
      `<span class="rp-floor" aria-hidden="true">${petFloorSvg(petS.skin)}</span>` +
      `<span class="rp-more is-l" aria-hidden="true"${s.a > 0 ? "" : " hidden"}>…</span><div class="rp-clip"><ol class="rp-dots" aria-hidden="true">${rpDots(s)}</ol></div>` +
      `<span class="rp-more is-r" aria-hidden="true"${s.a + s.m < s.n ? "" : " hidden"}>…</span>` +
      `<button type="button" class="rp-pet" data-run-btn="peek"${rpPetAttrs(s)}><span class="rp-pv">${petFace(petS.skin, false, false, s.mood)}</span></button></div>` +
      `<p class="rp-say" hidden></p>`;
  }
  const rpNow = s => ({ run, key: s.key, i: run.i, id: s.id, got: s.got, want: s.want, skin: petS.skin, dots: rpDotsKey(s), busy: 0, moodT: 0 });

  // area 2 drawn for the question now (runBarSync): the buttons are changed in place (one may have the focus), the 진행도 moves from what it showed
  function rpSync(bar, q) {
    const t = runNavText(q);
    // on to the next question of the box: 펫쌤 eats the snack there (a reaction like the others: it outlives any drawing in between)
    // (the snack lies there only once the question before was right: 2026-10-11 사용자 — skipped, there is none to eat)
    if (rpv && rpv.run === run && !rpv.busy && rpv.want && run.i === rpv.i + 1 && runBoxAt(run.i).key === rpv.key && !rpStill()) rpReactOn(run.ids[run.i], "eat", RP_EAT_MS, "yum");
    const s = rpState(bar);
    if (!rpReal(bar)) {
      if (rpv && rpv.run === run && rpv.key !== s.key) walkRunHop(s.key, () => {}, () => true); else if (!rpv || rpv.run !== run) rpTocKey = s.key;
      bar.innerHTML = rpPrevHtml(t) + `<div class="rb-mid" id="runMid">${rpHtml(s)}</div>` + rpNextHtml(t); rpv = rpNow(s); return;
    }
    let pb = bar.querySelector('[data-run-btn="prev"]'), nb = bar.querySelector('[data-run-btn="fwd"]'), mid = bar.querySelector("#runMid");
    if (!pb || !nb || !mid) {
      bar.innerHTML = rpPrevHtml(t) + `<div class="rb-mid" id="runMid"></div>` + rpNextHtml(t);
      mid = bar.querySelector("#runMid");
    } else { rpBtn(pb, rpPrevHtml(t)); rpBtn(nb, rpNextHtml(t)); }
    // another 펫쌤 picked in 설정 meanwhile: the new one sits on the dot at once (no popping out of ‹ again)
    if (rpv && rpv.run === run && rpv.skin !== petS.skin && !rpv.busy && mid.querySelector(".rp")) { mid.innerHTML = rpHtml(s); rpv = rpNow(s); return; }
    const was = rpv && rpv.run === run && rpv.skin === petS.skin && mid.querySelector(".rp") ? rpv : null;
    if (was && was.busy) {
      if (was.key === s.key && was.i === run.i && was.got === s.got) return;      // (the same as the box change is going to: let it run)
      rpCut();                                                                      // a press in between: the 진행도 of now at once
      mid.innerHTML = rpHtml(s); rpv = rpNow(s); rpTocKey = s.key; walkSoon(); rpSayArm();
      return;
    }
    if (!was) {                      // the 도전 starts (or a new skin): 펫쌤 pops out of ‹ onto its dot
      rpCut();
      rpTocKey = s.key; walkSoon();
      rpv = rpNow(s);
      rpOut(bar, mid, s, 1);
      return;
    }
    if (was.key !== s.key) { const dir = run.i > was.i ? 1 : -1; rpv = { ...rpNow(s), moodT: was.moodT }; rpBox(bar, mid, s, dir); return; }
    rpSame(mid, was, s);
  }
  // a button of area 2 takes the words, colour and state of html, keeping the element (and its focus)
  function rpBtn(old, html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const nb = tpl.content.firstElementChild;
    if (!nb) return;
    if (old.className !== nb.className) old.className = nb.className;
    ["title", "aria-label"].forEach(k => { if (old.getAttribute(k) !== nb.getAttribute(k)) old.setAttribute(k, nb.getAttribute(k)); });
    old.disabled = nb.disabled;
    if (old.innerHTML !== nb.innerHTML) old.innerHTML = nb.innerHTML;
  }
  // the same box: the dots, the window and 펫쌤's place follow; a new question → it hops there (on to the next one: and eats the snack); the first
  // check of the question → cheers then eyes the next snack (right) / pats (wrong)
  function rpSame(mid, was, s) {
    const rp = mid.querySelector(".rp"), pet = mid.querySelector(".rp-pet"), ol = mid.querySelector(".rp-dots");
    if (!rp || !pet || !ol) { mid.innerHTML = rpHtml(s); rpv = rpNow(s); return; }
    rpVarsSet(mid, s);
    pet.disabled = s.off;
    ["title", "aria-label"].forEach(k => pet.setAttribute(k, s.tip));
    pet.setAttribute("data-peek", `${s.left}/${PEEK_MAX}`);
    const sr = mid.querySelector(".rp-sr");
    if (sr) sr.textContent = rpSr(s);
    const moved = was.i !== run.i, key = rpDotsKey(s);
    if (moved) {
      const left = ol.querySelector(".rp-snack");
      if (left && s.mood !== "eat") rpSnackAway(rp, left);      // a snack not eaten (back, or a jump): it flies off
      ol.innerHTML = rpDots(s);
      rpSayHide();
      rpHop(pet);
      if (s.mood === "eat") {
        // eaten: the snack comes up in front of 펫쌤's mouth and goes in three bites (smaller each time, crumbs flying), then a heart
        pet.querySelectorAll(".rp-bite").forEach(x => x.remove());
        pet.insertAdjacentHTML("beforeend", `<span class="rp-bite" aria-hidden="true"><span class="rp-bite-s">${petSnackSvg(petS.skin, RP_SNACK)}</span>${"<i></i>".repeat(6)}</span>`);
        setTimeout(() => pet.querySelectorAll(".rp-bite").forEach(x => x.remove()), RP_EAT_MS + 100);
      }
      rpSayArm();
    } else if (key !== was.dots) ol.innerHTML = rpDots(s, { fresh: s.want && !was.want });      // right just now: the snack pops up on the next dot
    rpFace(mid, pet, s);
    rpv = { ...rpNow(s), moodT: rpv.moodT };
  }
  // a snack left behind flies up and away, spinning, and is gone (drawn over the 진행도 where it lay)
  function rpSnackAway(rp, el) {
    if (rpStill() || typeof el.animate !== "function") return;
    const a = rp.getBoundingClientRect(), b = el.getBoundingClientRect(), fly = el.cloneNode(true);
    fly.classList.remove("is-new", "is-wish");
    fly.classList.add("is-away");
    fly.style.left = `${(b.left - a.left).toFixed(1)}px`; fly.style.top = `${(b.top - a.top).toFixed(1)}px`;
    rp.appendChild(fly);
    fly.animate([{ transform: "none", opacity: 1 }, { transform: "translate(10px,-22px) rotate(160deg) scale(.9)", opacity: 1, offset: .5 }, { transform: "translate(24px,-40px) rotate(320deg) scale(.4)", opacity: 0 }],
      { duration: 650, easing: "cubic-bezier(.3,.6,.5,1)", fill: "forwards" });
    setTimeout(() => fly.remove(), 700);
  }
  // 펫쌤's face takes the mood of now when it changes, and again for every new check (two wrong picks in a row: it pats twice — 2026-10-11 사용자);
  // a drawing in between does not start it over. A cheer jumps, a pat droops
  let rpFaced = null;            // the reaction (rpReact) the face last started
  function rpFace(mid, pet, s) {
    const f = mid.querySelector(".rp-pv .pv"), fresh = !!s.react && s.react !== rpFaced;
    if (s.react) rpFaced = s.react;
    if (f && (fresh || !f.classList.contains("is-" + s.mood))) {
      rpMood(mid, s.mood);
      if (s.mood === "joy") rpJump(pet); else if (s.mood === "pat") rpDroop(pet);
    }
    if (s.fx) {
      if (fresh && pet.getAttribute("data-fx") === s.fx) { pet.removeAttribute("data-fx"); void pet.getBoundingClientRect(); }      // (the same mark again starts over)
      if (pet.getAttribute("data-fx") !== s.fx) pet.setAttribute("data-fx", s.fx);
    } else pet.removeAttribute("data-fx");
  }
  // a reaction for a while (then area 2 is drawn again: back to want / think)
  function rpReactOn(id, mood, ms, fx) {
    const me = rpReact = { id, mood, fx, until: Date.now() + ms };
    setTimeout(() => { if (rpReact !== me) return; rpReact = null; if (run && !run.done && run.kind !== "one") runBarSync(); }, ms + 20);
  }
  // a check in the 도전창 (check / essayGrade, 30-actions.js; every check, not only the first): 펫쌤 on the 진행도 cheers or pats, before the card is drawn
  function rpHit(id, ok) {
    if (!run || run.kind === "one" || run.done) return;
    rpReactOn(id, ok ? "joy" : "pat", ok ? 1500 : 1700, ok ? "joy" : "pat");
  }
  function rpJump(pet) {
    const pv = pet.querySelector(".rp-pv");
    if (!pv || rpStill() || typeof pv.animate !== "function") return;
    pv.animate([{ transform: "none" }, { transform: "translateY(2px) scale(1.12,.86)", offset: .12 }, { transform: "translateY(-17px) scale(.94,1.08)", offset: .34 },
      { transform: "translateY(1px) scale(1.08,.9)", offset: .52 }, { transform: "translateY(-10px)", offset: .7 }, { transform: "none" }], { duration: 950, easing: "ease-out" });
  }
  function rpDroop(pet) {
    const pv = pet.querySelector(".rp-pv");
    if (!pv || rpStill() || typeof pv.animate !== "function") return;
    pv.animate([{ transform: "none" }, { transform: "translateY(4px) rotate(-7deg) scale(1.03,.95)", offset: .3 }, { transform: "translateY(3px) rotate(5deg)", offset: .65 }, { transform: "none" }],
      { duration: 1100, easing: "ease-in-out" });
  }
  function rpVarsSet(mid, s) {
    const rp = mid.querySelector(".rp");
    if (!rp) return;
    [["--m", s.m], ["--a", s.a], ["--e", s.e], ["--k", s.k]].forEach(([k, v]) => rp.style.setProperty(k, String(v)));
    if (s.st) rp.style.setProperty("--st", s.st.toFixed(2) + "px");
    const l = mid.querySelector(".rp-more.is-l"), r = mid.querySelector(".rp-more.is-r");
    if (l) l.hidden = !(s.a > 0);
    if (r) r.hidden = !(s.a + s.m < s.n);
  }
  // 펫쌤's mood on the 진행도 (think · joy · pat · want · eat)
  function rpMood(mid, m) {
    const f = mid.querySelector(".rp-pv .pv");
    if (!f) return;
    ["think", "joy", "pat", "want", "eat"].forEach(x => f.classList.remove("is-" + x));
    void f.getBoundingClientRect();            // (the same mood again starts over)
    f.classList.add("is-" + m);
  }
  // a hop on the way to another dot (the button slides there by itself: CSS)
  function rpHop(pet) {
    const pv = pet.querySelector(".rp-pv");
    if (!pv || rpStill() || typeof pv.animate !== "function") return;
    pv.animate([{ transform: "none" }, { transform: "translateY(-13px)", offset: .45 }, { transform: "none" }], { duration: 460, easing: "ease-out" });
  }
  // from el's centre to that of to (px)
  function rpTo(el, to) {
    const a = el.getBoundingClientRect(), b = to ? to.getBoundingClientRect() : a;
    return { x: b.left + b.width / 2 - (a.left + a.width / 2), y: b.top + b.height / 2 - (a.top + a.height / 2) };
  }
  // the box is done (dir 1) or I went back over it (-1): into the button and gone, the 목차's 펫쌤 moves on (or the next box's name slides by),
  // then out of the other button onto the first dot of the box now (the last one, going back)
  function rpBox(bar, mid, s, dir) {
    const tok = ++rpTok;
    rpv.busy = tok;
    rpSayHide();
    const alive = () => tok === rpTok;
    if (rpStill()) { mid.innerHTML = rpHtml(s); rpv.busy = 0; rpTocKey = s.key; walkSoon(); rpSayArm(); return; }
    rpHold(true);                              // the new box's question shows only when 펫쌤 is on its first dot
    const pv = mid.querySelector(".rp-pv"), clip = mid.querySelector(".rp-clip");
    const door = bar.querySelector(dir > 0 ? '[data-run-btn="fwd"]' : '[data-run-btn="prev"]');
    if (pv && pv.animate) {
      const d = rpTo(pv, door);
      pv.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-14px)", opacity: 1, offset: .3 }, { transform: `translate(${d.x}px,${d.y}px) scale(.2)`, opacity: 0 }],
        { duration: 520, easing: "cubic-bezier(.5,0,.75,.4)", fill: "forwards" });
    }
    if (clip && clip.animate) clip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: "forwards" });
    rpFloorGo(mid, false);                     // (its floor, left behind as it leaps off, sinks away)
    setTimeout(() => {
      if (!alive()) return;
      rpGulp(door);
      const now = rpState(bar);
      mid.innerHTML = rpHtml(now, true);      // the next box, its 펫쌤 and dots not out yet
      // the 목차's 펫쌤 hops to the next box's row and, at the same time, that box's name slides by between ‹ and › (both: a wide screen too —
      // 2026-10-11 사용자, the name had gone once the 목차's 펫쌤 could hop); 펫쌤 comes out when both are done
      let wait = 2;
      const then = () => { if (--wait === 0 && alive()) rpOut(bar, mid, rpState(bar), dir, alive); };
      if (!walkRunHop(now.key, then, alive)) then();
      rpName(mid, now, then);
    }, 530);
  }
  // a button swallowing 펫쌤 or letting it out: a little bump
  function rpGulp(b) {
    if (b && b.animate && !rpStill()) b.animate([{ transform: "none" }, { transform: "scale(1.08)", offset: .4 }, { transform: "none" }], { duration: 300, easing: "ease-out" });
  }
  // between two boxes: the next box's name slides by in the 진행도's place (a wide screen and a phone)
  function rpName(mid, s, then) {
    const l = s.leaf;
    if (!l || rpStill()) { then(); return; }
    const sp = document.createElement("span");
    sp.className = "rp-go";
    sp.innerHTML = `<b>${esc(leafName(l))}</b>`;      // (the name moves inside the 진행도's place: it never runs over ‹ ›)
    mid.appendChild(sp);
    const nm = sp.firstChild;
    // (long enough to read: about 2 s standing still — it was gone too soon, 2026-10-11 사용자)
    if (nm.animate) nm.animate([{ opacity: 0, transform: "translateX(40px)" }, { opacity: 1, transform: "none", offset: .14 }, { opacity: 1, transform: "none", offset: .86 }, { opacity: 0, transform: "translateX(-40px)" }],
      { duration: 2800, easing: "ease-in-out", fill: "forwards" });
    setTimeout(then, 2750);
  }
  // 펫쌤 pops out of a button onto its dot (dir 1: out of ‹, dir -1: out of ›), and the dots come up one after another
  function rpOut(bar, mid, s, dir, alive) {
    mid.innerHTML = rpHtml(s);
    rpv = { ...rpNow(s), moodT: rpv ? rpv.moodT : 0 };
    rpTocKey = s.key; walkSoon();
    const pv = mid.querySelector(".rp-pv"), door = bar.querySelector(dir > 0 ? '[data-run-btn="prev"]' : '[data-run-btn="fwd"]');
    if (!rpStill() && pv && pv.animate) {
      const d = rpTo(pv, door);
      rpGulp(door);
      pv.animate([{ transform: `translate(${d.x}px,${d.y}px) scale(.2)`, opacity: 0 }, { transform: "translateY(-16px) scale(1.06)", opacity: 1, offset: .62 }, { transform: "none", opacity: 1 }],
        { duration: 600, easing: "cubic-bezier(.3,.7,.4,1)" });
      rpFloorGo(mid, true);
      mid.querySelectorAll(".rp-dot").forEach((li, j) => li.animate([{ opacity: 0, transform: "scale(.2)" }, { opacity: 1, transform: "none" }],
        { duration: 260, delay: 260 + j * 45, easing: "ease-out", fill: "backwards" }));
    }
    rpMood(mid, s.mood);
    rpSayArm();
    if (alive) setTimeout(() => { if (alive()) rpHold(false); }, rpStill() ? 0 : 560);
  }
  // 펫쌤's floor (49-floor.js) in a box change: as 펫쌤 leaps off into the button it flattens and fades where it lay (in: false); out on the
  // first dot, it spreads under 펫쌤 just before it lands (in: true). The <svg> inside moves, the .rp-floor keeps its place on the dot (CSS transform)
  function rpFloorGo(mid, on) {
    const f = mid.querySelector(".rp-floor svg");
    if (!f || rpStill() || typeof f.animate !== "function") return;
    const flat = { opacity: 0, transform: "scale(.25,.5)" }, full = { opacity: 1, transform: "none" };
    if (on) f.animate([flat, { opacity: 1, transform: "scale(1.08,1)", offset: .7 }, full], { duration: 300, delay: 280, easing: "ease-out", fill: "backwards" });
    else f.animate([full, flat], { duration: 360, delay: 120, easing: "ease-in", fill: "forwards" });
  }
  // a box change going on: the question card keeps its place but does not show, and nothing on it can be pressed or typed into (#main inert);
  // let go, it comes up and its first choice takes the focus
  function rpHold(on) {
    const m = $("main");
    if (!m || !m.classList || typeof m.classList.contains !== "function") return;
    const was = m.classList.contains("run-hold");
    if (on === was) return;
    m.classList.toggle("run-hold", on);
    if (on) { m.setAttribute("inert", ""); return; }
    m.removeAttribute("inert");
    const card = m.querySelector(".run-q");
    if (card && card.animate && !rpStill()) card.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 280, easing: "ease-out" });
    const f = m.querySelector(".q input:not([disabled]), .q textarea:not([disabled])");
    if (f && f.focus) f.focus({ preventScroll: true });
  }
  // a box change cut short: what it was doing stops
  function rpCut() {
    rpTok++;
    const bar = $("runBar");
    if (rpv) { clearTimeout(rpv.moodT); rpv.busy = 0; }
    if (bar.getAnimations) bar.getAnimations({ subtree: true }).forEach(a => a.cancel());
    rpHold(false);
  }
  // the 도전 ended (the result screen, 나가기): nothing is left going, the 목차's 펫쌤 goes back to the box I look at
  function rpStop() {
    if (!rpv && !rpTocKey) return;
    rpSayHide();
    rpTok++;
    if (rpv) clearTimeout(rpv.moodT);
    rpv = null; rpTocKey = ""; rpReact = null;
    rpHold(false);
  }

  /* ---- thinking long: 펫쌤 says it can help, now and then (a grey bubble beside it) ---- */
  function rpSayHide() {
    clearTimeout(rpSayT); clearTimeout(rpSayH);
    const bar = $("runBar"), p = bar && bar.querySelector ? bar.querySelector(".rp-say") : null;
    if (p) { p.classList.remove("is-on"); p.hidden = true; }
    rpAside(false);
  }
  // a narrow 진행도 (a phone): while it speaks, 펫쌤 steps to its left end and the dots fade, so the bubble has room beside it
  function rpAside(on, dx) {
    const bar = $("runBar"), pet = bar && bar.querySelector ? bar.querySelector(".rp-pet") : null, clip = pet && bar.querySelector(".rp-clip");
    if (!pet) return;
    // (its floor goes along: shifted by as much as 펫쌤 is)
    const fl = bar.querySelector(".rp-floor");
    if (fl) { if (on) fl.style.setProperty("--ax", (dx - new DOMMatrixReadOnly(getComputedStyle(pet).transform).m41).toFixed(1) + "px"); else fl.style.removeProperty("--ax"); }
    pet.style.transform = on ? `translateX(${dx.toFixed(1)}px)` : "";
    if (clip) clip.style.opacity = on ? ".2" : "";
  }
  function rpSayArm(ms) {
    clearTimeout(rpSayT);
    if (!rpv || typeof window.requestAnimationFrame !== "function") return;
    rpSayT = setTimeout(rpSayShow, ms || RP_SAY_FIRST);
  }
  function rpSayShow() {
    if (!rpv || !run || run.done || run.kind === "one") return;
    const id = run.ids[run.i];
    if (id !== rpv.id || id in run.got || isChecked(id)) return;              // answered: it has nothing to say
    const bar = $("runBar"), mid = $("runMid"), pet = bar.querySelector(".rp-pet"), p = bar.querySelector(".rp-say");
    if (rpv.busy || !pet || !p || !mid || pet.disabled || document.hidden || peekOn()) { rpSayArm(RP_SAY_EVERY); return; }
    const pool = RP_SAY.filter(t => t !== rpSayLast);
    p.textContent = rpSayLast = pool[Math.floor(Math.random() * pool.length)];
    // beside 펫쌤, on the side with more room (its tail points at it)
    const m = mid.getBoundingClientRect(), r = pet.getBoundingClientRect();
    let right = m.right - r.right >= r.left - m.left, room = right ? m.right - r.right - 8 : r.left - m.left - 8, at = r;
    if (room < 104) {             // too little room on either side: 펫쌤 steps to the left end
      const now = new DOMMatrixReadOnly(getComputedStyle(pet).transform), dx = now.m41 + (m.left - r.left);
      rpAside(true, dx);
      at = { left: m.left, right: m.left + r.width };
      right = true; room = m.right - at.right - 8;
    }
    p.classList.toggle("is-l", !right);
    p.style.left = right ? `${Math.round(at.right - m.left + 4)}px` : "auto";
    p.style.right = right ? "auto" : `${Math.round(m.right - at.left + 4)}px`;
    p.style.maxWidth = `${Math.round(room)}px`;
    p.hidden = false;
    requestAnimationFrame(() => p.classList.add("is-on"));
    rpSayH = setTimeout(() => {
      p.classList.remove("is-on");
      rpAside(false);
      setTimeout(() => { if (!p.classList.contains("is-on")) p.hidden = true; }, 260);
      rpSayArm(RP_SAY_EVERY);
    }, RP_SAY_MS);
  }
  // area 2 got wider or narrower — the screen, or the bar between 2·5 and 3·6 (#colBar) dragged in the 도전창 (2026-10-11 사용자): the dots spread
  // over the room there is now, as many as fit
  let rpRoomW = 0;
  const rpRefit = () => { if (rpv && !rpv.busy && run && !run.done) runBarSync(); };
  if (typeof window.addEventListener === "function") window.addEventListener("resize", rpRefit);
  if (typeof ResizeObserver === "function") new ResizeObserver(es => {
    const w = Math.round(es[0].contentRect.width);
    if (w && w !== rpRoomW) { rpRoomW = w; rpRefit(); }
  }).observe($("runBar"));
