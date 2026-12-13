  /* ---------------- where records are kept (Firebase site): Google sign-in, Firestore users/<uid>/rec ---------------- */
  // fb/boot.mjs loads Firebase as a module and hands over a small API through window.__fbReady (see build.js).
  // 로그인 없이 둘러보기 (비회원) is that same local mode with the sign-in screen out of the way; the first sign-in carries its records up the same way.
  const OWNER_KEY = "bio-midterm-workbook-owner-v1";      // whose account this browser's copy mirrors
  const TIP_KEY = "bio-midterm-workbook-hometip-v1";       // the sign-in / 홈 화면에 추가 note, shown once per device
  const GUEST_KEY = "bio-midterm-workbook-guest-v1";       // "1": 로그인 없이 둘러보기 was chosen in this browser; the sign-in screen stays away until someone signs in
  const inapp = (window.INAPP && window.INAPP.kind) || null;
  const hadUi = !!loadJSON(UI_KEY);
  const wasIn = !!loadJSON(OWNER_KEY);        // signed in here before: no "checking" screen while the sign-in state loads
  let guest = false;
  try { guest = localStorage.getItem(GUEST_KEY) === "1"; } catch (e) { guest = false; }
  let gateAsk = false;        // the sign-in screen shows what 로그인 없이 둘러보기 means, with its 비회원으로 시작 button
  const localText = () => (guest ? "비회원 · 이 브라우저에만 저장돼요" : "이 브라우저에만 저장돼요 · 로그인하면 어느 기기에서든 이어서 풀 수 있어요");
  T.local = localText();
  let fbApi = null, fbUser = null, bootDone = false, leaving = false, signingIn = false;
  const fbBoot = Promise.resolve(window.__fbReady || null).then(api => { fbApi = api; if (api) { api.onUser(onUser); setSync(); } return api; }, () => null);

  const STORE = {
    batch: 40,
    async connect() {
      const api = await Promise.race([fbBoot, sleep(12000).then(() => null)]);
      const u = api ? await Promise.race([api.userReady, sleep(12000).then(() => null)]) : null;
      bootDone = true;
      return u ? enter(u) : null;
    },
    syncExtra() {
      if (mode === "local") return ` <button type="button" class="fb-login" data-fb="login"${signingIn ? " disabled" : ""}>${signingIn ? "로그인 중…" : "Google로 로그인"}</button>`;
      if (mode === "db" && fbUser) return ` <span class="fb-who">· ${esc(fbUser.name || "내")} 계정</span> <button type="button" data-fb="logout">로그아웃</button>`;
      return "";
    },
    afterSync() {
      gateSync();
      renderWho();          // the save line lives at the bottom of 설정; its state is a dot on the profile button
      if (mode === "db" && fbUser && !peersUnsub) startPresence();
      if (mode === "db" && fbUser && !memosUnsub) startMemos();
      shareCheck();
    }
  };

  // 비회원: this browser keeps the records (local mode) and the sign-in screen stays away. A guest has no OWNER_KEY, so the first
  // sign-in (enter) keeps this browser's copy and the first snapshot sends up whatever is newer than the account's.
  function setGuest(on) {
    guest = on;
    try { if (on) localStorage.setItem(GUEST_KEY, "1"); else localStorage.removeItem(GUEST_KEY); } catch (e) { /* this visit only */ }
    T.local = localText();
  }
  function startGuest() {
    setGuest(true);
    setSync();            // the save line says 비회원 and the sign-in screen goes (gateSync)
  }

  // Signed in: this browser's copy now mirrors that account. A copy left by someone else's account is set aside first
  // (theirs is safe in their account); a guest's copy (no owner yet) stays.
  function enter(u) {
    fbUser = { uid: u.uid, name: u.displayName || "", photo: u.photoURL || "" };
    setGuest(false);
    const owner = loadJSON(OWNER_KEY);
    if (owner && owner !== u.uid) {
      P = {}; M = {}; B = {}; K = {}; CN = {}; CKS = {}; MN = {}; PINS = {};
      saveJSON(CK_KEY, { v: 1, C: CKS }); saveMnCache();
      shareReset();
      attachAll(); saveCache(); saveMemoCache(); saveBmCache(); saveMarkCache(); saveCnCache(); renderAll();
    }
    saveJSON(OWNER_KEY, u.uid);
    return { db: fbApi.db, coll: "users/" + u.uid + "/rec" };
  }
  function onUser(u) {
    if (!bootDone || leaving) return;          // the first answer is connect()'s
    if (u && mode === "local") {
      const wasGuest = guest;
      useStore(enter(u));
      if (!loadJSON(TIP_KEY)) {
        saveJSON(TIP_KEY, 1);
        showNote("ok", `<b>✓ 로그인했어요.</b> 이제 ${esc(fbUser.name || "내")} 계정에 저장돼요.${wasGuest ? " 비회원일 때 푼 기록도 계정에 올라가요." : ""} 브라우저 기록을 지우거나 다른 기기에서 열어도 로그인만 하면 이어서 풀 수 있어요.${homeTip()}`);
      }
    } else if (!u && mode === "db") location.reload();     // signed out in another tab
  }

  function login() {
    if (inapp) { showInapp(); return; }
    if (!fbApi) { showNote("err", "로그인 준비 중이에요. 잠깐 뒤에 다시 눌러 주세요."); return; }
    const p = fbApi.login();                   // straight from the click: the popup needs it
    signingIn = true;
    setSync();
    p.then(() => { signingIn = false; setSync(); }, e => {
      signingIn = false;
      setSync();
      showNote("err", `로그인하지 못했어요${e && e.code ? ` (${esc(e.code)})` : ""}. 다시 눌러 주세요.`);
    });
  }
  async function logout() {
    if (want.size || working || Object.keys(failed).length) { showNote("err", "아직 저장 중이에요. 맨 위가 ‘저장됨’으로 바뀐 뒤에 로그아웃해 주세요."); return; }
    if (!(await askYes({ title: "로그아웃할까요?", text: "기록은 계정에 그대로 있어요. 이 기기 화면에서만 사라지고, 다시 로그인하면 돌아와요.", yes: "로그아웃" }))) return;
    leaving = true;
    await stopPresence();
    stopMemos();
    if (unsub) { try { unsub(); } catch (e) { /* already closed */ } unsub = null; }
    mode = "local";
    clearTimeout(cacheTimer); clearTimeout(memoTimer); clearTimeout(bmTimer); clearTimeout(markTimer); clearTimeout(ckTimer); clearTimeout(cnTimer); clearTimeout(mnTimer);
    // this browser's copy of the account goes (the next person gets a clean start: 비회원 begins empty too), and 비회원 is off so the sign-in screen shows again
    [CACHE_KEY, MEMO_KEY, BM_KEY, CN_KEY, MN_KEY, MARK_KEY, CK_KEY, OWNER_KEY, GUEST_KEY, SHARE_KEY].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } });
    try { await fbApi.logout(); } catch (e) { /* reloading signs the page out anyway */ }
    location.reload();
  }

  /* the note under the title: signing in, opened inside an app */
  function showNote(kind, html) {
    const el = $("fbNote");
    el.className = "fb-note" + (kind ? " " + kind : "");
    el.innerHTML = `<p>${html}</p><button type="button" class="guide-x" data-fb="close" aria-label="안내 닫기">×</button>`;
    el.hidden = false;
  }
  const ua = String((typeof navigator !== "undefined" && navigator.userAgent) || "");
  function homeTip() {
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "<small>사파리 아래쪽 <b>공유 버튼(□↑) → 홈 화면에 추가</b>를 해 두면 다음부터 카톡 없이 바로 열려요.</small>";
    if (/Android/.test(ua)) return "<small>크롬 오른쪽 위 <b>⋮ → 홈 화면에 추가</b>를 해 두면 다음부터 카톡 없이 바로 열려요.</small>";
    return "<small>이 주소를 즐겨찾기에 추가해 두면 다음부터 바로 열려요.</small>";
  }
  // KakaoTalk hands a page to the phone's own browser through this address (inapp.js does it on load; the sign-in screen offers it as a button too).
  const kakaoOut = () => "kakaotalk://web/openExternal?url=" + encodeURIComponent(String((typeof location !== "undefined" && location.href) || ""));
  function showInapp() {
    if (inapp === "kakao") showNote("err", `카카오톡 안에서는 Google 로그인이 안 돼요. <a class="btn btn-primary btn-sm" href="${esc(kakaoOut())}">크롬·사파리에서 열기</a>`);
    else showNote("err", `이 앱 안에서는 Google 로그인이 안 돼요. 메뉴(⋮ 또는 공유)에서 <b>다른 브라우저로 열기</b>(크롬·사파리)를 눌러 주세요. <button type="button" class="btn btn-ghost btn-sm" data-fb="copy">주소 복사</button>`);
  }
  function copyHere(b) {
    const url = String(location.href);
    // copying not allowed: the address in a box, already selected, to copy by hand (not prompt(): it freezes the page until answered)
    const ask = () => {
      showNote("err", `이 주소를 복사해서 크롬·사파리 주소창에 붙여 넣으세요. <input type="text" class="fb-url" readonly value="${esc(url)}" aria-label="이 페이지 주소">`);
      const i = $("fbNote").querySelector(".fb-url");
      if (i && typeof i.select === "function") { i.focus(); i.select(); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => { b.textContent = "복사했어요"; }, ask);
    else ask();
  }
  function onFbClick(e) {
    const b = e.target && e.target.closest ? e.target.closest("[data-fb]") : null;
    if (!b) return;
    const act = b.dataset.fb;
    if (act === "login") login();
    else if (act === "logout") logout();
    else if (act === "close") $("fbNote").hidden = true;
    else if (act === "copy") copyHere(b);
    else if (act === "reload") location.reload();
    else if (act === "guest" || act === "guest-no") { gateAsk = act === "guest"; gateSync(); gateFocus(); }
    else if (act === "guest-yes") startGuest();
  }

  /* the sign-in screen: the workbook opens once signed in, or once 로그인 없이 둘러보기 is chosen (a sign-in that's already known never sees it) */
  let gateNow = "";
  function gateSync() {
    if (mode === "db" || guest) { gateAsk = false; showGate(""); }
    else if (mode === "boot") showGate(wasIn ? "" : "checking");
    else showGate(gateAsk ? "guest-ask" : fbApi ? "login" : "error");
  }
  function showGate(state) {
    const gate = $("fbGate");
    const html = state ? gateHTML(state) : "";
    if (html === gateNow) return;
    gateNow = html;
    gate.innerHTML = html;
    gate.hidden = !state;
    const wrap = $("wrap");
    if (wrap) wrap.inert = !!state;
    ["pet"].forEach(id => { const el = $(id); if (el) el.inert = !!state; });          // the 펫쌤 panel sits outside #wrap
    if (document.documentElement && document.documentElement.style) document.documentElement.style.overflow = state ? "hidden" : "";
  }
  // The card changes under a click (to the cautions and back): keyboard focus moves to the new view's main button.
  function gateFocus() {
    const b = $("fbGate").querySelector(gateAsk ? '[data-fb="guest-yes"]' : ".gate-login");
    if (b && b.focus) b.focus();
  }
  // One card: the title, what the main button does, then 로그인 없이 둘러보기 under it. Pressing that shows the cautions (guest-ask) first.
  function gateHTML(state) {
    const head = `<div class="gate-card" role="dialog" aria-modal="true" aria-labelledby="gateTitle"><p class="eyebrow">생명과학 · 중간고사 · 전 개념</p>`;
    if (state === "guest-ask") return head + `<h1 class="gate-title" id="gateTitle">비회원으로 둘러보기</h1>` +
      `<ol class="gate-ask"><li>푼 기록·메모·형광펜이 <b>이 브라우저에만</b> 저장돼요. 브라우저 기록을 지우거나 다른 기기·다른 브라우저·시크릿 창에서 열면 보이지 않아요.</li>` +
      `<li>같이 공부 중, 메모 공유, 공용 Gemini는 <b>로그인해야</b> 쓸 수 있어요.</li>` +
      `<li>나중에 Google로 로그인하면 지금까지 이 브라우저에 쌓인 기록이 <b>내 계정으로 옮겨져요</b>.</li></ol>` +
      `<button type="button" class="gate-login" data-fb="guest-yes">비회원으로 시작</button>` +
      `<button type="button" class="link gate-guest" data-fb="guest-no">← 로그인할래요</button></div>`;
    let act;
    if (state === "checking") act = `<p class="gate-wait">로그인 확인 중…</p>`;
    else if (state === "error") act = `<p class="gate-err">로그인 서비스에 연결하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.</p>` +
      `<button type="button" class="gate-login" data-fb="reload">새로고침</button>`;
    else if (inapp === "kakao") act = `<p class="gate-app">카카오톡 안에서는 Google 로그인이 안 돼요.</p><a class="gate-login" href="${esc(kakaoOut())}">크롬·사파리에서 열기</a>`;
    else if (inapp) act = `<p class="gate-app">이 앱 안에서는 Google 로그인이 안 돼요. 메뉴(⋮ 또는 공유)에서 <b>다른 브라우저로 열기</b>(크롬·사파리)를 눌러 주세요.</p>` +
      `<div class="gate-acts"><button type="button" class="btn btn-ghost btn-sm" data-fb="copy">주소 복사</button></div>`;
    else {
      act = `<button type="button" class="gate-login" data-fb="login"${signingIn ? " disabled" : ""}>${signingIn ? "로그인 중…" : "Google로 로그인"}</button>`;
    }
    // Signed in here before (then signed out): just sign in again.
    return head + (loadJSON(TIP_KEY) ? `<h1 class="gate-title" id="gateTitle">다시 로그인해 주세요</h1>` : `<h1 class="gate-title" id="gateTitle">생명과학 중간 문제집</h1>`) +
      `<p class="gate-lead">로그인하면 어느 기기에서든 이어서 풀 수 있어요.</p>${act}` +
      (state === "checking" ? "" : `<button type="button" class="link gate-guest" data-fb="guest">로그인 없이 둘러보기</button>`) +
      `<ul class="gate-notes"><li>푼 기록, 메모, 형광펜이 내 Google 계정에 저장돼요. 브라우저 기록을 지워도, 다른 기기에서 열어도 그대로예요.</li>` +
      `<li>처음 한 번만 로그인하면 다음부터는 바로 열려요.</li><li>폰·노트북 모두 <b>같은 Google 계정</b>으로 로그인하세요.</li></ul></div>`;
  }
  $("sync").addEventListener("click", onFbClick);
  $("fbNote").addEventListener("click", onFbClick);
  $("fbGate").addEventListener("click", onFbClick);
  if (inapp) showInapp();

