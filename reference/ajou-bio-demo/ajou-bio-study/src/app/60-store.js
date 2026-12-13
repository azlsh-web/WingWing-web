  /* ---------------- saving (Firestore, through STORE in target/fb.js) ---------------- */
  function queueWrite(id) {
    if (mode !== "db" || !db) return;
    want.set(id, P[id] ? { ...P[id] } : null);
    delete failed[id];
    work();
  }
  // (c: when it was first written — a memo from before 메모창 has none, and gets none until it is saved again)
  const withC = (d, c) => (c ? { ...d, c } : d);
  function queueMemo(qid) {
    mwChanged();
    if (mode !== "db" || !db) return;
    const key = MEMO_PREFIX + qid;
    want.set(key, M[qid] ? withC({ text: M[qid].text, at: M[qid].at }, M[qid].c) : null);
    delete failed[key];
    work();
    SHARE.touch("q:" + qid);       // the public copy follows, if I show my memos to friends (target/fb-share.js)
  }
  // 내 노트: "cn-<page key>" = {text, name, at}; an empty note deletes the doc (51-notes.js)
  function queueCn(key) {
    mwChanged();
    if (mode !== "db" || !db) return;
    const k = CN_PREFIX + key;
    want.set(k, CN[key] ? withC({ text: CN[key].text, name: CN[key].name, at: CN[key].at }, CN[key].c) : null);
    delete failed[k];
    work();
    SHARE.touch("c:" + key);
  }
  // 메모창: one more memo of mine on a key, "mn-<memo id>" = {key, text, at, c}; an empty one deletes the doc. Its public copy follows (key + "__" + memo id).
  function queueMn(id) {
    mwChanged();
    if (mode !== "db" || !db) return;
    const k = MN_PREFIX + id, m = MN[id];
    want.set(k, m ? { key: m.key, text: m.text, at: m.at, c: m.c } : null);
    delete failed[k];
    work();
    SHARE.touch(m ? m.key + "__" + id : (mnGone[id] || "") + "__" + id);
  }
  const mnGone = {};          // memo id → the key it was on, once deleted (its public copy is taken away by that name)
  // the others' memos I pinned on a key: "pin-<key>" = {ids, at}; none left deletes the doc
  function queuePin(key) {
    mwChanged();
    if (mode !== "db" || !db) return;
    const k = PIN_PREFIX + key;
    want.set(k, PINS[key] && PINS[key].ids.length ? { ids: PINS[key].ids.slice(), at: PINS[key].at } : null);
    delete failed[k];
    work();
  }
  // 책갈피: "bm-<question id>" = {at}; taking it out deletes the doc
  function queueBm(qid) {
    if (mode !== "db" || !db) return;
    const key = BM_PREFIX + qid;
    want.set(key, B[qid] ? { at: B[qid].at } : null);
    delete failed[key];
    work();
  }
  function queueMark(id) {
    if (mode !== "db" || !db) return;
    want.set(id, K[id] ? markData(K[id]) : null);
    delete failed[id];
    work();
  }
  // what 복습 횟수 ("rv-<chapter>"), 유제 진도 ("yu-<chapter>") and 막힌 곳 찾기 ("path-<concept>") used to keep: no longer kept (2026-10-08), an account's old ones are deleted
  const GONE_DOCS = /^(rv|yu|path)-/;
  // 개념 체크: my answers per unit as "chk-<unit>" (47-check.js)
  function queueCheck(u) {
    if (mode !== "db" || !db) return;
    const key = CK_PREFIX + u;
    want.set(key, CKS[u] ? JSON.parse(JSON.stringify(CKS[u])) : null);
    delete failed[key];
    work();
  }
  async function writeOnce(id, data) {
    const ref = db.collection(COLL).doc(id);
    if (data) await ref.set(data); else await ref.delete();
  }
  // Writes go out STORE.batch at a time (many at once, so moving in 200 records takes a second, not a minute). Each document still
  // gets its writes in order: a newer change waits in `want` for the next round.
  async function sendOne(id, data) {
    try {
      try { await writeOnce(id, data); }
      catch (e) {
        if (!e || e.code !== "unavailable") throw e;
        await sleep(500 + Math.random() * 1000);
        await writeOnce(id, data);
      }
    } catch (e) { onWriteError(id, data, e); }
  }
  async function work() {
    if (working) return;
    working = true;
    setSync();
    while (want.size && mode === "db") {
      const round = [...want.entries()].slice(0, STORE.batch);
      round.forEach(([id]) => want.delete(id));
      await Promise.all(round.map(([id, data]) => sendOne(id, data)));
      setSync();
    }
    working = false;
    setSync();
  }
  // Error codes (fb/boot.mjs words Firestore's refusals as not_granted) that mean this viewer has no account storage to use.
  const NO_STORE = ["not_granted", "invalid_argument"];
  // Fall back to this browser only (no account storage for this viewer): stop listening so the store can't overwrite local answers.
  function goLocal() {
    mode = "local";
    want.clear();
    if (unsub) { try { unsub(); } catch (e) { /* already closed */ } unsub = null; }
    saveCache();
  }
  function onWriteError(id, data, e) {
    const code = e && e.code;
    if (NO_STORE.includes(code)) { goLocal(); return; }
    if (data) failed[id] = data;
    syncErr = code === "resource_exhausted" ? "저장 요청이 많아 잠시 밀렸어요" : "인터넷 연결을 확인해 주세요";
  }
  function retryFailed() {
    syncErr = "";
    Object.keys(failed).forEach(id => { want.set(id, failed[id]); delete failed[id]; });
    work();
  }
  function setSync() {
    const el = $("sync");
    let cls = "sync ", text, retryBtn = false;
    if (mode === "boot") { cls += "busy"; text = "저장소 연결 중…"; }
    else if (mode === "local") { cls += "local"; text = T.local; }
    else if (Object.keys(failed).length) { cls += "err"; text = `저장 안 됨 · ${syncErr}`; retryBtn = true; }
    else if (liveLost) { cls += "err"; text = "다른 기기의 기록을 못 받아오고 있어요 · 새로고침해 주세요"; }
    else if (working || want.size) { cls += "busy"; text = "저장 중…"; }
    else { cls += "ok"; text = "저장됨 · 다른 기기에서도 이어서 풀 수 있어요"; }
    el.className = cls;
    $("syncText").innerHTML = esc(text) + (retryBtn ? ` <button type="button" id="syncRetry">다시 저장</button>` : "") + STORE.syncExtra(cls);
    STORE.afterSync();
  }

  // The 찍었어요 button is gone: a question marked with it is a 책갈피 now (one already bookmarked stays as it is), and the record's mark is cleared.
  function luckToBookmark() {
    const moved = [];
    Object.keys(P).forEach(id => {
      if (P[id].luck !== true) return;
      if (!B[id]) { B[id] = { at: P[id].at, local: true }; saveBmCache(); queueBm(id); }
      P[id] = { ...P[id], luck: false };
      queueWrite(id);
      moved.push(id);
    });
    if (moved.length) saveCache();
    return moved;
  }
  function sameRec(a, b) { return JSON.stringify(a || null) === JSON.stringify(b || null); }
  function startSnapshot() {
    const shown = { ...P };          // what the cache showed before the store answered
    let firstServer = true;
    unsub = db.collection(COLL).onSnapshot(snap => {
      if (mode !== "db") return;
      const next = {}, nextMemo = {}, nextBm = {}, nextMarks = {}, nextCks = {}, nextCn = {}, nextPc = {}, nextMn = {}, nextPins = {}, mockDocs = {};
      // Records are keyed by question id, memos by "memo-<question id>", 책갈피 by "bm-<question id>", marks by "mark-…", 내 노트 by "cn-<page key>". Pending
      // local writes win over the snapshot, and a memo, 내 노트, 책갈피 or mark not yet sent keeps its "local" flag, so a page closed before sending still has it to send next time.
      const put = (key, d) => {
        if (key.startsWith(MEMO_PREFIX)) { const q = key.slice(MEMO_PREFIX.length); if (d) nextMemo[q] = M[q] && M[q].local ? { ...d, local: true } : d; else delete nextMemo[q]; }
        else if (key.startsWith(CN_PREFIX)) { const k = key.slice(CN_PREFIX.length), c = d && cleanCn(d); if (c) nextCn[k] = CN[k] && CN[k].local ? { ...c, local: true } : c; else delete nextCn[k]; }
        else if (key.startsWith(MN_PREFIX)) { const k = key.slice(MN_PREFIX.length), m = d && cleanMn(d); if (m) nextMn[k] = MN[k] && MN[k].local ? { ...m, local: true } : m; else delete nextMn[k]; }
        else if (key.startsWith(PIN_PREFIX)) { const k = key.slice(PIN_PREFIX.length), x = d && cleanPin(d); if (x) nextPins[k] = x; else delete nextPins[k]; }
        else if (key.startsWith(BM_PREFIX)) { const q = key.slice(BM_PREFIX.length); if (d) nextBm[q] = B[q] && B[q].local ? { ...d, local: true } : d; else delete nextBm[q]; }
        else if (key.startsWith(MARK_PREFIX)) { const m = d && cleanMark(d); if (m) { if (K[key] && K[key].local) m.local = true; nextMarks[key] = m; } else delete nextMarks[key]; }
        else if (key.startsWith(CK_PREFIX)) { const x = d && cleanCheck(d); if (x) nextCks[key.slice(CK_PREFIX.length)] = x; else delete nextCks[key.slice(CK_PREFIX.length)]; }
        else if (key.startsWith(PC_PREFIX)) { const x = d && pcClean(d); if (x) nextPc[x.b] = PCS[x.b] && PCS[x.b].local ? { ...x, local: true } : x; else Object.keys(nextPc).forEach(b => { if (pcDocId(b) === key) delete nextPc[b]; }); }
        else if (GONE_DOCS.test(key)) { /* (being deleted) */ }
        else if (key === PREF_ID) { /* (the old 메모 공유 choice: always on now, not read) */ }
        else if (d) next[key] = d; else delete next[key];
      };
      snap.docs.forEach(d => {
        if (!d.exists) return;
        if (byId[d.id]) { const r = clean(d.data()); if (r) next[d.id] = r; }
        else if (d.id.startsWith(MEMO_PREFIX) && byId[d.id.slice(MEMO_PREFIX.length)]) { const m = cleanMemo(d.data()); if (m) nextMemo[d.id.slice(MEMO_PREFIX.length)] = m; }
        else if (d.id.startsWith(BM_PREFIX) && byId[d.id.slice(BM_PREFIX.length)]) { const b = cleanBm(d.data()); if (b) nextBm[d.id.slice(BM_PREFIX.length)] = b; }
        else if (d.id.startsWith(CN_PREFIX) && cnKeyOk(d.id.slice(CN_PREFIX.length))) { const c = cleanCn(d.data()); if (c) nextCn[d.id.slice(CN_PREFIX.length)] = c; }
        else if (d.id.startsWith(MN_PREFIX) && mnIdOk(d.id.slice(MN_PREFIX.length))) { const m = cleanMn(d.data()); if (m) nextMn[d.id.slice(MN_PREFIX.length)] = m; }
        else if (d.id.startsWith(PIN_PREFIX) && MW_KEY_OK.test(d.id.slice(PIN_PREFIX.length))) { const x = cleanPin(d.data()); if (x) nextPins[d.id.slice(PIN_PREFIX.length)] = x; }
        else if (d.id.startsWith(MARK_PREFIX)) { const m = cleanMark(d.data()); if (m) nextMarks[d.id] = m; }
        else if (d.id.startsWith(CK_PREFIX)) { const x = cleanCheck(d.data()); if (x) nextCks[d.id.slice(CK_PREFIX.length)] = x; }
        else if (d.id.startsWith(PC_PREFIX)) { const x = pcClean(d.data()); if (x && pcDocId(x.b) === d.id) nextPc[x.b] = x; }
        else if (d.id.startsWith("mock-") || d.id === "zn-pos") mockDocs[d.id] = d.data();      // (생명과학 모의고사·정리 노트: app/57-mock.js)
        else if (GONE_DOCS.test(d.id) && !want.has(d.id)) { want.set(d.id, null); work(); }      // an old 복습 횟수 / 유제 진도 / 막힌 곳 찾기 doc: deleted (2026-10-08 사용자)
      });
      try { mockFromStore(mockDocs); } catch (e) { /* (a 모의고사 copy must not stop the records) */ }
      Object.keys(failed).forEach(id => put(id, failed[id]));
      want.forEach((d, id) => put(id, d));
      // The account's first answer: serverSeen turns on only once it is taken in (below), not here. The sends started in between run the
      // save line (setSync → STORE.afterSync → shareCheck) at once, and with serverSeen already on, 메모 공유 would check the public copies
      // against this browser's memos — none on another device — and take every copy away (2026-10-10, 곽다경's 16 copies).
      const arrived = firstServer && !snap.metadata.fromCache;
      if (arrived) {
        firstServer = false;
        // Answers made before the store connected (or in an older local-only visit) are sent up if newer.
        Object.keys(shown).forEach(id => {
          const l = shown[id], r = next[id];
          if (l && l.tries && (!r || (l.at && (!r.at || l.at > r.at)))) { next[id] = l; P[id] = l; queueWrite(id); }
        });
        // Memos written while only this browser was saving are sent up too.
        Object.keys(M).forEach(q => {
          const l = M[q];
          if (l.local && (!nextMemo[q] || (l.at && (!nextMemo[q].at || l.at > nextMemo[q].at)))) { nextMemo[q] = { text: l.text, at: l.at, local: true }; M[q] = nextMemo[q]; queueMemo(q); }
        });
        // So are 내 노트 written or changed while only this browser was saving (the newer copy wins).
        Object.keys(CN).forEach(k => {
          const l = CN[k], r = nextCn[k];
          if (l.local && (!r || (l.at && (!r.at || l.at > r.at)))) { nextCn[k] = { ...l }; queueCn(k); }
        });
        // and the 메모창's further memos (the newer copy wins)
        Object.keys(MN).forEach(k => {
          const l = MN[k], r = nextMn[k];
          if (l.local && (!r || (l.at && (!r.at || l.at > r.at)))) { nextMn[k] = { ...l }; MN[k] = nextMn[k]; queueMn(k); }
        });
        // 책갈피 stuck while only this browser was saving go up too (one the account already has stays as it is).
        Object.keys(B).forEach(q => {
          const l = B[q];
          if (l.local && !nextBm[q]) { nextBm[q] = { at: l.at, local: true }; queueBm(q); }
        });
        // So are marks made or changed while only this browser was saving (the newer copy wins).
        Object.keys(K).forEach(id => {
          const l = K[id], r = nextMarks[id];
          if (l.local && (!r || (l.at && (!r.at || l.at > r.at)))) { nextMarks[id] = { ...l }; queueMark(id); }
        });
        // and the 펫쌤 chats written while only this browser was saving (the newer copy wins)
        Object.keys(PCS).forEach(b => {
          const l = PCS[b], r = nextPc[b];
          if (l.local && (!r || (l.at && (!r.at || l.at > r.at)))) { nextPc[b] = { ...l }; queuePc(b); }
        });
        // and 개념 체크 answers (the newer copy wins)
        Object.keys(CKS).forEach(u => {
          const l = CKS[u], r = nextCks[u];
          if (l.at && (!r || !r.at || l.at > r.at)) { nextCks[u] = l; queueCheck(u); }
        });
      }
      const ids = new Set([...Object.keys(P), ...Object.keys(next), ...Object.keys(M), ...Object.keys(nextMemo), ...Object.keys(B), ...Object.keys(nextBm)]);
      const changed = [...ids].filter(id => !sameRec(P[id], next[id]) || !sameRec(M[id], nextMemo[id]) || !sameRec(B[id], nextBm[id]));
      // An answer made on another device starts a fresh attempt here.
      changed.forEach(id => { if (byId[id] && !sameRec(P[id], next[id])) { delete revealed[id]; delete ruledOut[id]; } });
      const marksMoved = Object.keys({ ...K, ...nextMarks }).some(id => !sameRec(K[id], nextMarks[id]));
      // 내 노트: what changed (the "local" flag aside), and a topic that moved takes its note along (cnRehome)
      const cnData = c => c && { text: c.text, name: c.name, at: c.at };
      let cnMoved = Object.keys({ ...CN, ...nextCn }).some(k => !sameRec(cnData(CN[k]), cnData(nextCn[k])));
      CN = nextCn;
      if (cnRehome()) cnMoved = true;
      const mnData = m => m && { key: m.key, text: m.text, at: m.at, c: m.c };
      const mwMoved = cnMoved || Object.keys({ ...MN, ...nextMn }).some(k => !sameRec(mnData(MN[k]), mnData(nextMn[k]))) || !sameRec(PINS, nextPins);
      MN = nextMn;
      PINS = nextPins;
      P = next;
      M = nextMemo;
      B = nextBm;
      K = nextMarks;
      const cksMoved = Object.keys({ ...CKS, ...nextCks }).some(u => !sameRec(CKS[u], nextCks[u]));
      CKS = nextCks;
      const pcMoved = Object.keys({ ...PCS, ...nextPc }).some(b => !sameRec(PCS[b] && PCS[b].m, nextPc[b] && nextPc[b].m));
      PCS = nextPc;
      const oldMoved = relistOld();          // an old 유제 I have something on (another device's record, or the account's first answer) goes back in its box
      if (arrived) serverSeen = true;      // (the account's memos and notes are in M and CN now: 메모 공유 may compare against them)
      if (cksMoved) { saveJSON(CK_KEY, { v: 1, C: CKS }); ckRefresh(); }
      luckToBookmark().forEach(id => { if (!changed.includes(id)) changed.push(id); });
      saveCache();
      saveMemoCache();
      saveBmCache();
      saveCnCache();
      if (pcMoved) { savePcCache(); pcRefresh(); }          // the 펫쌤 chat of a box changed on another device
      saveMnCache();
      if (mwMoved || changed.length) mwChanged();      // the 메모창 on show (52-memowin.js)
      if (marksMoved) marksChanged();      // redraws the notes and every check mark that depends on them
      else if (changed.length) {
        if (run || ui.view !== "unit" || changed.length > 6) renderMain();
        else changed.forEach(id => redrawCard(id));
        renderStats();
      }
      if (changed.length) renderRail();
      if (cnMoved) cnRefresh();             // 내 노트 changed on another device
      if (oldMoved) { renderMain(); renderRail(); renderStats(); }
      setSync();
    }, err => {
      unsub = null;
      if (err && NO_STORE.includes(err.code)) goLocal();
      else liveLost = true;
      setSync();
    });
  }

  // Everyone (the owner too) keeps records, memos and marks in their own private collection (STORE.connect says which),
  // which works when they are signed in; otherwise everything stays in this browser.
  async function bootStore() {
    let c = null;
    try { c = await STORE.connect(); } catch (e) { c = null; }
    if (c && c.db && c.coll) useStore(c);
    else { mode = "local"; setSync(); if (cnRehome()) cnRefresh(); }       // (with an account the first answer of the store does this, so the old doc goes with it)
  }
  // Also called later, when someone signs in on a page that started in this browser only: what this browser holds is sent up if newer.
  function useStore(c) {
    db = c.db;
    COLL = c.coll;
    mode = "db";
    liveLost = false;
    serverSeen = false;
    setSync();
    startSnapshot();
  }

