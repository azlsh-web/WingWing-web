// Firebase for the new site: Google sign-in, and each person's records, memos and marks in Firestore at users/<uid>/rec/<doc>.
// The page script (a classic script, so it runs first) waits on window.__fbReady; this module resolves it with a small API
// shaped like the store the page's record code is written against: db.collection(path).doc(id).set/delete, .onSnapshot(next, fail).
import { initializeApp } from "https://www.gstatic.com/firebasejs/@FB_VERSION@/firebase-app.js";
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from "https://www.gstatic.com/firebasejs/@FB_VERSION@/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, where, serverTimestamp, arrayUnion, arrayRemove, terminate, clearIndexedDbPersistence, writeBatch, getDocs } from "https://www.gstatic.com/firebasejs/@FB_VERSION@/firebase-firestore.js";

const app = initializeApp(/*@FB_CONFIG@*/);
const APPCHECK_KEY = /*@APPCHECK_KEY@*/;
let aiCache = null;
const auth = getAuth(app);
// Kept in this browser too, so writes made offline survive a closed tab and go up when the connection is back.
const store = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

// Error codes in the page's vocabulary: a refusal reads as not_granted (the page falls back to this browser), the rest as snake_case.
const codeOf = e => {
  const c = String((e && e.code) || "").replace(/^(firestore|auth)\//, "");
  if (c === "permission-denied" || c === "unauthenticated") return "not_granted";
  return c ? c.replace(/-/g, "_") : "upstream_error";
};
const fail = e => { const x = new Error((e && e.message) || "firebase error"); x.code = codeOf(e); return x; };

const memoId = (uid, key, mid) => uid + "__" + key + (mid ? "__" + mid : "");
// a query on the public copies, live; next(list, {fromCache})
function memoWatch(cond, next, onError) {
  return onSnapshot(query(collection(store, "memos"), cond), { includeMetadataChanges: true }, snap => {
    const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
    const ms = t => (t && t.toMillis ? t.toMillis() : 0);
    next(snap.docs.map(d => {
      const v = d.data({ serverTimestamps: "estimate" });
      return { id: d.id, uid: str(v.uid, 128), key: str(v.key, 50), mid: str(v.mid, 16), text: str(v.text, 8000), name: str(v.name, 80), photo: /^https:\/\//.test(v.photo) ? str(v.photo, 600) : "",
        at: ms(v.at), c: str(v.c, 40), likes: Array.isArray(v.likes) ? v.likes.filter(u => typeof u === "string").slice(0, 1000) : [], pending: d.metadata.hasPendingWrites };
    }), { fromCache: snap.metadata.fromCache });
  }, e => { if (onError) onError(fail(e)); });
}

const db = {
  collection(path) {
    return {
      doc(id) {
        const ref = doc(store, path, id);
        return {
          set: data => setDoc(ref, data).catch(e => { throw fail(e); }),
          delete: () => deleteDoc(ref).catch(e => { throw fail(e); })
        };
      },
      // Nothing is passed on until the server has answered once: a cache-only answer may be empty or stale, and the page
      // would take it for the account's whole contents. After that every change is passed on, cached or not.
      onSnapshot(next, onError) {
        let heard = false;
        return onSnapshot(collection(store, path), { includeMetadataChanges: true }, snap => {
          if (!snap.metadata.fromCache) heard = true;
          if (!heard) return;
          next({ docs: snap.docs.map(d => ({ id: d.id, exists: true, data: () => d.data() })), metadata: { fromCache: snap.metadata.fromCache } });
        }, e => { if (onError) onError(fail(e)); });
      }
    };
  }
};

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });
const watchers = [];
let firstUser;
const userReady = new Promise(r => { firstUser = r; });
onAuthStateChanged(auth, u => {
  firstUser(u);
  watchers.forEach(f => { try { f(u); } catch (e) { /* a page bug must not stop the others */ } });
});
getRedirectResult(auth).catch(() => { /* a redirect sign-in that failed: the sign-in button is still there */ });

