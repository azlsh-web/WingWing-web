  /* ---------------- state ---------------- */
  let P = {};                 // progress by question id (mirrors the db collection)
  const draft = {};           // picked but not checked yet (this visit only)
  const revealed = {};        // answer revealed with "정답 보기" after a wrong check, by question id (this visit only)
  const ruledOut = {};        // earlier wrong picks of the current attempt, by question id: {option: true} (this visit only)
  const esShown = {};         // a 서술형 in 같이 풀기: everyone's answer is in and mine went to be graded, by question id (this visit only, 33-essay.js)
  const ES_MAX = 2000, ES_WHY_MAX = 400;      // a 서술형 answer I wrote, and the AI's reason for its grade: characters kept (33-essay.js)
  let M = {};                 // my memo per question id: {text, at, local?}; stored as "memo-<id>" docs beside the records
  let B = {};                 // my 책갈피 per question id: {at, local?}; stored as "bm-<id>" docs beside the records
  const memoEdit = {};        // memo text being typed, by question id (open editors only)
  let CN = {};                // my 내 노트 per page key (a page that is one box): {text, name, at, local?}; stored as "cn-<page key>" docs beside the records
  const cnEdit = {};          // 내 노트 text being typed, by page key (open editors only)
  const failed = {};          // records the store refused, kept so they can be re-sent
  const want = new Map();     // records waiting to be written, in order (memo docs use the MEMO_PREFIX key)
  let working = false;
  let mode = "boot";          // boot | db | local
  let syncErr = "";
  let liveLost = false;
  let serverSeen = false;     // the account's own answer has arrived (and what this browser held was sent up)
  let db = null;
  let unsub = null;
  let K = {};                 // my marks in the 정리 by doc id: {ch, segs: [{b, s, e, q, pre, suf}], hl, ul, note, at, local?}
  let KIDX = null;            // KR by root key ({key: [{id, seg}]}), built when a text is painted (50-marks.js)
  let KR = {};              // each mark's segments re-attached to the current notes (null where the text is gone)
  let backTo = null;          // what "개념 정리에서 보기" / "위치로" in the 오답노트 showed: {id} or {mark} (this visit only)
  // 도전: one question at a time. {ids, i, kind, from, unit, got: {id: "right"|"wrong"}, peeks: {id: n}, stash: {id: record},
  // praise: {id: {text, secs, end, stopped}} for questions right on the first check (41-praise.js), streak: how many of those in a row, done} (this visit only)
  let run = null;
  let railOpen = false;       // the 목차 panel unfolded on a phone (on a wide screen it is always there)
  let railCh = null;          // the chapter the page was last in (coming to another one some other way opens it in the 목차)
  let statKey = null;         // the row (chapter, 절 or unit) whose four numbers (푼·맞힌·틀린·표시 안 한 오답) are unfolded under it in the 목차
  let secFold = {};           // rows in the 목차 I opened (true) or closed (false) myself: chapters ("c:ch1"), 절, N.M.K; the rest: open only where I am
  // at: the box the page shows (one box at a time: its leaf key; none = the row's first box); side: what area 3 put in 6·9 beside it ("ex" · "pet" · "")
  const ui = { ch: CHAPTERS[0].id, view: "unit", units: {}, at: null, side: "" };

  function loadJSON(key) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function saveJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage blocked */ } }
  let cacheTimer = 0;
  function saveCache() { clearTimeout(cacheTimer); cacheTimer = setTimeout(() => saveJSON(CACHE_KEY, { v: 1, P }), 200); }
  function saveUi() { saveJSON(UI_KEY, ui); }
  let memoTimer = 0;
  function saveMemoCache() { clearTimeout(memoTimer); memoTimer = setTimeout(() => saveJSON(MEMO_KEY, { v: 1, M }), 200); }
  function cleanMemo(rec) {
    if (!rec || typeof rec !== "object" || typeof rec.text !== "string" || !rec.text.trim()) return null;
    const m = { text: rec.text.slice(0, MEMO_MAX), at: typeof rec.at === "string" ? rec.at : null };
    if (typeof rec.c === "string" && rec.c) m.c = rec.c.slice(0, 40);      // when it was first written (memos saved before 메모창 have none: their at stands for it)
    if (rec.local === true) m.local = true;
    return m;
  }
  let cnTimer = 0;
  function saveCnCache() { clearTimeout(cnTimer); cnTimer = setTimeout(() => saveJSON(CN_KEY, { v: 1, N: CN }), 200); }
  const cnKeyOk = k => typeof k === "string" && /^[\w:.-]{1,50}$/.test(k);
  function cleanCn(rec) {
    if (!rec || typeof rec !== "object" || typeof rec.text !== "string" || !rec.text.trim()) return null;
    const c = { text: rec.text.slice(0, CN_MAX), name: typeof rec.name === "string" ? rec.name.slice(0, 120) : "", at: typeof rec.at === "string" ? rec.at : null };
    if (typeof rec.c === "string" && rec.c) c.c = rec.c.slice(0, 40);
    if (rec.local === true) c.local = true;
    return c;
  }
  // 메모창: my memos past the first on a key (MN, by memo id) and the others' memos I pinned (PINS, by key: public copy ids, top first)
  let MN = {};
  let PINS = {};
  let mnTimer = 0;
  function saveMnCache() { clearTimeout(mnTimer); mnTimer = setTimeout(() => saveJSON(MN_KEY, { v: 1, N: MN }), 200); }
  const MW_KEY_OK = /^(q:[A-Za-z0-9_-]{1,30}|c:[A-Za-z0-9:._-]{1,40})$/;      // a memo's key (firestore.rules matches the same)
  const mnIdOk = id => typeof id === "string" && /^[a-z0-9]{1,16}$/.test(id);
  function cleanMn(rec) {
    if (!rec || typeof rec !== "object" || typeof rec.key !== "string" || !MW_KEY_OK.test(rec.key) || typeof rec.text !== "string" || !rec.text.trim()) return null;
    const at = typeof rec.at === "string" ? rec.at : null;
    const m = { key: rec.key, text: rec.text.slice(0, CN_MAX), at, c: typeof rec.c === "string" && rec.c ? rec.c.slice(0, 40) : at };
    if (rec.local === true) m.local = true;
    return m;
  }
  function cleanPin(rec) {
    if (!rec || typeof rec !== "object" || !Array.isArray(rec.ids)) return null;
    const ids = rec.ids.filter(x => typeof x === "string" && x.length <= 120).slice(0, 100);
    return { ids, at: typeof rec.at === "string" ? rec.at : null };
  }
  let bmTimer = 0;
  function saveBmCache() { clearTimeout(bmTimer); bmTimer = setTimeout(() => saveJSON(BM_KEY, { v: 1, B }), 200); }
  function cleanBm(rec) {
    if (!rec || typeof rec !== "object") return null;
    const b = { at: typeof rec.at === "string" ? rec.at : null };
    if (rec.local === true) b.local = true;
    return b;
  }
  let markTimer = 0;
  function saveMarkCache() { clearTimeout(markTimer); markTimer = setTimeout(() => saveJSON(MARK_KEY, { v: 1, K }), 200); }
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  function cleanMark(rec) {
    if (!rec || typeof rec !== "object" || !chById[rec.ch] || !Array.isArray(rec.segs)) return null;
    const segs = rec.segs.slice(0, 60).filter(s => s && typeof s.b === "string" && Number.isInteger(s.s) && Number.isInteger(s.e) && s.s >= 0 && s.e > s.s && typeof s.q === "string" && s.q)
      .map(s => ({ b: s.b.slice(0, 96), s: s.s, e: s.e, q: s.q.slice(0, 4000), pre: str(s.pre, 40), suf: str(s.suf, 40) }));
    const m = { ch: rec.ch, segs, hl: HL[rec.hl] ? rec.hl : null, ul: rec.ul === true || HL[rec.ul] ? rec.ul : false, note: str(rec.note, MARK_NOTE_MAX).trim(), at: typeof rec.at === "string" ? rec.at : null };
    if (!segs.length || !(m.hl || m.ul || m.note)) return null;
    if (HL[rec.nc]) m.nc = rec.nc;          // the memo's colour (ul is true or a colour; no nc = the old memo ink)
    if (rec.local === true) m.local = true;
    return m;
  }
  const markData = m => { const { local, ...rest } = m; return rest; };

  // Highlights are kept by block id + offsets + the words themselves. When the notes are re-imported and a block's text
  // moved, the words are looked up again (same block first, then anywhere in the chapter, preferring the same surroundings).
  function findQuote(text, b, seg, hint) {
    let best = null;
    if (!seg.q || typeof text !== "string") return null;
    for (let i = text.indexOf(seg.q); i >= 0; i = text.indexOf(seg.q, i + 1)) {
      const ctx = (seg.pre && text.slice(Math.max(0, i - seg.pre.length), i) === seg.pre ? 2 : 0) +
        (seg.suf && text.slice(i + seg.q.length, i + seg.q.length + seg.suf.length) === seg.suf ? 2 : 0);
      const score = ctx - Math.abs(i - hint) / 1e5;
      if (!best || score > best.score) best = { b, s: i, e: i + seg.q.length, score, ctx };
    }
    return best;
  }
  function attachSeg(ch, seg) {
    if (seg.b.includes(":")) return seg;      // a text that is not a Notion block (data-tx key kind:id:part): checked against the page text when drawn
    const texts = NOTES[ch] ? NOTES[ch].text : {};
    const t = texts[seg.b];
    if (typeof t === "string" && t.slice(seg.s, seg.e) === seg.q) return seg;
    if (typeof t === "string") { const r = findQuote(t, seg.b, seg, seg.s); if (r) return { ...seg, b: r.b, s: r.s, e: r.e }; }
    let best = null;
    Object.keys(texts).forEach(b => { const r = findQuote(texts[b], b, seg, 0); if (r && (!best || r.score > best.score)) best = r; });
    // elsewhere in the chapter only with matching surroundings, or for words long enough not to be a coincidence
    return best && (best.ctx >= 2 || seg.q.length >= 8) ? { ...seg, b: best.b, s: best.s, e: best.e } : null;
  }
  function attachAll() {
    rehomeMarks();          // a mark whose box was written again finds its words again (50-marks.js)
    KR = {};
    KIDX = null;
    Object.keys(K).forEach(id => { KR[id] = K[id].segs.map(s => attachSeg(K[id].ch, s)); });
  }
  const orphan = id => !KR[id] || KR[id].every(s => !s);
  // Block ids nest like paths (c3-0.1.2 sits inside c3-0.1), so a region is every block under its roots.
  const inRegion = (b, roots) => roots.some(r => b === r || b.startsWith(r + "."));
  function regionMarked(q) {
    const roots = q.rg || [];
    return roots.length > 0 && Object.keys(K).some(id => (KR[id] || []).some(s => s && inRegion(s.b, roots)));
  }

  function clean(rec) {
    if (!rec || typeof rec !== "object") return null;
    return {
      pick: Number.isInteger(rec.pick) ? rec.pick : null,
      ok: rec.ok === true ? true : rec.ok === false ? false : null,
      tries: Number.isFinite(rec.tries) ? rec.tries : 0,
      wrongs: Number.isFinite(rec.wrongs) ? rec.wrongs : 0,
      miss: Number.isInteger(rec.miss) ? rec.miss : null,     // the most recent wrong pick, kept after a later right answer
      at: typeof rec.at === "string" ? rec.at : null,
      notion: typeof rec.notion === "string" ? rec.notion : null,
      notionAt: typeof rec.notionAt === "string" ? rec.notionAt : null,
      rev: rec.rev === true,                   // right in the 오답노트's 복습: the ★'s rim turns yellow (a wrong check clears it)
      luck: rec.luck === true,                 // old 찍었어요 mark: luckToBookmark (60-store.js) turns it into a 책갈피 and clears it
      ...(cleanEs(rec.es) ? { es: cleanEs(rec.es) } : {}),      // a 서술형: the answer I wrote and the AI's grade of it (33-essay.js)
    };
  }
  // es = {t: my answer, v: "right" | "wrong" | "unsure", r: the AI's reason, at}
  function cleanEs(e) {
    if (!e || typeof e !== "object" || typeof e.t !== "string" || !["right", "wrong", "unsure"].includes(e.v)) return null;
    return { t: e.t.slice(0, ES_MAX), v: e.v, r: typeof e.r === "string" ? e.r.slice(0, ES_WHY_MAX) : "", at: typeof e.at === "string" ? e.at : null };
  }
  const blank = () => clean({});
  function statusOf(id) {
    const r = P[id];
    if (!r || !r.tries) return "new";
    if (r.ok === true) return "right";
    if (r.ok === false) return "wrong";
    return "retry";
  }
  const isChecked = id => { const r = P[id]; return !!r && r.pick !== null && (r.ok === true || r.ok === false); };
  const everWrong = id => !!(P[id] && P[id].wrongs > 0);
  // A wrong question is checked off once I mark its part of the 정리 (or, from before, ticked "내 노트에 체크했어요").
  const checkedOff = id => !!(P[id] && P[id].notion) || regionMarked(byId[id]);
  const needsMark = id => everWrong(id) && !checkedOff(id);
  // A wrong check keeps the answer hidden: pick again among the rest, or press "정답 보기".
  // (an essay question's answer is open once it is graded — right, wrong or 애매: pick 0 = 맞았어요, pick 1 = 틀렸어요, pick 2 with ok null = 애매
  // — the AI could not tell: not right, not wrong — counted as tried, like a question being retried, 33-essay.js)
  const isEssayId = id => !!(byId[id] && byId[id].essay);
  const esUnsure = id => isEssayId(id) && !!P[id] && P[id].pick === 2 && P[id].ok === null;
  const answerOpen = id => (isChecked(id) && (P[id].ok === true || !!revealed[id] || isEssayId(id))) || esUnsure(id);
  // 단답: 틀린 뒤 정답을 봤어도 답을 다시 써서 고칠 수 있다 (2026-10-23 사용자) — 맞히면 도전에서는 "고쳐서 맞힌 문제"
  const shRedo = id => !!(byId[id] && byId[id].short) && isChecked(id) && P[id].ok === false && !!revealed[id];
  const canPick = id => !isEssayId(id) && (!isChecked(id) || (P[id].ok === false && !revealed[id]) || shRedo(id));
  function misses(q) {
    const out = new Set();
    if (!isChecked(q.id)) return out;
    Object.keys(ruledOut[q.id] || {}).forEach(i => out.add(+i));
    if (P[q.id].ok === false) out.add(P[q.id].pick);
    out.delete(q.a);
    return out;
  }
  // Until the answer shows, a wrong pick's note gives only its first sentence (the later ones often name the answer).
  const missNote = (q, i) => answerOpen(q.id) ? q.w[i] : (q.wl && q.wl[i]) || q.w[i];

