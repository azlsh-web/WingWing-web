import { crawl } from './crawl.js';
import { probe } from './probe.js';
import { buildJobs } from './plan.js';
import { buildTodo, dueAlerts, pruneNotified } from './todo.js';
import { HOST, HOME, TAB_MATCH } from './site.js';

const PARALLEL = 4; // 한꺼번에 수백 개를 걸면 학교 서버와 크롬이 버벅여서 4개씩
const AUTO_MIN = 30;
const NEED_LOGIN = '로그인 필요';

// 다운로드가 동시에 끝나면 저장 기록을 서로 덮어써서, 기록을 고치는 일은 한 줄로 세운다
let chain = Promise.resolve();
const serial = (fn) => (chain = chain.then(fn).catch((e) => console.error(e)));

const load = async () => {
  const s = await chrome.storage.local.get(['seen', 'queue', 'active', 'state', 'autoTerms', 'terms']);
  return {
    seen: s.seen || {},
    queue: s.queue || [],
    active: s.active || {},
    state: s.state || {},
    autoTerms: s.autoTerms,
    terms: s.terms || [],
  };
};
const setState = async (patch) => {
  const { state } = await load();
  await chrome.storage.local.set({ state: { ...state, ...patch } });
};

// 서비스 워커가 일하다 꺼졌으면 '하는 중' 표시가 남아 버튼이 잠긴다 — 깨어날 때마다 푼다
const ready = setState({ running: false, todoBusy: false, phase: '' });

// 로그인된 eclass 탭에서 func를 돌린다. 탭이 없으면 뒤에서 하나 열고 끝나면 닫는다.
async function inEclass(func, args) {
  let [tab] = await chrome.tabs.query({ url: TAB_MATCH });
  let opened = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: HOME, active: false });
    opened = true;
    await new Promise((ok) => {
      const f = (id, info) => {
        if (id === tab.id && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(f);
          ok();
        }
      };
      chrome.tabs.onUpdated.addListener(f);
    });
    tab = await chrome.tabs.get(tab.id);
  }
  try {
    // 로그인이 풀려 있으면 학교 로그인 화면(다른 주소)으로 넘어가 있어 eclass를 읽을 수 없다
    if (!(tab.url || '').startsWith(HOST)) return { needLogin: true };
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
    if (!r || !r.result) throw new Error('eclass 화면에서 읽지 못했습니다');
    return r.result;
  } finally {
    if (opened) chrome.tabs.remove(tab.id);
  }
}

// ── 알림 ──
// 알림 id에 누르면 열 주소를 담는다: "go|<주소>|<구분>"
const notify = (url, tag, title, message) =>
  chrome.notifications.create('go|' + url + '|' + tag, { type: 'basic', iconUrl: 'icon.png', title, message, priority: 2 });
chrome.notifications.onClicked.addListener((id) => {
  const url = id.split('|')[1];
  if (id.startsWith('go|') && url && url.startsWith(HOST)) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

// 로그인이 풀린 것을 알게 된 첫 번째 때만 알린다. 다시 로그인되면 초기화한다.
async function lostLogin(patch) {
  const { state } = await load();
  await setState({ ...patch, error: NEED_LOGIN, loginNotified: true });
  chrome.action.setBadgeBackgroundColor({ color: '#b45309' });
  chrome.action.setBadgeText({ text: '!' });
  if (!state.loginNotified) notify(HOME, 'login', 'eclass 로그인이 풀렸어요', '로그인하면 자료 받기와 할 일 확인이 다시 돌아갑니다. 눌러서 eclass 열기');
}
async function loggedIn() {
  const { state } = await load();
  if (!state.loginNotified && state.error !== NEED_LOGIN) return;
  await setState({ loginNotified: false, error: state.error === NEED_LOGIN ? '' : state.error });
  chrome.action.setBadgeText({ text: '' });
  await afterTodo();
}

// ── 학기 ──
async function refreshTerms() {
  const r = await inEclass(crawl, ['terms', [], HOST]);
  if (r.needLogin) {
    await lostLogin({});
    return null;
  }
  const s = await load();
  const patch = { terms: r.terms };
  // 처음에는 가장 최근 학기만 자동 확인
  if (!s.autoTerms && r.terms[0]) patch.autoTerms = [r.terms[0].id];
  await chrome.storage.local.set(patch);
  await setState({ error: '' });
  await loggedIn();
  return r.terms;
}

// ── 할 일 ──
// 읽은 재료(todoRaw)만 저장하고, 할 일 목록은 팝업과 여기서 그때그때 계산한다(마감까지 남은 날이 늘 맞게).
let todoRunning = false;
async function refreshTodo() {
  if (todoRunning) return;
  todoRunning = true;
  await ready;
  await setState({ todoBusy: true, todoError: '' });
  try {
    const s = await chrome.storage.local.get(['todoTerm', 'terms']);
    let termId = s.todoTerm || (s.terms && s.terms[0] && s.terms[0].id);
    if (!termId) {
      const terms = await refreshTerms();
      termId = terms && terms[0] && terms[0].id;
    }
    if (!termId) return;
    const r = await inEclass(crawl, ['todo', [termId], HOST]);
    if (r.needLogin) {
      await lostLogin({});
      return;
    }
    await loggedIn();
    await chrome.storage.local.set({ todoRaw: { termId, at: new Date().toISOString(), courses: r.courses } });
    await afterTodo();
  } catch (e) {
    await setState({ todoError: String(e.message || e) });
  } finally {
    todoRunning = false;
    await setState({ todoBusy: false });
  }
}

// 아이콘 숫자(마감 남은 미제출 수)를 맞추고, 마감 하루 전 알림을 띄운다
async function afterTodo() {
  const s = await chrome.storage.local.get(['todoRaw', 'acks', 'notified', 'state']);
  if (!s.todoRaw || (s.state && s.state.error === NEED_LOGIN)) return;
  const now = Date.now();
  const todo = buildTodo(s.todoRaw, s.acks || {}, now);
  chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });
  chrome.action.setBadgeText({ text: todo.soon.length ? String(todo.soon.length) : '' });
  const notified = pruneNotified(s.notified || {}, now);
  for (const a of dueAlerts(todo, now, notified)) {
    notify(a.link, a.mark, a.title, a.message);
    notified[a.mark] = true;
  }
  await chrome.storage.local.set({ notified });
}