const api = {
  db,
  userReady,                         // the first sign-in state: a user or null
  onUser(f) { watchers.push(f); },   // every later change
  // Call straight from the click (the popup needs the gesture). Falls back to a full-page redirect where popups can't open.
  async login() {
    try { await signInWithPopup(auth, provider); return "ok"; }
    catch (e) {
      const c = String((e && e.code) || "");
      if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request" || c === "auth/user-cancelled") return "cancelled";
      if (c === "auth/popup-blocked" || c === "auth/operation-not-supported-in-this-environment") { await signInWithRedirect(auth, provider); return "redirect"; }
      throw fail(e);
    }
  },
  // 같이 공부 중: presence/<uid> = {name, photo, where, pg, bx, at, …}; "at" is the server's clock, so phones with a wrong clock still line up.
  presence: {
    set: (uid, data) => setDoc(doc(store, "presence", uid), { ...data, at: serverTimestamp() }).catch(e => { throw fail(e); }),
    clear: uid => deleteDoc(doc(store, "presence", uid)).catch(() => { /* it fades out on its own */ }),
    watch(next, onError) {
      return onSnapshot(collection(store, "presence"), snap => {
        next(snap.docs.map(d => {
          const v = d.data({ serverTimestamps: "estimate" });
          const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
          return { id: d.id, name: str(v.name, 80), photo: str(v.photo, 600), where: str(v.where, 120), at: v.at && v.at.toMillis ? v.at.toMillis() : 0,
            q: str(v.q, 80), pick: str(v.pick, 2), tried: str(v.tried, 10), res: v.res === "ok" || v.res === "no" ? v.res : "", with: str(v.with, 128),
            pg: str(v.pg, 80), bx: str(v.bx, 60), ans: str(v.ans, 300), since: typeof v.since === "number" ? v.since : 0, ids: str(v.ids, 6000), ri: typeof v.ri === "number" ? v.ri : 0, rs: ["q", "mid", "done"].includes(v.rs) ? v.rs : "",
            // 같이 풀기 (2026-10-11): my 펫쌤, the 이모티콘 pressed last and when, whom I asked (초대) and when, my 도전's first grades
            skin: str(v.skin, 12), emo: ["thumbs", "smirk", "cry", "pout"].includes(v.emo) ? v.emo : "", emoAt: typeof v.emoAt === "number" ? v.emoAt : 0,
            inv: str(v.inv, 128), invAt: typeof v.invAt === "number" ? v.invAt : 0, got: str(v.got, 2000) };
        }));
      }, e => { if (onError) onError(fail(e)); });
    }
  },
  // 메모 공유: memos/<uid>__<key> = {uid, key, text, name, photo, at}: the memos and 내 노트 their owners chose to show (key "q:<question id>" or "c:<page key>");
  // the newest 600, live. next(list, {fromCache}): the page waits for one answer from the server before it takes a missing copy for a missing one.
  // 메모 이미지: memoimg/<uid>__<id> = {uid, data (a small data: URL, webp or jpeg), w, h, at}: anyone signed in reads one (a 친구 노트 shows it),
  // only its owner writes or takes it away.
  img: {
    put: (uid, id, v) => setDoc(doc(store, "memoimg", uid + "__" + id), { uid, data: v.data, w: v.w, h: v.h, at: serverTimestamp() }).catch(e => { throw fail(e); }),
    get: key => getDoc(doc(store, "memoimg", key)).then(s => (s.exists() ? s.data().data : null)).catch(e => { throw fail(e); }),
    del: key => deleteDoc(doc(store, "memoimg", key)).catch(() => { /* gone already */ })
  },
  // 메모창 (2026-10-11): a copy is memos/<uid>__<key> (the first memo on a key) or memos/<uid>__<key>__<mid> (each one more), with c (when it was
  // written) and likes (the uids that gave it a 하트). Read two ways only: my own copies (where uid ==), and everybody's on one key (where key ==).
  memos: {
    watchMine: (uid, next, onError) => memoWatch(where("uid", "==", uid), next, onError),
    watchKey: (key, next, onError) => memoWatch(where("key", "==", key), next, onError),
    // a public copy: the owner only (firestore.rules); "at" is the server's clock. A merge, so the likes it has stay.
    set: (uid, key, mid, data) => setDoc(doc(store, "memos", memoId(uid, key, mid)), { uid, key, ...(mid ? { mid } : {}), text: data.text, name: data.name, photo: data.photo, ...(data.c ? { c: data.c } : {}), at: serverTimestamp() }, { merge: true }).catch(e => { throw fail(e); }),
    remove: (uid, key, mid) => deleteDoc(doc(store, "memos", memoId(uid, key, mid))).catch(e => { throw fail(e); }),
    // 하트: my uid in (or out of) a copy's likes, nothing else
    like: (id, uid, on) => updateDoc(doc(store, "memos", id), { likes: on ? arrayUnion(uid) : arrayRemove(uid) }).catch(e => { throw fail(e); })
  },
  // 개념 box 고치기 (컴퓨터그래픽스, 2026-10-13 사용자): boxedit-<subject>/<box id> = {md, html, uid, by, name, at, base} — the box's text as an editor
  // left it (md: WingWing's 개념 md, html: what the page shows); anyone reads, only the editors write (firestore.rules). Every save is kept in …/hist/<auto id>.
  // A picture pasted there: boximg-<subject>/<key> = {uid, data (a small data: URL), w, h, at}.
  boxEdit: {
    watch(sid, next, onError) {
      return onSnapshot(collection(store, "boxedit-" + sid), snap => {
        const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
        next(snap.docs.map(d => {
          const v = d.data({ serverTimestamps: "estimate" });
          return { id: d.id, md: str(v.md, 60000), html: str(v.html, 200000), name: str(v.name, 80), by: str(v.by, 120), uid: str(v.uid, 128),
            at: v.at && v.at.toMillis ? v.at.toMillis() : 0, base: typeof v.base === "number" ? v.base : 0, pending: d.metadata.hasPendingWrites };
        }), { fromCache: snap.metadata.fromCache });
      }, e => { if (onError) onError(fail(e)); });
    },
    save(sid, id, v) {
      const b = writeBatch(store), at = serverTimestamp();
      const row = { md: v.md, html: v.html, uid: v.uid, by: v.by, name: v.name, base: v.base || 0, at };
      b.set(doc(store, "boxedit-" + sid, id), row);
      b.set(doc(collection(store, "boxedit-" + sid, id, "hist")), row);
      return b.commit().catch(e => { throw fail(e); });
    },
    hist: (sid, id) => getDocs(query(collection(store, "boxedit-" + sid, id, "hist"), orderBy("at", "desc"), limit(40))).then(s => s.docs.map(d => {
      const v = d.data();
      return { md: typeof v.md === "string" ? v.md : "", name: typeof v.name === "string" ? v.name : "", at: v.at && v.at.toMillis ? v.at.toMillis() : 0 };
    })).catch(e => { throw fail(e); }),
    imgPut: (sid, uid, key, v) => setDoc(doc(store, "boximg-" + sid, key), { uid, data: v.data, w: v.w, h: v.h, at: serverTimestamp() }).catch(e => { throw fail(e); }),
    imgGet: (sid, key) => getDoc(doc(store, "boximg-" + sid, key)).then(s => (s.exists() ? s.data().data : null)).catch(e => { throw fail(e); })
  },
  // 문제창의 답 (컴그학습공동체, 2026-10-14 사용자): ans-<subject>/<uid>__<question id> = {uid, qid, text, name, photo, at} — 로그인한 사람은 모두 읽고,
  // 각자 자기 답만 쓰고 지운다(firestore.rules). 내 답을 내야 다른 사람 답과 AI 답이 보인다(app/86-cgl.js).
  answers: {
    watch(sid, next, onError) {
      return onSnapshot(collection(store, "ans-" + sid), snap => {
        const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "");
        next(snap.docs.map(d => {
          const v = d.data({ serverTimestamps: "estimate" });
          return { id: d.id, uid: str(v.uid, 128), qid: str(v.qid, 60), text: str(v.text, 4000), name: str(v.name, 80), photo: /^https:\/\//.test(v.photo) ? str(v.photo, 600) : "",
            at: v.at && v.at.toMillis ? v.at.toMillis() : 0, pending: d.metadata.hasPendingWrites };
        }));
      }, e => { if (onError) onError(fail(e)); });
    },
    set: (sid, uid, qid, v) => setDoc(doc(store, "ans-" + sid, uid + "__" + qid), { uid, qid, text: v.text, name: v.name, photo: v.photo, at: serverTimestamp() }).catch(e => { throw fail(e); }),
    del: (sid, uid, qid) => deleteDoc(doc(store, "ans-" + sid, uid + "__" + qid)).catch(e => { throw fail(e); })
  },
  // Shared Gemini (Firebase AI Logic): the owner's quota, no key in the page. Requests carry an App Check token (reCAPTCHA v3), so only
  // this site can use it. Loaded on first use; `ready` says whether a site key was configured at all.
  ai: {
    ready: !!APPCHECK_KEY,
    async stream(model, system, contents, gen, onText) {
      if (!APPCHECK_KEY) throw Object.assign(new Error("no app check key"), { aiKind: "off" });
      if (!aiCache) {
        aiCache = (async () => {
          const [ac, ail] = await Promise.all([import("https://www.gstatic.com/firebasejs/@FB_VERSION@/firebase-app-check.js"), import("https://www.gstatic.com/firebasejs/@FB_VERSION@/firebase-ai.js")]);
          ac.initializeAppCheck(app, { provider: new ac.ReCaptchaEnterpriseProvider(APPCHECK_KEY), isTokenAutoRefreshEnabled: true });
          return { ail, ai: ail.getAI(app, { backend: new ail.GoogleAIBackend() }) };
        })();
      }
      let lib;
      try { lib = await aiCache; } catch (e) { aiCache = null; throw Object.assign(e, { aiKind: "net" }); }
      const m = lib.ail.getGenerativeModel(lib.ai, { model, systemInstruction: system, generationConfig: gen });
      const res = await m.generateContentStream({ contents });
      let n = 0;
      try { for await (const c of res.stream) { const t = c.text(); if (t) { n += t.length; onText(t); } } }
      catch (e) { if (n) return { finish: "CUT" }; throw e; }
      let finish = "";
      try { const r = await res.response; finish = (r.candidates && r.candidates[0] && r.candidates[0].finishReason) || ""; } catch (e) { /* the text already came */ }
      return { finish, n };
    }
  },
  // Signing out also drops this browser's copy of the account (someone else may use this device next).
  async logout() {
    await signOut(auth);
    try { await terminate(store); await clearIndexedDbPersistence(store); } catch (e) { /* another tab still holds it; it is the same account's data */ }
  }
};
if (typeof window.__fbResolve === "function") window.__fbResolve(api);
