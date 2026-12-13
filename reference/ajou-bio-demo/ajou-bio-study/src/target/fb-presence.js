  /* ---------------- 같이 공부 중: who has the site open right now (Firebase site, signed-in people only) ---------------- */
  // Each signed-in person keeps presence/<uid> = {name, photo, where, pg, bx, at, …} fresh while the page is in front: every minute, and
  // soon after moving to another page or question. Anyone whose last beat is under 2.5 minutes old shows top right.
  // Nothing here is a record: closing the page takes the entry away, and a page left in the background fades out.
  // (Everyone signed in is listed: there is no hiding from the list.)
  const BEAT_MS = 60000, FRESH_MS = 150000, SOON_MS = 12000, AGAIN_MS = 10 * 60000;
  let peers = [];                 // everyone's last beat, as the store has it: {id, name, photo, where, at, …}
  let peersUnsub = null, tickTimer = 0, togTimer = 0, toastTimer = 0, lastBeat = 0, lastWhere = "", lastSig = "", firstPeers = true;
  const seenAt = {};              // when each person was last seen here, so coming back from another tab isn't announced again
  const startedQ = {};            // each friend's question last seen, so a 도전 just started can be told (area 1)
  let togAsk = "";                // 같이 풀기 pressed on another subject's page: whose 도전 to join once this page has the list (#tog=<uid>)

  function whereNow() {
    const lab = s => (!s ? "" : s.kind === "unit" ? `${chById[s.ch].no}장 · ${leafFull(s.leaf)}` : s.kind === "sec" ? `${s.sec.code} ${s.sec.name}` : s.kind === "subj" ? `${pageSubjName()} 전체` : `${chById[s.ch].no}장 전체`);
    if (run) {
      if (run.done) return "도전 결과 보는 중";
      const s = run.scope && scopeOf(run.scope);
      return `${s ? lab(s) + " " : "문제집 "}도전 중 · ${Math.min(run.i + 1, run.ids.length)}/${run.ids.length}`;
    }
    return `${lab(curScope())} 보는 중`;
  }
  // pg = "<subject id>:<목차 row key>": which subject (the "생명과학 공부 중" line) and which row 같이 보기 opens
  function pgNow() {
    const s = run ? (run.scope && scopeOf(run.scope)) : curScope();
    return (PAGE.id + ":" + (s ? s.key : "")).slice(0, 80);
  }
  // A new place goes out at most every 12 seconds (a quick 도전 doesn't write on every question); otherwise once a minute.
  // 같이 풀기 state goes out at once, and also from a page in the background (the others are waiting on it).
  function beat(force) {
    if (!fbApi || !fbUser || mode !== "db") return;
    if (document.hidden && !togGroup()) return;
    const bx = boxInView(), where = whereNow() + "\n" + pgNow() + "\n" + bx, now = Date.now(), tg = togMine(), sig = JSON.stringify(tg);
    if (!force && sig === lastSig && (where === lastWhere ? now - lastBeat < BEAT_MS - 3000 : now - lastBeat < SOON_MS)) return;
    lastBeat = now;
    lastWhere = where;
    lastSig = sig;
    fbApi.presence.set(fbUser.uid, { name: fbUser.name.slice(0, 80), photo: /^https:\/\//.test(fbUser.photo) ? fbUser.photo.slice(0, 600) : "", where: whereNow().slice(0, 120), pg: pgNow(), bx, ...tg })
      .catch(() => { lastBeat = 0; lastSig = ""; });      // the next tick tries again
  }
  function startPresence() {
    if (peersUnsub || !fbApi || !fbUser) return;
    peersUnsub = fbApi.presence.watch(list => {
      peers = list; announce(); renderWho(); togStep();
      if (togAsk && online().some(p => p.id === togAsk)) { const h = togAsk; togAsk = ""; togJoin(h); }
    }, () => { peers = []; renderWho(); togStep(); });
    beat(true);
    tickTimer = setInterval(() => { beat(false); renderWho(); }, 5000);
    togTimer = setInterval(() => { beat(false); togStep(); }, 700);      // 같이 풀기: picks go out and the card follows within a moment
    renderWho();
  }
  async function stopPresence() {
    if (peersUnsub) { try { peersUnsub(); } catch (e) { /* already closed */ } peersUnsub = null; }
    togWith = ""; togSolo = false;
    clearInterval(tickTimer); clearInterval(togTimer);
    if (fbApi && fbUser) await Promise.race([fbApi.presence.clear(fbUser.uid), sleep(1500)]);
    peers = [];
    renderWho(); togStep();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && peersUnsub) { beat(true); renderWho(); } });
  window.addEventListener("pagehide", () => { if (peersUnsub && fbApi && fbUser) fbApi.presence.clear(fbUser.uid); });

  // Me first (my own entry may not be written yet), then whoever moved most recently.
  function online() {
    const now = Date.now();
    const list = peers.filter(p => p.at && now - p.at < FRESH_MS && p.id !== fbUser.uid).sort((a, b) => b.at - a.at);
    list.unshift({ id: fbUser.uid, name: fbUser.name, photo: /^https:\/\//.test(fbUser.photo) ? fbUser.photo : "", where: whereNow(), pg: pgNow(), bx: boxInView(), at: now, ...togMine() });
    return list;
  }

  /* ---------------- 같이 풀기: one 도전, run together ---------------- */
  // The one followed is the host. Everyone who joins runs the host's own 도전 (the same questions, in the same order) and is moved along
  // with it: the same question, the break between boxes, and the result screen at the end, where each sees their own result.
  // On a question, nobody's pick is graded until everyone on it has picked in that round (or the round's time is up: 30 seconds for
  // options, 60 for 단답·서술형; who hasn't picked by then has passed). Then each page grades its own. Nobody right: everyone picks again
  // among the options left (everyone's wrong picks are out; a 단답 is typed again). Someone right (or nobody picked at all): the host's
  // page moves on a few seconds later. A 서술형: each writes an answer and sends it; once all are in, everyone's answer and the book's
  // answer show, and 10 seconds later the host moves on. The host leaving (나가기 or 그만하기) hands the 도전 to whoever joined first.
  //
  // My presence entry carries it: q = "<subject>:<id>" of the question on screen; pick = my choice not yet graded (an option's number,
  // "s" = a 단답 sent); tried = this question's rounds so far (an option's number, "s", "e" = a 서술형 sent, "-" = passed); res = my last
  // grade (ok/no); ans = my 서술형 answer once sent; with = the host I follow ("end": a host who left); since = when I joined;
  // ids, ri, rs = my 도전 (its questions, where I am, "q" / "done"), which those following me copy.
  // (2026-10-11 사용자, H3) also: skin = my 펫쌤 (the others draw my 이모티콘 with it); emo, emoAt = the 이모티콘 I pressed last and when (my clock: the others
  // only look for a new emoAt); inv, invAt = whom I asked to 같이 풀기 (초대, for a minute) and when; got = my 도전's first grades, one letter a question
  // in the order of ids (o right, x wrong, - none: skipped, or before I joined), for the result screen's table.
  const TOG_SECS = q => (q.essay || q.short ? 60 : 30), TOG_GRACE = 5000;
  let togEsWas = "", togWasIn = false, togWith = "", togSolo = false, togSince = 0, togCopied = false, togNextQ = "", togLast = "";
  const togTried = {}, togRes = {}, togSent = {}, togAns = {}, togRoundAt = {};
  const EMOS = { thumbs: "따봉", smirk: "얄밉게 비웃기", cry: "귀엽게 울기", pout: "새침하게 화내기" };
  const EMO_GAP = 1000, EMO_SHOW = 1800, INV_MS = 60000, INV_COOL = 30000, INV_TOAST = 15000;
  let emoNow = { emo: "", at: 0 }, invWho = "", invAt = 0;
  const emoSeen = {}, invSeen = {}, invCool = {}, emoLog = [];
  // those who ran this 도전 with me (the result screen's table keeps them when they have gone): key = the 도전's questions
  const togMates = { key: "", list: {} };
  const gotOf = r => (r ? r.ids.map(id => (r.got[id] === "right" ? "o" : r.got[id] === "wrong" || r.got[id] === "fixed" ? "x" : r.got[id] === "unsure" ? "u" : "-")).join("").slice(0, 2000) : "");
  // the question of the 도전 on screen; coming to a question (again) clears my rounds on it, so a question met a second time starts over
  function togCur() {
    const id = run && !run.done ? run.ids[run.i] : "";
    if (id !== togLast) {
      if (id) { delete togTried[id]; delete togRes[id]; delete togSent[id]; delete togAns[id]; Object.keys(togRoundAt).forEach(k => { if (k.startsWith(id + ":")) delete togRoundAt[k]; }); }
      togLast = id; togNextQ = "";
    }
    return id;
  }
  function togMine() {
    const id = togCur(), q = id && byId[id];
    const runPart = run ? { ids: run.ids.join(",").slice(0, 6000), ri: run.i, rs: run.done ? "done" : "q" } : { ids: "", ri: 0, rs: "" };
    const invOn = !!invWho && Date.now() - invAt < INV_MS;
    const social = { skin: String(petS.skin || "").slice(0, 12), emo: emoNow.emo, emoAt: emoNow.at, inv: invOn ? invWho : "", invAt: invOn ? invAt : 0, got: run && run.kind !== "one" ? gotOf(run) : "" };
    // with: the host I follow; "end" when I'm no 같이 풀기 host any more (나가기, or no 도전 on screen); between boxes it stays on
    const base = { with: togWith || (togSolo || !run ? "end" : ""), since: togWith ? togSince : 0, ...runPart, ...social };
    if (!q) return { q: "", pick: "", tried: "", res: "", ans: "", ...base };
    const pick = q.essay ? "" : q.short ? (togSent[id] ? "s" : "") : draft[id] !== undefined && canPick(id) ? String(draft[id]) : "";
    return { q: PAGE.id + ":" + id, pick, tried: (togTried[id] || []).join("").slice(0, 10), res: togRes[id] || "", ans: (togAns[id] || "").slice(0, 300), ...base };
  }
  const hostOf = p => (p.with && p.with !== "end" ? p.with : p.id);
  const togQid = s => { const i = (s || "").indexOf(":"); return i > 0 && s.slice(0, i) === PAGE.id && byId[s.slice(i + 1)] ? s.slice(i + 1) : ""; };
  // the group I'm in: its host and everyone on the host's question (me as I am right now); null when I'm in none
  function togGroup() {
    if (!fbUser || !peersUnsub) return null;
    const list = online(), me = list[0];
    const host = togWith ? list.find(p => p.id === togWith) : !togSolo && list.some(p => p.with === fbUser.uid) ? me : null;
    if (!host) return null;
    const qid = togQid(host.q);
    const members = qid ? list.filter(p => (p.id === host.id || p.with === host.id) && p.q === host.q) : [];
    return { host, qid, members, hostMe: host.id === fbUser.uid };
  }
  // A round's clock runs on each page from when that page saw the round begin.
  function togClock(id, k) {
    const key = id + ":" + k;
    if (!togRoundAt[key]) togRoundAt[key] = Date.now();
    return togRoundAt[key] + TOG_SECS(byId[id]) * 1000;
  }
  // Rounds: done = the rounds everyone has finished (one who is still on a round well after its time counts as having passed it);
  // win = who was right; over = no more rounds.
  function togRounds(g) {
    const q = byId[g.qid];
    let done = Math.min(...g.members.map(p => p.tried.length));
    const late = Date.now() > togClock(g.qid, done) + TOG_GRACE;
    const tr = p => (late && p.tried.length === done && !p.pick && p.id !== fbUser.uid ? p.tried + "-" : p.tried);
    done = Math.min(...g.members.map(p => tr(p).length));
    const okAt = p => (q.short ? tr(p).length <= done && p.res === "ok" : Array.from(tr(p).slice(0, done)).some(c => +c === q.a));
    const win = done > 0 && !q.essay ? g.members.filter(okAt) : [];
    const allPass = done > 0 && g.members.every(p => tr(p)[done - 1] === "-");
    return { done, win, ok: win.length > 0, allPass, over: win.length > 0 || allPass || (q.essay && done > 0), even: g.members.every(p => tr(p).length === done), tr, late };
  }
  // everyone but me has picked in my round (or passed it)
  const togAllIn = (g, r, mine) => g.members.every(p => p.id === fbUser.uid || r.tr(p).length > mine || (r.tr(p).length === mine && p.pick));
  // check() asks first (30-actions.js): in a group, a pick waits until everyone on the question has picked in this round.
  function togHold(id) {
    const g = togGroup();
    if (!g || g.qid !== id || togCur() !== id || g.members.length < 2) return false;
    const q = byId[id];
    if (q.essay) return false;
    const r = togRounds(g);
    if (r.over) return true;                                 // the answer is out: the host moves on
    if (q.short) togSent[id] = true;                         // 단답: pressing 확인 is the pick
    if (!togAllIn(g, r, (togTried[id] || []).length)) { beat(true); togDraw(true); return true; }
    (togTried[id] = togTried[id] || []).push(q.short ? "s" : String(draft[id]));
    togRes[id] = (q.short ? shortJudge(q, draft[id]).ok : draft[id] === q.a) ? "ok" : "no";
    delete togSent[id];
    setTimeout(() => beat(true), 0);
    return false;
  }
  // those following the host copy its 도전: the same questions, and wherever it is (a question, the break between boxes, the result)
  function togCopy(h) {
    const ids = (h.ids || "").split(",").filter(id => byId[id]);
    if (!ids.length || !h.rs) return;
    const same = run && run.ids.length === ids.length && run.ids.every((x, i) => x === ids[i]);
    if (!same) {
      if (h.rs === "done") return;
      startRun(ids, { kind: "all", from: "unit", scope: byId[ids[Math.min(h.ri, ids.length - 1)]].u, i: h.ri });
      togCopied = true;
      if (h.rs === "q") return;
    }
    togCopied = true;
    const ri = Math.min(Math.max(h.ri | 0, 0), run.ids.length - 1);
    if (h.rs === "q" && (run.done || run.i !== ri)) { leaveRunQuestion(); run.done = false; run.i = ri; enterRunQuestion(); renderAll(); toMainTop(); }
    else if (h.rs === "done" && !run.done) { leaveRunQuestion(); run.done = true; closePeek(); renderAll(); toMainTop(); }
  }
  // runGo (40-challenge.js) asks: the host moves the 도전; those following can't step through it themselves (그만하기 still works)
  const togLocked = () => !!togWith && !!togGroup();
  function togStep() {
    if (togWith) {
      const list = fbUser ? online() : [], h = list.find(p => p.id === togWith);
      if (togCopied && !run) { togWith = ""; togCopied = false; toast("같이 풀기에서 나왔어요", 3000); }      // 그만하기
      else if (!h || h.with === "end") {
        // the host left: whoever joined it first (me, maybe) takes the 도전 on
        const next = list.filter(p => p.with === togWith).sort((a, b) => (a.since || 0) - (b.since || 0) || (a.id < b.id ? -1 : 1))[0];
        if (!next) { togWith = ""; togCopied = false; toast("같이 풀기가 끝났어요"); }
        else if (next.id === fbUser.uid) { togWith = ""; togSolo = false; togCopied = false; toast("호스트가 나가서 이제 내가 호스트예요", 5000); }
        else { togWith = next.id; toast(`호스트가 나가서 이제 <b>${esc(next.name || "친구")}</b> 님이 호스트예요`, 5000); }
      }
    }
    if (togSolo && !online().some(p => p.with === fbUser.uid)) togSolo = false;
    const g = togGroup();
    if (g && !g.hostMe) togCopy(g.host);
    if (g && g.qid && togCur() === g.qid && g.members.length > 1) {
      const id = g.qid, q = byId[id], r = togRounds(g), mine = (togTried[id] || []).length;
      // everyone's wrong picks are out for me too
      if (r.done > 0 && !q.essay && !q.short && isChecked(id)) {
        const out = ruledOut[id] = ruledOut[id] || {};
        let more = false;
        g.members.forEach(p => Array.from(r.tr(p).slice(0, r.done)).forEach(c => { if (c !== "-" && +c !== q.a && !out[c]) { out[c] = true; more = true; } }));
        if (more) { if (draft[id] !== undefined && out[draft[id]]) delete draft[id]; refresh(id); }
      }
      if (!r.over) {
        const has = q.essay ? !!togTried[id] : q.short ? togSent[id] : draft[id] !== undefined && canPick(id);
        // time is up and I haven't picked: I pass this round (a 서술형 sends what is written)
        if (!has && mine === r.done && Date.now() > togClock(id, r.done)) {
          if (q.essay) togSendEssay(id, true);
          else { (togTried[id] = togTried[id] || []).push("-"); togRes[id] = ""; delete togSent[id]; beat(true); }
        }
        // my pick waits: grade it once everyone has picked (check asks togHold again, which counts it)
        else if (has && !q.essay && togAllIn(g, r, mine)) check(id);
      }
      // a 서술형 once everyone's answer is in: the one I sent goes to the AI to be graded, on every page (33-essay.js)
      if (q.essay && r.over && !esShown[id] && esFresh(q)) essayShow(id, togAns[id]);
      // the host moves on a moment after the answer is out (10 seconds for a 서술형, to read the answers)
      if (g.hostMe && r.over && r.even && togNextQ !== id) {
        togNextQ = id;
        setTimeout(() => { if (togCur() === id) { delete draft[id]; runGo(1, true); } }, q.essay ? 10000 : 4000);
      }
    }
    togDraw(false, g);
    // a 서술형's own answer box follows the group (제출 · waiting for the others · graded alone): drawn again when that changes
    const cq = togCur(), eh = cq && isEssayId(cq) ? cq + ":" + togEsHeld(cq) : "";
    if (eh !== togEsWas) { togEsWas = eh; if (cq && run) refresh(cq); }
    togMatesKeep(g);
    socialCheck();
    coopSync(g);
    if (!!g !== togWasIn) { togWasIn = !!g; renderWho(); }       // 나가기 shows beside the 3영역 button
  }
  // the host my group runs on (me when I'm the host or alone)
  const myHost = () => togWith || fbUser.uid;
  // someone in my 같이 풀기: following my host, or the host itself
  const togMate = p => !!fbUser && p.id !== fbUser.uid && !!run && (p.id === togWith || (hostOf(p) === myHost() && (!!togWith || p.with === fbUser.uid)));
  // who ran this 도전 with me: kept by the 도전's questions, so the result screen still has those who went away
  function togMatesKeep(g) {
    if (!run || run.kind === "one" || !fbUser || !peersUnsub) return;
    const key = run.ids.join(",").slice(0, 6000);
    if (togMates.key !== key) { togMates.key = key; togMates.list = {}; }
    if (!g && !run.done) return;
    online().forEach(p => {
      if (!togMate(p) || p.ids !== key) return;
      const old = togMates.list[p.id];
      togMates.list[p.id] = { id: p.id, name: p.name || "", photo: p.photo || "", got: String(p.got || ""), skin: p.skin || "", since: p.id === myHost() ? 0 : p.since || (old && old.since) || Date.now() };
    });
  }
  // this 도전 was run with others: the result screen has their answers
  const coopOn = () => !!run && run.kind !== "one" && togMates.key === run.ids.join(",").slice(0, 6000) && Object.keys(togMates.list).length > 0;
  // the columns of the result table: the others in the order they came (the host first) — not mine: my answers are the rims of the
  // numbers in area 5 (2026-10-12 사용자)
  function coopCols() {
    return Object.values(togMates.list).filter(c => !fbUser || c.id !== fbUser.uid).sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
  }
  /* A new 이모티콘 from someone in my 같이 풀기 shows at their face; an 초대 to me is a notice with 수락. Each is told once (emoAt / invAt, the
     sender's own numbers); what someone already had when I first saw them is not told. */
  function socialCheck() {
    if (!fbUser || !peersUnsub) return;
    online().forEach(p => {
      if (p.id === fbUser.uid) return;
      const ea = +p.emoAt || 0;
      if (!(p.id in emoSeen)) emoSeen[p.id] = ea;
      else if (emoSeen[p.id] !== ea) { emoSeen[p.id] = ea; if (EMOS[p.emo] && togMate(p)) emoShow(p.id, p.emo, p.skin); }
      const ia = +p.invAt || 0;
      if (p.inv === fbUser.uid && ia && invSeen[p.id] !== ia) {
        invSeen[p.id] = ia;
        if (togMate(p) || !doingOf(p)) return;
        const host = hostOf(p), { sid } = pgOf(p), page = sid && sid !== PAGE.id ? subjPageOf(sid) : null;
        const ok = sid && sid !== PAGE.id ? (page ? `<a class="link" href="${esc(page)}#tog=${encodeURIComponent(host)}">수락</a>` : "") : `<button type="button" class="link" data-tog-join="${esc(host)}">수락</button>`;
        toast(`<b>${esc(p.name || "친구")}</b> 님이 같이 풀자고 해요${ok ? " · " + ok : ""}`, INV_TOAST);
      }
    });
  }
  // 초대 (the profile window in the 도전창): the one asked sees it for a minute; the same person again only after a short while
  function togInvite(uid) {
    if (!fbUser || !run || run.done || uid === fbUser.uid || (invCool[uid] || 0) > Date.now()) return;
    const p = online().find(x => x.id === uid);
    if (!p) return;
    invWho = uid; invAt = Date.now(); invCool[uid] = invAt + INV_COOL;
    beat(true);
    toast(`<b>${esc(p.name || "친구")}</b> 님에게 같이 풀자고 했어요`, 3000);
    renderWho();
    setTimeout(renderWho, INV_COOL + 50);
  }
  // 이모티콘: mine goes out at once (one a second at most) and shows at my own face too
  let emoLast = 0;
  function emoSend(emo) {
    if (!EMOS[emo] || !fbUser || !togGroup() || runShowsEnd()) return false;      // (the result screen: none sent, 2026-10-11 사용자)
    const now = Date.now();
    if (now - emoLast < EMO_GAP) return false;
    emoLast = now;
    emoNow = { emo, at: now };
    beat(true);
    emoShow(fbUser.uid, emo, petS.skin);
    return true;
  }
  // big (the 목차 펫쌤's size when it is carried, 1.7 ×) over the face, for a moment, in a layer of its own (the card under it is drawn again often)
  function emoShow(uid, emo, skin) {
    emoLog.push({ uid, emo, skin: skin || "" });
    if (emoLog.length > 40) emoLog.shift();
    if (typeof document.querySelectorAll !== "function" || !document.body || typeof document.createElement !== "function") return;
    const rs = Array.from(document.querySelectorAll(`[data-emo-uid="${uid}"]`)).map(el => el.getBoundingClientRect()).filter(r => r.width > 0);
    const at = rs.find(r => r.bottom > 0 && r.top < window.innerHeight) || rs[0];
    if (!at) return;
    const el = document.createElement("span");
    el.className = "emo-pop";
    el.setAttribute("aria-hidden", "true");
    el.style.left = (at.left + at.width / 2) + "px";
    el.style.top = (at.top + at.height / 2) + "px";
    el.innerHTML = petFace(PET_FACE[skin] ? skin : "cat", false, false, emo);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), EMO_SHOW);
  }
  /* In a 같이 풀기 (the 도전창): area 3 = 메모 | the four 이모티콘 (my 펫쌤's faces) | a small 나가기 | the profile; a phone's row 3 = ← | 메모 · 이모티콘 | →.
     The result screen: area 6 is the table of everyone's answers (a phone: a line under each question). */
  let emoSkin = "";
  function coopSync(g) {
    if (g === undefined) g = togGroup();
    const on = !!g && !!run && run.kind !== "one", w = $("wrap"), box = $("emoBtns");
    if (w && w.classList) w.classList.toggle("is-coop", on);
    if (box) {
      box.hidden = !on;
      if (on && emoSkin !== petS.skin) {
        emoSkin = petS.skin;
        box.innerHTML = Object.keys(EMOS).map(k => `<button type="button" class="tl emo-b" data-emo="${k}" aria-label="${EMOS[k]}" title="${EMOS[k]}">${petFace(petS.skin, false, true, k)}</button>`).join("");
      }
    }
    if (runShowsEnd() && coopOn() && areaWide() && !sideNow()) sideShow("co");
    else if (sideNow() === "co") coopPaint();
  }
  document.addEventListener("click", e => {
    const b = e.target && e.target.closest && e.target.closest("[data-emo]");
    if (b) emoSend(b.dataset.emo);
  });
  // one person's answer to a question: O / X / ? (a 서술형 the AI graded 애매, "u") / -
  const coopMark = c => (c === "o" ? `<i class="co-m co-o" aria-label="맞힘">O</i>` : c === "x" ? `<i class="co-m co-x" aria-label="틀림">X</i>` : c === "u" ? `<i class="co-m co-u" aria-label="애매">▲</i>` : `<i class="co-m co-n" aria-label="답 없음">-</i>`);
  const coopFace = c => face(c, "who-face co-pf").replace("<span ", `<span data-emo-uid="${esc(c.id)}" title="${esc(c.id === (fbUser && fbUser.uid) ? "나" : c.name || "친구")}" `);
  // a phone: under each question of the result list, everyone's answer (me first), 40-challenge.js reRow (an 이모티콘 shows at the first face in sight)
  function coopStrip(id) {
    if (!coopOn()) return "";
    const i = run.ids.indexOf(id);
    return `<div class="re-co">${coopCols().map(c => `<span class="re-co-c">${coopFace(c)}${coopMark(c.got[i])}</span>`).join("")}</div>`;
  }
  // a wide screen: the table in area 6 — the faces on top, then a line for each question, as high and as far down as its row in area 5
  // rows = [{id, top, h}] (px in the list's own scroll)
  function coopTableHtml(rows, height) {
    const cols = coopCols();
    return `<div class="co-head">${cols.map(c => `<span class="co-c">${coopFace(c)}</span>`).join("")}</div>` +
      `<div class="co-body" style="height:${Math.max(0, Math.round(height))}px">${rows.map(r => {
        const i = run.ids.indexOf(r.id);
        return `<div class="co-row" data-co="${esc(r.id)}" style="top:${Math.round(r.top)}px;height:${Math.round(r.h)}px">${cols.map(c => `<span class="co-c">${coopMark(c.got[i])}</span>`).join("")}</div>`;
      }).join("")}</div>`;
  }
  let coObs = null, coObserved = null;
  function coopPaint() {
    const w = $("coWin"), m = $("main");
    if (!w || !coopOn() || typeof m.querySelectorAll !== "function" || typeof w.querySelector !== "function") return;
    w.hidden = false;
    if (!w.querySelector(".co-body")) w.innerHTML = coopTableHtml([], m.scrollHeight);
    w.scrollTop = m.scrollTop;
    const b0 = w.querySelector(".co-body").getBoundingClientRect().top;
    const rows = Array.from(m.querySelectorAll(".re-q[data-re]")).map(li => { const r = li.getBoundingClientRect(); return { id: li.dataset.re, top: r.top - b0, h: r.height }; });
    const html = coopTableHtml(rows, m.scrollHeight);
    if (w.dataset.sig !== html) { w.dataset.sig = html; w.innerHTML = html; }
    w.scrollTop = m.scrollTop;
    // the list changes height (개념에서 보기, pictures and math coming in): the table follows
    const end = m.querySelector(".run-end");
    if (end && end !== coObserved && typeof ResizeObserver === "function") {
      if (coObs) coObs.disconnect();
      coObs = new ResizeObserver(() => { if (sideNow() === "co") coopPaint(); });
      coObs.observe(end);
      coObserved = end;
    }
  }
  // the table scrolls with the list (a wheel over it scrolls the list)
  if (typeof document.addEventListener === "function" && typeof window.requestAnimationFrame === "function") {
    $("main").addEventListener("scroll", () => { if (sideNow() === "co") $("coWin").scrollTop = $("main").scrollTop; }, { passive: true });
    $("coWin").addEventListener("wheel", e => { e.preventDefault(); $("main").scrollTop += e.deltaY; }, { passive: false });
    window.addEventListener("resize", () => { if (sideNow() === "co") coopPaint(); });
  }
  // a person in lines (as the profile window's count) for the count on each option
  const TOG_PERSON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`;
  // A 서술형 in a 같이 풀기 is written in the card's own answer box (33-essay.js esCard); its send button (or ›) is 제출: what is written goes to
  // the others (ans), and once everyone's is in, each page has its own graded by the AI (essayShow). Time up sends what is written.
  // (2026-10-12 사용자 "같이 풀 때 서술형 답 입력이 안 돼": the box of its own was drawn again every second with the clock and lost the caret)
  function togSendEssay(id, timeUp) {
    const txt = String(draft[id] || "").replace(/\s+/g, " ").trim().slice(0, 300);
    togAns[id] = txt;
    (togTried[id] = togTried[id] || []).push(txt || !timeUp ? "e" : "-");
    beat(true);
    refresh(id);
    togDraw(true);
  }
  // essaySend (33-essay.js) asks first: in a group on this question, until everyone's answer is in, sending is 제출 (true: taken here)
  function togEssaySend(id) {
    const g = togGroup();
    if (!g || g.qid !== id || togCur() !== id || g.members.length < 2 || esShown[id]) return false;
    if (togRounds(g).over || togTried[id]) return true;          // (sent already: it waits for the others)
    if (!String(draft[id] || "").trim()) { esFocus(id); return true; }
    togSendEssay(id, false);
    return true;
  }
  // the card's answer box in a group (esCard): "sent" once mine is in and the others' are not yet (it is not changed then), "group" before
  function togEsHeld(id) {
    const g = togGroup();
    if (!g || g.qid !== id || togCur() !== id || g.members.length < 2 || esShown[id]) return "";
    return togTried[id] && !togRounds(g).over ? "sent" : "group";
  }
  // On the card: the faces of who is on the question with me on its top left edge (faded until they have picked in this round; an 이모티콘
  // shows there) and a line on the round with the seconds left at its top right; at the right end of each option, until the
  // answer is out (a wrong round too) a person and how many chose it, never their faces; once it is out, the faces of who chose it — who
  // picks it now and who chose it in a graded round (2026-10-12 사용자). A 서술형 is written in the card's own answer box (togSendEssay); once all are in, everyone's answers under it.
  // The card is drawn again often (refresh), so the marks go back on whenever they are missing or have changed; the clock alone changes
  // only the line's words (nothing else is drawn again for it).
  function togDraw(force, g) {
    if (g === undefined) g = togGroup();
    const id = g && g.qid && togCur() === g.qid && g.members.length > 1 ? g.qid : "";
    const card = id ? $("q-" + id) : null;
    document.querySelectorAll(".tog-mark").forEach(el => { if (!card || !card.contains(el)) el.remove(); });
    if (!card) return;
    const q = byId[id], r = togRounds(g), n = g.members.length;
    const has = p => r.tr(p).length > r.done || !!p.pick;
    const shown = p => (p.pick ? p.pick : r.tr(p).length > r.done ? r.tr(p)[r.done] : r.done > 0 ? r.tr(p)[r.done - 1] : "");
    const picked = g.members.filter(has).length;
    const left = Math.max(0, Math.ceil((togClock(id, r.done) - Date.now()) / 1000));
    const names = r.win.map(p => (p.id === fbUser.uid ? "내가" : `${p.name || "친구"} 님이`));
    const line = q.essay ? (r.over ? "모두의 답과 교재 해답이에요 · 10초 뒤 다음 문제로" : `각자 답을 쓰고 제출해요 ${picked}/${n} · ${left}초`) :
      r.ok ? `${esc(names[0])}${names.length > 1 ? ` 외 ${names.length - 1}명이` : ""} 맞혔어요${g.hostMe ? " · 곧 다음 문제로" : ""}` :
      r.allPass ? "아무도 고르지 않아서 다음 문제로 넘어가요" :
      r.done > 0 ? `아무도 못 맞혔어요 · 다시 골라요 ${picked}/${n} · ${left}초` : `모두 고르면 채점돼요 ${picked}/${n} · ${left}초`;
    const who = togWhoHtml(g, p => !r.over && !has(p));
    const byOpt = q.essay || q.short ? {} : togOptWho(g, r, shown);
    const answers = q.essay && r.over ? g.members.map(p => `<li><b>${esc(p.id === fbUser.uid ? "나" : p.name || "친구")}</b> ${p.ans ? esc(p.ans) : `<i>(답 없음)</i>`}</li>`).join("") : "";
    const sig = who + JSON.stringify(Object.keys(byOpt).map(c => [c, byOpt[c].map(p => p.id)])) + r.over + answers;
    const headEl = card.querySelector(".tog-head");
    if (!force && card.dataset.togSig === sig && headEl) {
      const sm = headEl.querySelector("small");
      if (sm && sm.innerHTML !== line) sm.innerHTML = line;
      return;
    }
    card.dataset.togSig = sig;
    card.querySelectorAll(".tog-mark").forEach(el => el.remove());
    const tools = card.querySelector(".q-head .q-tools") || card.querySelector(".q-head");
    if (tools) tools.insertAdjacentHTML("afterbegin", `<span class="tog-mark tog-head"><small>${line}</small></span>`);
    if (typeof card.insertAdjacentHTML === "function") card.insertAdjacentHTML("afterbegin", who);
    if (q.essay) {
      const at = card.querySelector(".es-box") || card.querySelector(".q-text");
      if (at && answers) at.insertAdjacentHTML("afterend", `<ul class="tog-mark tog-es-list" aria-label="모두의 답">${answers}</ul>`);
      return;
    }
    if (q.short) return;
    card.querySelectorAll(".opts .opt").forEach((o, c) => {
      const list = byOpt[c];
      if (list && list.length) o.insertAdjacentHTML("beforeend", r.over ? togFacesHtml(list) : togCntHtml(list.length));
    });
  }
  // who chose each option: who picks it now, and who chose it in a round already graded (each person once an option)
  function togOptWho(g, r, shown) {
    const by = {};
    g.members.forEach(p => {
      const s = new Set(Array.from(r.tr(p).slice(0, r.done)));
      s.add(shown(p));
      s.forEach(c => { if (c !== "" && c !== "s" && c !== "-" && c !== "e") (by[c] = by[c] || []).push(p); });
    });
    return by;
  }
  const togOptCounts = (g, r, shown) => { const by = togOptWho(g, r, shown), n = {}; Object.keys(by).forEach(c => { n[c] = by[c].length; }); return n; };
  // the answer is out: at the right end of the option, up to three small faces overlapping like a Venn diagram (one on top, two below);
  // with more than three, the third says +N (all the names on hover)
  function togFacesHtml(list) {
    const me = fbUser.uid, pf = p => face(p, "who-face tog-pf").replace("<span ", `<span title="${esc(p.id === me ? "나" : p.name || "친구")}" `);
    const inner = list.length <= 3 ? list.map(pf).join("") : list.slice(0, 2).map(pf).join("") + `<span class="who-face tog-pf tog-more" aria-hidden="true"><i>+${list.length - 2}</i></span>`;
    return `<span class="tog-mark tog-opt tog-n${Math.min(list.length, 3)}" title="${esc(list.map(p => (p.id === me ? "나" : p.name || "친구")).join(", "))}">${inner}</span>`;
  }
  // at the very end of an option: a person and the count (like "players online"); an option nobody chose shows nothing
  const togCntHtml = k => `<span class="tog-mark tog-cnt" title="${k}명이 골랐어요" aria-label="${k}명">${TOG_PERSON}${k}</span>`;
  // the faces on the card's top left edge: me first, then the host, then the others in the order they joined; each half over the one before.
  // data-emo-uid: where that person's 이모티콘 shows
  function togWhoHtml(g, wait) {
    const me = fbUser.uid, rank = p => (p.id === me ? 0 : p.id === g.host.id ? 1 : 2);
    const list = g.members.slice().sort((a, b) => rank(a) - rank(b) || (a.since || 0) - (b.since || 0) || (a.id < b.id ? -1 : 1));
    return `<span class="tog-mark tog-who">${list.map(p => face(p, "who-face bx-pf" + (wait && wait(p) ? " tog-wait" : ""))
      .replace("<span ", `<span data-emo-uid="${esc(p.id)}" title="${esc(p.id === me ? "나" : p.name || "친구")}" `)).join("")}</span>`;
  }
  function togJoin(host) {
    if (!fbUser || host === fbUser.uid) return;
    togWith = host; togSince = Date.now(); togCopied = false; togSolo = false;
    openWho(false);
    beat(true);
    togStep();
  }
  // 나가기 (beside the 3영역 button while in a group): a follower is out; a host hands the 도전 on (those following see "end")
  function togLeave() {
    if (togWith) { togWith = ""; togCopied = false; }
    else togSolo = true;
    toast("같이 풀기에서 나왔어요", 3000);
    beat(true);
    togStep();
  }
  // "○○ 님이 들어왔어요", for friends who weren't here in the last 10 minutes (never for me, never for those already here on load).
  function announce() {
    if (!fbUser) return;
    const now = Date.now();
    const fresh = online().filter(p => p.id !== fbUser.uid);
    const come = firstPeers ? [] : fresh.filter(p => !seenAt[p.id] || now - seenAt[p.id] > AGAIN_MS);
    fresh.forEach(p => { seenAt[p.id] = now; });
    // a friend starting a 도전 of their own on this subject (not one they follow): area 1 says so, with 같이 풀기
    const start = firstPeers ? [] : fresh.filter(p => togQid(p.q) && !startedQ[p.id] && (!p.with || p.with === "end") && togWith !== p.id);
    fresh.forEach(p => { startedQ[p.id] = togQid(p.q) ? p.q : ""; });
    if (start.length ) toast(`<b>${esc(start[0].name || "친구")}</b> 님${start.length > 1 ? ` 외 ${start.length - 1}명이` : "이"} 문제 풀기를 시작했어요 · <button type="button" class="link" data-tog-join="${esc(start[0].id)}">같이 풀기</button>`, 8000);
    firstPeers = false;
    if (come.length ) toast(`<b>${esc(come[0].name || "친구")}</b> 님${come.length > 1 ? ` 외 ${come.length - 1}명이` : "이"} 들어왔어요${come.length === 1 && come[0].where ? ` · ${esc(come[0].where)}` : ""}`);     // (알림·공유 in 설정 can turn it off)
  }
  // Every community notice (a friend came in, started a 도전, asks me to 같이 풀기; 같이 풀기 news) goes through toast() (2026-10-11 사용자):
  // on a wide screen it covers the whole of area 3 (its buttons) for a few seconds, on a phone the whole of row 1; a newer one replaces the older.
  // 같이 풀기 / 수락 in it joins; a press anywhere else on it puts it away (shell.html #whoToast, build.js .who-toast)
  function toast(html, ms) {
    const el = $("whoToast");
    el.innerHTML = `<p>${html}</p>`;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms || 5000);
  }
  function noteHide() { clearTimeout(toastTimer); $("whoToast").hidden = true; }
  $("whoToast").addEventListener("click", e => {
    const t = e.target, j = t && t.closest && t.closest("[data-tog-join]");
    if (j) { noteHide(); togJoin(j.dataset.togJoin); return; }
    if (!(t && t.closest && t.closest("a"))) noteHide();
  });

  function face(p, cls) {
    const initial = esc(Array.from((p.name || "?").trim())[0] || "?");
    const img = p.photo ? `<img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : "";
    return `<span class="${cls}" aria-hidden="true"><i>${initial}</i>${img}</span>`;
  }
  // (v3, 2026-10-11 사용자: a 같이 풀기 is a 도전 like any — area 3's one 나가기 leaves it, app/23-side.js; no button of its own any more)
  function leaveBtn(show) {
    const b = $("togLeave");
    if (b && b.remove) b.remove();
  }
  // Where a person is: pg = "<subject id>:<목차 row key>" (an older page sends none: then only q's subject is known)
  const pgOf = p => { const s = p.pg || p.q || "", i = s.indexOf(":"); return i > 0 ? { sid: s.slice(0, i), key: p.pg ? s.slice(i + 1) : "" } : { sid: "", key: "" }; };
  const doingOf = p => p.rs === "q" || p.rs === "mid";              // on a 도전 (its result screen isn't one any more)
  const subjName = id => ((SUBJECTS.find(s => s.id === id) || {}).name || "");
  // a person's 같이 보기 / 같이 풀기: on this subject's page it acts here; another subject's opens that page (#see= / #tog=, followLink)
  function whoAct(p) {
    if (p.id === fbUser.uid) return "";
    // the 도전창 (2026-10-11 사용자): 초대 for everyone here instead (the result screen: nothing — its 도전 is over)
    if (run && run.kind !== "one") {
      if (run.done) return "";
      if (togMate(p)) return `<button type="button" class="who-tog" disabled>같이 푸는 중</button>`;
      return (invCool[p.id] || 0) > Date.now() ? `<button type="button" class="who-tog" disabled>초대했어요</button>` :
        `<button type="button" class="who-tog" data-tog-inv="${esc(p.id)}">초대</button>`;
    }
    const { sid, key } = pgOf(p), here = sid === PAGE.id, page = sid ? subjPageOf(sid) : null;
    if (doingOf(p)) {
      const host = hostOf(p), with_ = (togWith && togWith === host) || p.with === fbUser.uid;
      if (here) return `<button type="button" class="who-tog" data-tog-join="${esc(host)}"${with_ ? ` disabled title="같이 푸는 중"` : ""}>같이 풀기</button>`;
      return page ? `<a class="who-tog" href="${esc(page)}#tog=${encodeURIComponent(host)}">같이 풀기</a>` : "";
    }
    if (!key) return "";
    if (here) return scopeOf(key) ? `<button type="button" class="who-tog" data-see="${esc(key)}"${p.bx ? ` data-bx="${esc(p.bx)}"` : ""}>같이 보기</button>` : "";
    return page ? `<a class="who-tog" href="${esc(page)}#see=${encodeURIComponent(key)}">같이 보기</a>` : "";
  }
  // Arriving from another subject's page: #see=<row key> opens that row, #tog=<uid> joins that 도전 once the list is in (app/90-start.js calls this).
  function followLink() {
    const m = /^#(see|tog)=(.+)$/.exec((typeof location !== "undefined" && location.hash) || "");
    if (!m) return;
    let v = "";
    try { v = decodeURIComponent(m[2]); } catch (e) { return; }
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* the hash stays */ }
    if (m[1] === "see") { if (scopeOf(v)) goScope(v, true); }
    else togAsk = v;
  }
  // The box on screen (the one I am looking at, the same as 펫쌤's row in the 목차: seenBox, 49-petwalk.js), sent as bx: its key puts my face
  // at that box's top left on the others' pages
  function boxInView() {
    return run ? "" : seenBox().slice(0, 60);
  }
  // The box's top left edge: the faces of those looking at it now (not me), small, from the corner to the right, each half over the one before.
  // They are drawn in #bxWho, a layer over the page at the box's top left corner (shell.html .bx-host): the page itself shows nothing above the box
  function boxFaces() {
    // a 도전 (a 같이 풀기): the faces are the card's own, and the page just drawn gets them back at once (and the result screen its table)
    if (fbUser && peersUnsub) { if (run && typeof document.querySelectorAll === "function") togDraw(false); coopSync(); }
    if (typeof document.querySelectorAll !== "function") return;
    const host = $("bxWho");
    if (!host) return;
    const at = {};
    if (fbUser && peersUnsub) online().forEach(p => { if (p.id !== fbUser.uid && !doingOf(p) && p.bx && pgOf(p).sid === PAGE.id) (at[p.bx] = at[p.bx] || []).push(p); });
    const el = document.querySelector("#main .card-box[data-leaf]");
    const bx = el && boxesAll() && !run ? (boxCur() || {}).key : el && el.dataset.leaf;      // (개념창 보기 모두: the box I am looking at, 22-pager.js boxFollow)
    const list = bx ? at[bx] || [] : [], sig = list.map(p => p.id + (p.photo ? "1" : "")).join(",");
    if ((host.dataset.sig || "") === sig) return;
    host.dataset.sig = sig;
    host.innerHTML = list.length ? `<span class="bx-who" title="${esc(list.map(p => p.name || "친구").join(", "))} 님이 보는 중">${list.map(p => face(p, "who-face bx-pf")).join("")}</span>` : "";
  }
  // The button is always there: with an account, the faces of who is here; without one (or before the list comes), a plain person.
  // Its window: the top line (지금 함께 공부 중 · a person and how many · the gear for 설정), then one row each for who is here now.
  // The save line (저장됨 · … · 계정 로그아웃) is at the bottom of 설정; its state also shows on this button as a dot: yellow = only this browser, red = not saved.
  const PERSON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`;
  function renderWho() {
    const btn = $("whoBtn"), pop = $("whoPop"), sy = $("sync").className || "";
    const cl = sy.split(" "), st = cl.includes("err") ? "err" : cl.includes("local") ? "local" : "";
    const dot = st ? `<span class="who-dot ${st}" aria-hidden="true"></span>` : "";
    const save = ($("syncText").textContent || "").replace(/\s+/g, " ").trim();
    btn.hidden = false;
    leaveBtn(!!(fbUser && peersUnsub && togGroup()));
    boxFaces();
    if (!fbUser || !peersUnsub) {
      btn.innerHTML = `<span class="who-solo" aria-hidden="true">${PERSON}</span>${dot}`;
      btn.title = save;
      btn.setAttribute("aria-label", `${fbUser ? "저장 상태" : "로그인과 저장 상태"} 보기: ${save}`);
      if (pop.hidden) return;
      $("whoN").hidden = true;
      $("whoList").innerHTML = fbUser ? "" : `<p class="who-empty">로그인하면 지금 같이 공부하는 친구들이 여기에 보여요.</p>`;
      return;
    }
    const list = online(), others = list.filter(p => p.id !== fbUser.uid);
    // only faces: who is here now (me when I'm alone), up to three, then +N. The 도전창: my face alone — who solves with me is on the card's
    // top left (togWhoHtml), not gathered here (2026-10-11 사용자)
    const pool = run ? list.filter(p => p.id === fbUser.uid) : others.length ? others : list;
    const shown = pool.slice(0, 3), more = pool.length - shown.length;
    btn.innerHTML = `<span class="who-faces">${shown.map(p => face(p, "who-face")).join("") || `<span class="who-face" aria-hidden="true"><i>?</i></span>`}` +
      `${more > 0 ? `<span class="who-face who-more" aria-hidden="true"><i>+${more}</i></span>` : ""}</span>${dot}`;
    btn.title = (others.length ? `지금 ${list.length}명 공부 중` : "지금은 나 혼자") + ` · ${save}`;
    btn.setAttribute("aria-label", (others.length ? `지금 ${list.length}명이 같이 공부 중이에요. 누가 있는지 보기` : "지금 같이 공부하는 사람 보기") + ` · ${save}`);
    if (pop.hidden) return;
    $("whoN").hidden = false;
    $("whoN").innerHTML = `${PERSON}<span>${list.length}</span>`;
    $("whoN").setAttribute("aria-label", `${list.length}명`);
    // one row each: the face over two lines; the name with 같이 보기 / 같이 풀기 at its right end; "<과목> 공부 중" / "<과목> 도전 중"
    $("whoList").innerHTML = `<ul class="who-list">${list.map(p => {
      const sn = subjName(pgOf(p).sid);
      return `<li class="who-row">${face(p, "who-face who-face-l")}<b class="who-name">${esc(p.name || "이름 없음")}</b>${whoAct(p)}` +
        `<small class="who-at">${esc((sn ? sn + " " : "") + (doingOf(p) ? "도전 중" : "공부 중"))}</small></li>`;
    }).join("")}</ul>`;
  }
  // the profile window is one of area 6's (app/23-side.js): it opens there, and another window there closes it
  function openWho(open) {
    if (open) sideShow("who");
    else if (sideNow() === "who") sideHide();
  }
  // (a phone: 설정, opened from this window, has no × of its own — the profile button closes it, 2026-10-13 사용자)
  $("whoBtn").addEventListener("click", e => { e.stopPropagation(); if (sideNow() === "look" && !areaWide()) { sideHide(); return; } openWho($("whoPop").hidden); });
  $("whoPop").addEventListener("click", e => {
    e.stopPropagation();
    if (e.target.closest && e.target.closest("#lookBtn")) { openWho(false); return; }      // 설정 opened (70-events.js): this window closes
    const j = e.target.closest && e.target.closest("[data-tog-join]");
    if (j) { togJoin(j.dataset.togJoin); return; }
    const inv = e.target.closest && e.target.closest("[data-tog-inv]");
    if (inv) { togInvite(inv.dataset.togInv); return; }
    const v = e.target.closest && e.target.closest("[data-see]");
    if (v) {      // their row, at the box they look at (one box at a time)
      openWho(false); goScope(v.dataset.see);
      const l = v.dataset.bx && leafByKey[v.dataset.bx];
      if (l && pageBoxes(curScope()).includes(l)) boxGo(l.key);
    }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("whoPop").hidden) { openWho(false); $("whoBtn").focus(); } });

  // smoke-share.js: 같이 풀기's parts (초대, the card's faces, 이모티콘, the result table)
  const coopTest = () => ({ mine: togMine, group: togGroup, who: g => togWhoHtml(g || togGroup()), invite: togInvite, emo: emoSend, emoLog: () => emoLog.slice(), mates: () => togMates,
    on: coopOn, cols: coopCols, strip: coopStrip, table: coopTableHtml, step: togStep, emos: EMOS, render: renderAll,
    counts: (g, r, shown) => togOptCounts(g, r, shown), cnt: togCntHtml, faces: togFacesHtml, rounds: g => togRounds(g || togGroup()), esHeld: togEsHeld, tried: id => (togTried[id] || []).join("") });
