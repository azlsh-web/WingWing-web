import { crawl } from './crawl.js';
import { buildJobs } from './plan.js';

const ECLASS = 'https://eclass2.ajou.ac.kr/ultra/course';
const PARALLEL = 4; // 한꺼번에 수백 개를 걸면 학교 서버와 크롬이 버벅여서 4개씩
const AUTO_MIN = 30;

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

// 로그인된 eclass 탭에서 crawl을 돌린다. 탭이 없으면 뒤에서 하나 열고 끝나면 닫는다.
async function inEclass(mode, termIds) {
  let [tab] = await chrome.tabs.query({ url: 'https://eclass2.ajou.ac.kr/*' });
  let opened = false;
  if (!tab) {
    tab = await chrome.tabs.create({ url: ECLASS, active: false });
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
  }
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: crawl, args: [mode, termIds] });
    return r.result;
  } finally {
    if (opened) chrome.tabs.remove(tab.id);
  }
}

async function refreshTerms() {
  const r = await inEclass('terms', []);
  if (r.needLogin) {
    await setState({ error: '로그인 필요' });
    return null;
  }
  const s = await load();
  const patch = { terms: r.terms };
  // 처음에는 가장 최근 학기만 자동 확인
  if (!s.autoTerms && r.terms[0]) patch.autoTerms = [r.terms[0].id];
  await chrome.storage.local.set(patch);
  await setState({ error: '' });
  return r.terms;
}

async function run(termIds) {
  const s = await load();
  if (s.state.running) return;
  await setState({ running: true, error: '', phase: '목록 읽는 중' });
  try {
    const r = await inEclass('items', termIds);
    if (r.needLogin) {
      await setState({ running: false, error: '로그인 필요', phase: '' });
      return;
    }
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
          url: 'data:text/plain;charset=utf-8,' + encodeURIComponent('﻿' + lf.text),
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
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== 'auto') return;
  const s = await load();
  if (s.autoTerms && s.autoTerms.length) run(s.autoTerms);
});

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type === 'terms') refreshTerms().then(reply);
  else if (msg.type === 'run') {
    run(msg.termIds);
    reply(true);
  } else if (msg.type === 'auto') chrome.storage.local.set({ autoTerms: msg.termIds }).then(() => reply(true));
  else if (msg.type === 'open') {
    chrome.downloads.showDefaultFolder();
    reply(true);
  }
  return true;
});
