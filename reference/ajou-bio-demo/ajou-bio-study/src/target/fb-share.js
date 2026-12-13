  /* ---------------- 메모 공유 (Firebase site, signed-in people only) ---------------- */
  // Every memo of mine (a question's "q:<id>", a box's "c:<page key>": the first in M / CN, any more in MN, 52-memowin.js) has a public copy
  // that the friends who are signed in see in their 메모창 — always, for everyone (2026-10-10 사용자: no question, no switch in 설정).
  //   memos/<uid>__<key>            = {uid, key, text, name, photo, at, c?, likes?}            the first memo on a key (as it always was)
  //   memos/<uid>__<key>__<memo id> = {uid, key, mid, text, name, photo, at, c, likes?}        each one more
  // at: the server's time of the last save; c: when it was first written (an old copy has none: at stands for it); likes: the uids that gave it a
  // 하트 (anyone signed in adds or takes away their own uid, nothing else — firestore.rules). A saved or edited memo is sent a moment later
  // (shareWait) with a merge, so its likes stay; a deleted one takes its copy away; once a visit (shareCheck) the copies are brought in line.
  // Reading (2026-10-11): no more "the newest 600 of everyone" — one listener on my own copies (where uid == me: what is public now), and one
  // per key on show in the 메모창 (where key == that key: everybody's memos there, the badge's count), a few kept open (KW_MAX).
  const SHARE_KEY = "bio-midterm-workbook-share-v1";       // (the old choice about showing memos: taken away at the start, fb.js on logout)
  const SHARE_MAX = 8000;                                  // the longest public text (firestore.rules); a memo is shorter, a 내 노트 as long
  const KEY_OK = MW_KEY_OK;                                // a copy's key (firestore.rules matches the same)
  const KW_MAX = 6;                                        // keys whose memos are listened to at once (the least recently asked goes first)
  let shareWait = 1500;                                    // a changed memo waits this long, so a burst of changes goes out together
  try { localStorage.removeItem(SHARE_KEY); } catch (e) { /* storage blocked */ }

  let reconciled = false;                                  // this visit the public copies were brought in line with my memos
  const dirty = new Set();                                 // copy names (key, or key__memo id) whose copy is to be sent (or taken away, when the memo is gone)
  const sentText = {};                                     // copy name → the words of the copy I last sent, until the listener shows it (so one is not sent twice)
  let flushTimer = 0;

  let memosMine = {};            // copy name → my own copies as the store shows them
  let memosUnsub = null, memosHeard = false;     // heard: the server has answered once
  const kw = new Map();          // key → {unsub, list (everybody's copies on it), heard}; Map order = the least recently asked first
  const likeWant = {};           // copy id → my 하트 as pressed (true / false), until the listener shows it

  // a copy's name: the key for the first memo on it, key__memo id for the others
  const ckOf = (key, mid) => (mid ? key + "__" + mid : key);
  const ckSplit = ck => { const i = ck.lastIndexOf("__"); return i > 2 && mnIdOk(ck.slice(i + 2)) ? { key: ck.slice(0, i), mid: ck.slice(i + 2) } : { key: ck, mid: "" }; };
  // what a copy name stands for: my memo (null when it is gone)
  const srcOf = ck => {
    const { key, mid } = ckSplit(ck);
    const m = mid ? (MN[mid] && MN[mid].key === key ? MN[mid] : null) : key.startsWith("q:") ? M[key.slice(2)] : key.startsWith("c:") ? CN[key.slice(2)] : null;
    return m && typeof m.text === "string" && m.text.trim() ? m : null;
  };
  // what the public copy says, or will say (null: none that I know of)
  const copyOf = ck => (ck in sentText ? sentText[ck] : memosMine[ck] ? memosMine[ck].text : null);
  const myKeys = () => Object.keys(M).map(id => "q:" + id).concat(Object.keys(CN).map(k => "c:" + k)).filter(k => KEY_OK.test(k))
    .concat(Object.keys(MN).filter(id => KEY_OK.test(MN[id].key)).map(id => ckOf(MN[id].key, id)));
  const sharing = () => !!(fbUser && fbApi && fbApi.memos && mode === "db");
  // a copy as the store gives it, checked: its id must be its owner's uid, its key (and its memo id)
  const copyOk = x => !!x && KEY_OK.test(x.key) && (!x.mid || mnIdOk(x.mid)) && x.id === x.uid + "__" + ckOf(x.key, x.mid) && !!String(x.text).trim();

  /* ---- sending, and taking away ---- */
  // A memo was saved, changed or deleted (60-store.js queueMemo / queueCn / queueMn): its copy follows after the wait.
  function shareTouch(ck) {
    if (!sharing() || !KEY_OK.test(ckSplit(ck).key)) return;
    dirty.add(ck);
    clearTimeout(flushTimer);
    flushTimer = setTimeout(shareFlush, shareWait);
  }
  function shareFlush() {
    clearTimeout(flushTimer);
    flushTimer = 0;
    const cks = [...dirty];
    dirty.clear();
    if (!sharing()) return;
    cks.forEach(sharePut);
  }
  // One copy: send it (when it already says the same, nothing goes out) or, the memo being gone, take it away.
  // A refusal is ignored: the memo itself is saved either way, and the next change tries again.
  function sharePut(ck) {
    const src = srcOf(ck), api = fbApi.memos, { key, mid } = ckSplit(ck);
    if (!src) {
      const there = copyOf(ck) !== null;
      delete sentText[ck];
      if (there || !memosHeard) api.remove(fbUser.uid, key, mid).catch(() => { /* none there, or offline */ });
      return;
    }
    const text = src.text.slice(0, SHARE_MAX);
    if (copyOf(ck) === text) return;
    sentText[ck] = text;
    const data = { text, name: fbUser.name.slice(0, 80), photo: /^https:\/\//.test(fbUser.photo) ? fbUser.photo.slice(0, 600) : "" };
    const c = src.c || (mid ? src.at : "");
    if (c) data.c = String(c).slice(0, 40);
    api.set(fbUser.uid, key, mid, data)
      .catch(() => { if (sentText[ck] === text) delete sentText[ck]; });      // refused: the next change tries again
  }
  // Another account's copy of this browser is set aside (fb.js enter): what was waiting to go up is not mine.
  function shareReset() {
    reconciled = false;
    dirty.clear();
    Object.keys(sentText).forEach(k => { delete sentText[k]; });
    clearTimeout(flushTimer);
  }
  // After every save-line change (fb.js afterSync) and once my copies' listener has answered from the server: once per visit bring the copies
  // in line with my memos (send what is missing or different, take away what has no memo).
  function shareCheck() {
    if (!sharing() || !serverSeen || reconciled || !memosHeard) return;
    reconciled = true;
    myKeys().forEach(k => { const s = srcOf(k); if (s && copyOf(k) !== s.text.slice(0, SHARE_MAX)) dirty.add(k); });
    Object.keys(memosMine).forEach(k => { if (!srcOf(k)) dirty.add(k); });
    shareFlush();
  }

  /* ---- listening: my own copies, and everybody's on the keys the 메모창 shows ---- */
  function startMemos() {
    if (memosUnsub || !fbApi || !fbApi.memos || !fbApi.memos.watchMine || !fbUser) return;
    memosUnsub = fbApi.memos.watchMine(fbUser.uid, (list, meta) => {
      const mine = {};
      list.forEach(x => { if (copyOk(x) && x.uid === fbUser.uid) mine[ckOf(x.key, x.mid)] = x; });
      memosMine = mine;
      Object.keys(sentText).forEach(k => { if (mine[k] && mine[k].text === sentText[k]) delete sentText[k]; });      // the listener has caught up with it
      if (meta && meta.fromCache === false) memosHeard = true;
      mwChanged();
      shareCheck();
    }, () => { memosMine = {}; mwChanged(); });
  }
  function kwStop(key) {
    const w = kw.get(key);
    if (w && w.unsub) { try { w.unsub(); } catch (e) { /* already closed */ } }
    kw.delete(key);
  }
  function stopMemos() {
    if (memosUnsub) { try { memosUnsub(); } catch (e) { /* already closed */ } memosUnsub = null; }
    [...kw.keys()].forEach(kwStop);
    memosMine = {}; memosHeard = false; reconciled = false;
    Object.keys(sentText).forEach(k => { delete sentText[k]; });
    Object.keys(likeWant).forEach(k => { delete likeWant[k]; });
    mwChanged();
  }
  // everybody's copies on a key (asked for by the 메모창 and its badge): the listener starts on the first ask, null until it has answered
  function shareKey(key) {
    if (!sharing() || !fbApi.memos.watchKey || !KEY_OK.test(key)) return null;
    let w = kw.get(key);
    if (w) { kw.delete(key); kw.set(key, w); return w.heard ? w.list : null; }       // (asked again: the most recent now)
    w = { unsub: null, list: [], heard: false };
    kw.set(key, w);
    while (kw.size > KW_MAX) kwStop(kw.keys().next().value);
    w.unsub = fbApi.memos.watchKey(key, list => {
      if (kw.get(key) !== w) return;
      w.list = list.filter(x => copyOk(x) && x.key === key);
      w.heard = true;
      w.list.forEach(x => { if (x.id in likeWant && likesOf(x).includes(fbUser.uid) === likeWant[x.id]) delete likeWant[x.id]; });
      mwChanged();
    }, () => { if (kw.get(key) === w) { w.list = []; w.heard = true; mwChanged(); } });
    return null;
  }
  const likesOf = x => (Array.isArray(x.likes) ? x.likes.filter(u => typeof u === "string") : []);
  // 하트: one per person per memo (mine too); pressed again it is taken back. Shown at once, the store follows.
  function shareLike(id) {
    if (!sharing() || !fbApi.memos.like) return;
    const x = shareFind(id);
    if (!x) return;
    const on = !likedBy(x);
    likeWant[id] = on;
    mwChanged();
    fbApi.memos.like(id, fbUser.uid, on).catch(() => { delete likeWant[id]; mwChanged(); });
  }
  const shareFind = id => { for (const w of kw.values()) { const x = w.list.find(y => y.id === id); if (x) return x; } return Object.values(memosMine).find(y => y.id === id) || null; };
  const likedBy = x => (x.id in likeWant ? likeWant[x.id] : !!fbUser && likesOf(x).includes(fbUser.uid));
  // how many 하트 a copy shows (my press counted at once)
  const likeN = x => { const l = likesOf(x), me = !!fbUser && l.includes(fbUser.uid); return l.length + (x.id in likeWant ? (likeWant[x.id] ? 1 : 0) - (me ? 1 : 0) : 0); };

  const SHARE = {
    touch: shareTouch,
    // (the friends' faces on a box and the folded 친구 메모 under a question are gone: everybody's memos are in the 메모창 now, 52-memowin.js)
    qBox: () => "", noteSlot: () => "", notePane: () => "",
    on: sharing, key: shareKey, mine: ck => memosMine[ck] || null, ck: ckOf, like: shareLike, liked: likedBy, likeN,
    // smoke-share.js
    test: () => ({
      check: shareCheck, wait: ms => { shareWait = ms; }, flush: shareFlush, dirty: () => [...dirty], keys: myKeys,
      mine: () => memosMine, heard: () => memosHeard, watched: () => [...kw.keys()], keyOk: KEY_OK, max: SHARE_MAX
    })
  };