// ── 자료 받기 ──
async function run(termIds) {
  await ready;
  const s = await load();
  if (s.state.running) return;
  await setState({ running: true, error: '', phase: '목록 읽는 중' });
  try {
    const r = await inEclass(crawl, ['items', termIds, HOST]);
    if (r.needLogin) {
      await lostLogin({ running: false, phase: '' });
      return;
    }
    await loggedIn();
    await serial(async () => {
      const cur = await load();
      // 받는 중인 것도 경로를 차지한 것으로 본다
      const taken = { ...cur.seen };
      for (const j of cur.queue.concat(Object.values(cur.active))) taken[j.key] = j.path;
      const { jobs, linkFiles } = buildJobs(r.items, taken);
      await chrome.storage.local.set({ queue: cur.queue.concat(jobs) });
      for (const lf of linkFiles) {
        // 링크 목록은 매번 새로 쓴다. BOM이 있어야 메모장이 한글을 바로 읽는다
        await chrome.downloads.download({
          url: 'data:text/plain;charset=utf-8,' + encodeURIComponent('\ufeff' + lf.text),
          filename: lf.path,
          conflictAction: 'overwrite',
          saveAs: false,
        });
      }
      await setState({
        running: false,
        phase: '',
        lastRun: new Date().toISOString(),
        lastFound: jobs.length,
        recorded: r.items.filter((i) => i.kind === '녹화강의').length,
      });
      await pumpNow();
    });
  } catch (e) {
    await setState({ running: false, phase: '', error: String(e.message || e) });
  }
}

// 대기열에서 PARALLEL개까지 내려받기를 건다. 하나 끝날 때마다 다시 부른다.
const pump = () => serial(pumpNow);
async function pumpNow() {
  const s = await load();
  const queue = s.queue.slice();
  const active = { ...s.active };
  while (Object.keys(active).length < PARALLEL && queue.length) {
    const job = queue.shift();
    try {
      const id = await chrome.downloads.download({
        url: job.url,
        filename: job.path,
        conflictAction: 'uniquify',
        saveAs: false,
      });
      active[id] = job;
    } catch (e) {
      const st = (await load()).state;
      await setState({ failed: (st.failed || 0) + 1, lastFail: job.path + ' — ' + e.message });
    }
  }
  await chrome.storage.local.set({ queue, active });
}

chrome.downloads.onChanged.addListener((d) => {
  if (!d.state || (d.state.current !== 'complete' && d.state.current !== 'interrupted')) return;
  serial(() => finish(d));
});
async function finish(d) {
  const s = await load();
  const job = s.active[d.id];
  if (!job) return;
  delete s.active[d.id];
  if (d.state.current === 'complete') {
    s.seen[job.key] = job.path;
    await chrome.storage.local.set({ seen: s.seen, active: s.active });
    await setState({ done: (s.state.done || 0) + 1 });
  } else {
    // 실패한 것은 seen에 넣지 않아서 다음 확인 때 다시 시도된다
    await chrome.storage.local.set({ active: s.active });
    const [item] = await chrome.downloads.search({ id: d.id });
    await setState({ failed: (s.state.failed || 0) + 1, lastFail: job.path + ' — ' + ((item && item.error) || '') });
  }
  await pumpNow();
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('auto', { periodInMinutes: AUTO_MIN });
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create('auto', { periodInMinutes: AUTO_MIN });
  pump();
});
// 30분마다: 할 일을 먼저 읽고, 이어서 새 자료를 받는다(eclass를 한 번에 하나씩만 읽는다)
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== 'auto') return;
  await refreshTodo();
  const s = await load();
  if (s.state.error !== NEED_LOGIN && s.autoTerms && s.autoTerms.length) run(s.autoTerms);
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type === 'terms') refreshTerms().then(reply, () => reply(null));
  else if (msg.type === 'run') {
    run(msg.termIds);
    reply(true);
  } else if (msg.type === 'auto') chrome.storage.local.set({ autoTerms: msg.termIds }).then(() => reply(true));
  else if (msg.type === 'open') {
    chrome.downloads.showDefaultFolder();
    reply(true);
  } else if (msg.type === 'todo') {
    refreshTodo();
    reply(true);
  } else if (msg.type === 'todoTerm') {
    chrome.storage.local.set({ todoTerm: msg.termId }).then(() => {
      refreshTodo();
      reply(true);
    });
  } else if (msg.type === 'ack') {
    // 공지 '확인': 누른 것을 기억한다
    chrome.storage.local.get('acks').then(async (s) => {
      await chrome.storage.local.set({ acks: { ...(s.acks || {}), ...msg.patch } });
      reply(true);
    });
  } else if (msg.type === 'probe') {
    inEclass(probe, [msg.termId, HOST]).then(reply, (e) => reply({ error: String(e.message || e) }));
  }
  return true;
});
