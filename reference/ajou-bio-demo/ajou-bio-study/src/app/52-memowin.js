  /* ---------------- 메모창 (댓글창, 2026-10-11 사용자) ----------------
     One window per key — "c:<page key>" (the box on show in 개념창) or "q:<question id>" (the question on show in 도전창) — drawn by
     memoWinRender(el, key) into the 6영역's #memoWinBody (a phone: rows 1·2), and memoWinCount(key) for the badge on area 3's 메모 button.
     It lists everybody's memos on the key: mine on top (newest written first), then the others' — the ones I pinned first (the last pinned on
     top, or the order I dragged them into), then by 하트 (most first). Each memo: one line (face · name · when written · 수정 (mine) or 고정
     (theirs) · ♥ with its count under it), then its words. At the bottom an input to add one more.
     Mine: the first memo on a key is where a memo always was (M for a question, CN for a box: 60-store.js); each one more is MN (mn-<id>).
     Before 메모창 there was one memo per person per key: it shows as one memo, written at its last save (at). An essay question's old memo
     (서술형 답을 써 두던 것, M of an essay) stays where it is but is not a memo here (2026-10-11 사용자): an essay's memos are all MN.
     The others' memos come from their public copies (target/fb-share.js); a question's only once its answer is open (the count shows anyway).
     Without an account (비회원, or not signed in): my memos only, in this browser; no one else's, no 하트, no 고정. */
  const MW_HEART = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 20.3s-7.4-4.5-9.3-9A4.9 4.9 0 0 1 12 6.4a4.9 4.9 0 0 1 9.3 4.9c-1.9 4.5-9.3 9-9.3 9z"/></svg>';
  // 수정 · 고정 are icons with no ground, like the heart (2026-10-11 사용자): a pencil; a pin, filled once pinned
  const MW_EDIT = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l2.5 2.5"/></svg>';
  const MW_PIN = '<svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3.5h6l-1 5.5 3.5 3.5h-11L10 9z"/><path d="M12 12.5V21"/></svg>';
  const MW_SEND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
  // a draft (an open editor, or the input's words) lives in cnEdit (51-notes.js: its editor and shortcuts serve it) under a short key "w<n>"
  const mwDk = {}, mwDkOf = {};
  let mwDkN = 0;
  function mwDraft(key, mid) {        // mid: "" the first memo, "<id>" one more, "+" the input for a new one
    const k = key + "|" + mid;
    if (!mwDk[k]) { mwDk[k] = "w" + ++mwDkN; mwDkOf[mwDk[k]] = { key, mid }; }
    return mwDk[k];
  }
  let mwShown = null;                 // {el, key}: the window on show, drawn again when its memos change
  let mwTimer = 0;

  /* ---- what is on a key ---- */
  const mwEssayOld = key => key.startsWith("q:") && isEssayId(key.slice(2));      // the old memo of an essay question is not a memo here
  const mwMs = s => { const t = Date.parse(s || ""); return isNaN(t) ? 0 : t; };
  // my memos on a key, newest written first: [{mid, ck, text, at, c}]
  function mwMine(key) {
    const out = [], q = key.startsWith("q:"), first = q ? M[key.slice(2)] : key.startsWith("c:") ? CN[key.slice(2)] : null;
    if (first && first.text && first.text.trim() && !mwEssayOld(key)) out.push({ mid: "", text: first.text, at: first.at, c: first.c || first.at });
    Object.keys(MN).forEach(id => { const m = MN[id]; if (m.key === key) out.push({ mid: id, text: m.text, at: m.at, c: m.c || m.at }); });
    out.forEach(x => { x.ck = SHARE.ck(key, x.mid); });
    return out.sort((a, b) => mwMs(b.c) - mwMs(a.c) || (a.mid < b.mid ? 1 : -1));
  }
  const mwMe = () => (typeof fbUser !== "undefined" && fbUser ? fbUser : null);
  // the others' memos on a key (their public copies; [] without an account or before the store has answered)
  function mwOthers(key) {
    const me = mwMe(), list = me && SHARE.on() ? SHARE.key(key) || [] : [];
    return list.filter(x => x.uid !== me.uid && !(mwEssayOld(key) && !x.mid));
  }
  const mwHidden = key => key.startsWith("q:") && !answerOpen(key.slice(2));      // a question's: the others' wait for its answer
  const mwPins = key => (PINS[key] ? PINS[key].ids : []);
  // the others' in the order shown: pinned (in my order), then by 하트, then newest
  function mwOrder(key, list) {
    const pins = mwPins(key), pinned = pins.map(id => list.find(x => x.id === id)).filter(Boolean), rest = list.filter(x => !pins.includes(x.id));
    const c = x => mwMs(x.c) || x.at || 0;
    rest.sort((a, b) => SHARE.likeN(b) - SHARE.likeN(a) || c(b) - c(a));
    return pinned.concat(rest);
  }
  // the badge on area 3's 메모 button: every memo on the key, mine and everybody's (hidden ones too)
  function memoWinCount(key) {
    if (typeof key !== "string" || !MW_KEY_OK.test(key)) return 0;
    return mwMine(key).length + mwOthers(key).length;
  }

  /* ---- drawing ---- */
  const mwWhen = (ms) => {
    if (!ms) return "방금";
    const d = new Date(ms), now = new Date();
    return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + "/" : "") + `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  // 수정됨: saved again more than a minute after it was written
  const mwEdited = (c, at) => !!c && !!at && at - c > 60000;
  function mwHeart(copy, mine) {
    if (!SHARE.on()) return "";
    const on = !!copy && SHARE.liked(copy), n = copy ? SHARE.likeN(copy) : 0;
    return `<button type="button" class="mw-heart" data-mw-act="like"${copy ? ` data-id="${esc(copy.id)}"` : " disabled"} aria-pressed="${on}" ` +
      `aria-label="하트 ${n}개${on ? " · 내가 누름" : ""}" title="${copy ? (on ? "하트 취소" : "하트") : mine ? "올라가는 중이에요" : ""}">${MW_HEART}<span class="mw-n">${n}</span></button>`;
  }
  // The pen on a memo's words without 수정 (2026-10-12 사용자: "수정 버튼 안 들어가고도 그냥 밖에서도 펜툴"): mine (data-mw-view = its draft key) takes
  // 굵게 · 형광펜 · 밑줄 · 지우개 into its own text, saved at once (51-notes.js cnSel · cnFormat); someone else's is a markable text of mine
  // (data-tx "mw:<its copy's hash>:t", 50-marks.js): 형광펜 · 밑줄 · 메모 as my own marks, kept in my account, their words untouched and no one else sees them.
  // (a hash: a copy's id — uid__key__memo id — is longer than a mark keeps of its text's name)
  const mwTx = id => { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return "mw:" + (h >>> 0).toString(36) + id.length.toString(36) + ":t"; };
  function mwItemMine(key, x) {
    const me = mwMe() || { name: "나", photo: "" }, dk = mwDraft(key, x.mid), ed = cnEdit[dk] !== undefined;
    const c = mwMs(x.c), at = mwMs(x.at);
    const body = ed ? `<div class="cn-ed mw-ta md" contenteditable="true" role="textbox" aria-multiline="true" aria-label="메모 고치기" data-cn-ta="${dk}">${askMd(cnEdit[dk])}</div>` :
      `<div class="mw-text md" data-mw-view="${dk}">${askMd(x.text)}</div>`;
    return `<li class="mw-item is-mine${ed ? " is-ed" : ""}" data-mw-id="${esc(x.ck)}"><div class="mw-head">${face(me, "who-face mw-face")}` +
      `<b class="mw-name">${esc(me.name || "나")}</b><span class="mw-when">${mwWhen(c)}${mwEdited(c, at) ? ` <small>· 수정됨</small>` : ""}</span><span class="mw-acts">` +
      (ed ? `<button type="button" class="mw-b is-save" data-mw-act="save" data-mid="${esc(x.mid)}">저장</button>` : `<button type="button" class="mw-ic" data-mw-act="edit" data-mid="${esc(x.mid)}" aria-label="수정" title="수정">${MW_EDIT}</button>`) +
      mwHeart(SHARE.mine(x.ck), true) + `</span></div>${body}</li>`;
  }
  function mwItemOther(key, x) {
    const pin = mwPins(key).includes(x.id), c = mwMs(x.c) || x.at;
    return `<li class="mw-item${pin ? " is-pin" : ""}" data-mw-id="${esc(x.id)}"><div class="mw-head"${pin ? ` title="끌어서 순서 바꾸기"` : ""}>${face(x, "who-face mw-face")}` +
      `<b class="mw-name">${esc(x.name || "이름 없음")}</b><span class="mw-when">${mwWhen(c)}${mwEdited(c, x.at) ? ` <small>· 수정됨</small>` : ""}</span><span class="mw-acts">` +
      `<button type="button" class="mw-ic mw-pin" data-mw-act="pin" data-id="${esc(x.id)}" aria-pressed="${pin}" aria-label="${pin ? "고정 풀기" : "고정"}" title="${pin ? "고정 풀기" : "고정"}">${MW_PIN}</button>` +
      mwHeart(x, false) + `</span></div><div class="mw-text md" data-tx="${mwTx(x.id)}">${askMd(x.text)}</div></li>`;
  }
  // the list part (everything above the input)
  function mwListHtml(key) {
    // a question before its answer is open: nothing — not even my own earlier memos — only the line saying when they come (2026-10-11 사용자)
    const mine = mwMine(key), others = mwOthers(key), hid = mwHidden(key);      // (read either way: reading the key is what listens to it)
    const items = hid ? [] : mine.map(x => mwItemMine(key, x)).concat(mwOrder(key, others).map(x => mwItemOther(key, x)));
    let foot = "";
    if (hid) foot = `<p class="mw-hid">내 이전 답안과 다른 사람 답안은 정답을 확인하면 보여요</p>`;
    else if (!items.length) foot = `<p class="mw-empty">아직 메모가 없어요</p>`;
    return `<ul class="mw-list">${items.join("")}</ul><div class="mw-foot">${foot}</div>`;
  }
  function mwNewHtml(key) {
    const dk = mwDraft(key, "+"), t = cnEdit[dk] || "";
    return `<div class="mw-new"><div class="cn-ed mw-ta mw-in md" contenteditable="true" role="textbox" aria-multiline="true" aria-label="새 메모" data-ph="메모 남기기" ` +
      `data-empty="${!t}" data-cn-ta="${dk}">${t ? askMd(t) : ""}</div><button type="button" class="mw-send" data-mw-act="add" aria-label="메모 남기기" title="메모 남기기 (Ctrl+Enter)">${MW_SEND}</button></div>`;
  }
  // Draw the window for a key into el. The same key again (new data): only the list is drawn again, and a memo being edited keeps its box
  // (its words, caret and focus); the input below is never touched, and the list keeps where it was scrolled to.
  // o.ro: read only — no input (the 컨닝창 before the answer is open, 2026-10-11 사용자)
  function memoWinRender(el, key, o) {
    if (!el) return;
    if (typeof key !== "string" || !MW_KEY_OK.test(key)) { mwShown = null; el.innerHTML = ""; return; }
    mwShown = { el, key };
    if (mwDrag && mwDrag.on) return;              // (a pinned memo being dragged: drawn when it is dropped)
    const list = mwListHtml(key), root = el.querySelector ? el.querySelector(".mw") : null;
    const lock = String(mwHidden(key) || !!(o && o.ro));      // (no input either until the answer is open; it comes with the answer: drawn anew)
    if (root && root.dataset && root.dataset.mw === key && root.dataset.lock === lock && root.querySelector) {
      if (root._mwList === list) return;
      root._mwList = list;
      const sc = root.querySelector(".mw-scroll"), st = sc.scrollTop, ul = sc.querySelector(".mw-list"), keep = ul.querySelector(".mw-item.is-ed");
      const tmp = document.createElement("div");
      tmp.innerHTML = list;
      const nu = tmp.querySelector(".mw-list"), nk = keep ? [...nu.children].find(n => n.dataset.mwId === keep.dataset.mwId) : null;
      if (keep && nk && nk.classList.contains("is-ed")) {
        const kids = [...nu.children], at = kids.indexOf(nk);
        [...ul.children].forEach(n => { if (n !== keep) n.remove(); });
        kids.forEach((n, i) => { if (n !== nk) { if (i < at) ul.insertBefore(n, keep); else ul.appendChild(n); } });
      } else ul.replaceWith(nu);
      sc.querySelector(".mw-foot").replaceWith(tmp.querySelector(".mw-foot"));
      sc.scrollTop = st;
      return;
    }
    el.innerHTML = `<div class="mw" data-mw="${esc(key)}" data-lock="${lock}"><div class="mw-scroll">${list}</div>${lock === "true" ? "" : mwNewHtml(key)}</div>`;
    const r2 = el.querySelector ? el.querySelector(".mw") : null;
    if (r2) r2._mwList = list;
  }
  // Something on show changed (my memos, the others', a 하트, a pin, an answer opened): the window and the badge follow, once per turn.
  function mwChanged() {
    if (mwTimer) return;
    mwTimer = setTimeout(() => {
      mwTimer = 0;
      if (mwShown && mwShown.el.isConnected !== false) memoWinRender(mwShown.el, mwShown.key);
      if (typeof memoBadgeRefresh === "function") memoBadgeRefresh();
    }, 0);
  }

  /* ---- writing ---- */
  const mwNewId = () => (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).slice(0, 16);
  const mwMax = (key, mid) => (key.startsWith("q:") && !mid ? MEMO_MAX : CN_MAX);
  // Write one memo of mine (empty text deletes it). mid "": the first memo on the key (M / CN), else one more (MN).
  function mwPut(key, mid, text) {
    const t = String(text || "").trim().slice(0, mwMax(key, mid)), now = new Date().toISOString();
    if (!mid && key.startsWith("c:")) { cnPut(key.slice(2), t); return; }       // (51-notes.js: its name, its pictures, its time written)
    if (!mid) {
      const id = key.slice(2), b = M[id];
      if (!byId[id]) return;
      if (t) M[id] = { text: t, at: now, c: b ? b.c || b.at || now : now, local: true }; else delete M[id];
      saveMemoCache();
      queueMemo(id);
      cnImgDrop(b ? b.text : "", t);
      return;
    }
    const b = MN[mid];
    if (t) MN[mid] = { key, text: t, at: now, c: b ? b.c || b.at || now : now, local: true };
    else { mnGone[mid] = key; delete MN[mid]; }
    saveMnCache();
    queueMn(mid);
    cnImgDrop(b ? b.text : "", t);
  }
  // A new memo on a key: the first memo's place if it is free (an essay question's never: its old memo keeps it), else one more. Its id back.
  function mwAdd(key, text) {
    const t = String(text || "").trim();
    if (!t || !MW_KEY_OK.test(key)) return null;
    const q = key.startsWith("q:"), free = q ? !M[key.slice(2)] && !isEssayId(key.slice(2)) && !!byId[key.slice(2)] : !CN[key.slice(2)];
    const mid = free ? "" : mwNewId();
    mwPut(key, mid, t);
    return mid;
  }
  // 내 노트 / 문제 메모 asked for from elsewhere (51-notes.js cnAct · cnGo, 30-actions.js openMemo): the 메모창 on show takes it — its input
  // (a new memo), or the first memo's own box (edit)
  function mwFocus(key, mid) {
    if (!mwShown || mwShown.key !== key) return;
    if (mid !== "+" && mwMine(key).some(m => m.mid === mid)) { mwAct("edit", { mid }); return; }
    const ed = mwEl(`[data-cn-ta="${mwDraft(key, "+")}"]`);
    if (ed && ed.focus) { ed.focus({ preventScroll: true }); cnCaret(ed, 1e9); }
  }
  // pictures pasted into a draft but not in what was saved go (51-notes.js keeps them in cnImgFresh by the draft's key)
  function mwImgSettle(dk, saved) {
    const keep = new Set(cnImgKeys(saved || ""));
    if (cnImgUser()) (cnImgFresh[dk] || []).filter(k => !keep.has(k)).forEach(k => { fbApi.img.del(k); delete cnImgData[k]; });
    delete cnImgFresh[dk];
  }
  const mwEl = sel => (mwShown && mwShown.el.querySelector ? mwShown.el.querySelector(sel) : null);
  const mwRead = dk => { const ed = mwEl(`[data-cn-ta="${dk}"]`); return ed && ed.childNodes ? cnMdOf(ed) : cnEdit[dk] || ""; };
  function mwRedraw() { if (mwShown) { const r = mwEl(".mw"); if (r) r._mwList = null; memoWinRender(mwShown.el, mwShown.key); } }
  async function mwAct(act, d) {
    const key = mwShown && mwShown.key;
    if (!key) return;
    if (act === "add") {
      const dk = mwDraft(key, "+"), text = mwRead(dk).trim();
      if (!text) { const ed = mwEl(`[data-cn-ta="${dk}"]`); if (ed && ed.focus) ed.focus(); return; }
      delete cnEdit[dk];
      mwAdd(key, text);
      mwImgSettle(dk, text);
      const ed = mwEl(`[data-cn-ta="${dk}"]`);
      if (ed) { ed.innerHTML = ""; if (ed.dataset) ed.dataset.empty = "true"; if (ed.style) ed.style.height = ""; }
      mwRedraw();
      const sc = mwEl(".mw-scroll");
      if (sc) sc.scrollTop = 0;                    // (mine are on top: the new one is the first)
    } else if (act === "edit") {
      const x = mwMine(key).find(m => m.mid === d.mid);
      if (!x) return;
      const dk = mwDraft(key, x.mid);
      cnEdit[dk] = x.text;
      mwRedraw();
      const ed = mwEl(`[data-cn-ta="${dk}"]`);
      if (ed) { if (ed.focus) ed.focus({ preventScroll: true }); cnCaret(ed, 1e9); edFit(ed); }
    } else if (act === "save") {
      const x = mwMine(key).find(m => m.mid === d.mid), dk = mwDraft(key, d.mid);
      if (cnEdit[dk] === undefined) return;
      const text = mwRead(dk).trim();
      if (!text && x && !(await askYes({ title: "이 메모를 지울까요?", text: "글을 다 지우고 저장하면 메모가 없어져요.", yes: "지우기" }))) return;
      delete cnEdit[dk];
      if (x && text !== x.text.trim()) mwPut(key, x.mid, text);
      mwImgSettle(dk, text);
      mwRedraw();
    } else if (act === "cancel") {
      const dk = mwDraft(key, d.mid);
      if (cnEdit[dk] === undefined) return;
      delete cnEdit[dk];
      mwImgSettle(dk, (mwMine(key).find(m => m.mid === d.mid) || {}).text);
      mwRedraw();
    } else if (act === "like") SHARE.like(d.id);
    else if (act === "pin") mwPin(key, d.id);
  }
  // 고정: mine only (my account), the last pinned on top; pressed again it comes off
  function mwPin(key, id) {
    if (!id || !SHARE.on()) return;
    const ids = mwPins(key).filter(x => x !== id);
    if (!mwPins(key).includes(id)) ids.unshift(id);
    PINS[key] = { ids: ids.slice(0, 100), at: new Date().toISOString() };
    if (!ids.length) delete PINS[key];
    queuePin(key);
  }
  function mwPinOrder(key, ids) {
    const old = mwPins(key), now = ids.filter(id => old.includes(id)).concat(old.filter(id => !ids.includes(id)));
    if (now.join("|") === old.join("|")) return;
    PINS[key] = { ids: now, at: new Date().toISOString() };
    queuePin(key);
  }

  /* ---- 고정한 메모끼리 끌어서 순서 바꾸기: a mouse drags a pinned memo by its top line; a finger holds it a moment first ---- */
  let mwDrag = null;      // {li, id, x0, y0, top0, on, touch, timer}
  function mwDragStart(e) {
    const head = e.target && e.target.closest ? e.target.closest(".mw-item.is-pin > .mw-head") : null;
    if (!head || e.button > 0 || (e.target.closest && e.target.closest("button"))) return;
    const li = head.parentElement;
    mwDrag = { li, y0: e.clientY, x0: e.clientX, top0: li.getBoundingClientRect().top, on: false, touch: e.pointerType !== "mouse", timer: 0 };
    if (mwDrag.touch) mwDrag.timer = setTimeout(() => { if (mwDrag && !mwDrag.on) mwDragOn(); }, 350);
  }
  function mwDragOn() {
    mwDrag.on = true;
    mwDrag.li.classList.add("is-drag");
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* no buzz */ }
  }
  function mwDragMove(e) {
    const g = mwDrag;
    if (!g) return;
    const dy = e.clientY - g.y0, far = Math.abs(dy) + Math.abs(e.clientX - g.x0);
    if (!g.on) {
      if (g.touch) { if (far > 8) mwDragEnd(); return; }      // a finger that moves before the hold is a scroll
      if (far < 5) return;
      mwDragOn();
    }
    e.preventDefault();
    const li = g.li;
    li.style.transform = "";
    const pins = () => [...li.parentElement.children].filter(n => n.classList.contains("is-pin") && n !== li);
    const mid = n => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; };
    const y = g.top0 + dy + li.offsetHeight / 2;
    const before = pins().find(n => n.compareDocumentPosition(li) & 4 && y < mid(n));       // a pinned one above it that it passed
    const after = pins().reverse().find(n => li.compareDocumentPosition(n) & 4 && y > mid(n));
    if (before) li.parentElement.insertBefore(li, before);
    else if (after) li.parentElement.insertBefore(li, after.nextSibling);
    li.style.transform = `translateY(${g.top0 + dy - li.getBoundingClientRect().top}px)`;
  }
  function mwDragEnd() {
    const g = mwDrag;
    if (!g) return;
    mwDrag = null;
    clearTimeout(g.timer);
    if (!g.on) return;
    g.li.classList.remove("is-drag");
    g.li.style.transform = "";
    const ids = [...g.li.parentElement.children].filter(n => n.classList.contains("is-pin")).map(n => n.dataset.mwId);
    if (mwShown) mwPinOrder(mwShown.key, ids);
    mwRedraw();
  }

  /* ---- events: the window may sit anywhere (6영역, a phone's rows 1·2), so they are heard on the document ---- */
  if (typeof document.addEventListener === "function") {
    document.addEventListener("click", e => {
      const b = e.target && e.target.closest ? e.target.closest("[data-mw-act]") : null;
      if (b && b.dataset && (!mwShown || !mwShown.el.contains || mwShown.el.contains(b))) mwAct(b.dataset.mwAct, b.dataset);
    });
    // the input's draft (and the empty look of its box): kept while it has words, so a page refresh waits for it (84-fresh.js)
    document.addEventListener("input", e => {
      const ed = e.target && e.target.closest ? e.target.closest(".mw-in") : null;
      if (!ed || !ed.dataset) return;
      const dk = ed.dataset.cnTa, t = ed.childNodes ? cnMdOf(ed) : "";
      if (t) cnEdit[dk] = t; else delete cnEdit[dk];
      ed.dataset.empty = String(!t && !(ed.querySelector && ed.querySelector("img")));
    });
    document.addEventListener("keydown", e => {
      const ed = e.target && e.target.closest ? e.target.closest(".mw-ta") : null;
      if (!ed || e.isComposing) return;
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        const w = mwDkOf[ed.dataset.cnTa];
        if (w) mwAct(w.mid === "+" ? "add" : "save", { mid: w.mid });
      } else if (e.key === "Escape" && !ed.classList.contains("mw-in")) {
        const w = mwDkOf[ed.dataset.cnTa];
        if (w) { e.preventDefault(); mwAct("cancel", { mid: w.mid }); }
      }
    });
    document.addEventListener("pointerdown", mwDragStart);
    document.addEventListener("pointermove", mwDragMove, { passive: false });
    document.addEventListener("pointerup", mwDragEnd);
    document.addEventListener("pointercancel", mwDragEnd);
    document.addEventListener("touchmove", e => { if (mwDrag && mwDrag.on) e.preventDefault(); }, { passive: false });
    document.addEventListener("contextmenu", e => { if (mwDrag && e.target && e.target.closest && e.target.closest(".mw-item.is-pin")) e.preventDefault(); });
  }
