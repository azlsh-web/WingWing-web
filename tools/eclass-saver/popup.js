import { buildTodo, ackPatch, when } from './todo.js';
import { HOME } from './site.js';

const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const STALE_MIN = 10; // 팝업을 열었을 때 이보다 오래된 할 일은 다시 읽는다
const NEWS_MAX = 15;

// ── 할 일 ──
// 한 줄: [제목 / 과목 · 마감] (누르면 eclass 그 화면) [버튼]
function itemRow(title, sub, href, button) {
  const row = el('div', 'item');
  const a = el('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noreferrer';
  a.title = title;
  a.append(el('div', 't', title), el('div', 'sub', sub));
  row.append(a);
  if (button) row.append(button);
  return row;
}
function group(cls, title, rows, headButton) {
  const g = el('section', 'group ' + cls);
  const head = el('div', 'head');
  head.append(el('h2', '', title));
  if (headButton) head.append(headButton);
  g.append(head, ...rows);
  return g;
}
const STATE_NOTE = { draft: ' · 쓰다 만 것 있음', unknown: ' · 제출 여부 확인 필요', submitted: ' · 제출함', done: ' · 채점됨' };

function drawTodo(s) {
  const box = $('todo');
  box.textContent = '';
  const st = s.state || {};
  const raw = s.todoRaw;
  const termId = s.todoTerm || (s.terms && s.terms[0] && s.terms[0].id);

  $('checked').textContent = st.todoBusy
    ? '확인 중…'
    : raw && raw.termId === termId
      ? '확인 ' + new Date(raw.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '';
  if (st.todoError) box.append(el('p', 'msg', '할 일을 읽지 못했어요: ' + st.todoError));
  if (!raw || raw.termId !== termId) {
    if (!st.todoBusy && st.error !== '로그인 필요') box.append(el('p', 'empty', '아직 읽은 것이 없어요. ↻ 를 눌러 주세요.'));
    return;
  }

  const now = Date.now();
  const todo = buildTodo(raw, s.acks || {}, now);
  const line = (i) => itemRow(i.title, i.course + ' · ' + when(i.due, now) + (STATE_NOTE[i.state] || ''), i.link);

  if (todo.soon.length) box.append(group('soon', '안 낸 과제 · 마감 가까운 순 (' + todo.soon.length + ')', todo.soon.map(line)));
  if (todo.overdue.length) box.append(group('late', '마감 지났는데 안 낸 것 (' + todo.overdue.length + ')', todo.overdue.map(line)));
  if (todo.unsure.length) box.append(group('unsure', '확인 필요 · 냈는지 읽지 못함 (' + todo.unsure.length + ')', todo.unsure.map(line)));
  if (!todo.soon.length && !todo.overdue.length && !todo.unsure.length && !todo.blocked.columns.length) {
    box.append(el('p', 'empty', '안 낸 과제가 없어요.'));
  }

  if (todo.news.length) {
    const all = el('button', 'small', '모두 확인');
    all.type = 'button';
    all.addEventListener('click', () => send({ type: 'ack', patch: ackPatch(todo.news) }));
    const rows = todo.news.slice(0, NEWS_MAX).map((n) => {
      const ok = el('button', 'small', '확인');
      ok.type = 'button';
      ok.setAttribute('aria-label', n.title + ' 확인');
      ok.addEventListener('click', () => send({ type: 'ack', patch: ackPatch([n]) }));
      const day = n.stamp ? new Date(n.stamp).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) : '';
      return itemRow(n.title, n.course + ' · ' + day + (n.edited ? ' · 수정됨' : ''), n.link, ok);
    });
    if (todo.news.length > NEWS_MAX) rows.push(el('p', 'note', '외 ' + (todo.news.length - NEWS_MAX) + '개'));
    box.append(group('news', '새 공지 (' + todo.news.length + ')', rows, all));
  } else if (!todo.blocked.announcements.length) {
    box.append(el('p', 'empty', '새 공지가 없어요.'));
  }

  if (todo.done.length) {
    const d = el('details', 'inner');
    d.append(el('summary', '', '냈거나 채점된 것 ' + todo.done.length + '개 (대조용)'), ...todo.done.map(line));
    box.append(d);
  }

  // 읽지 못한 것은 "없다"고 하지 않고 따로 알린다
  const notes = [];
  if (todo.blocked.columns.length) notes.push('과제 마감을 읽지 못한 과목: ' + todo.blocked.columns.join(', '));
  if (todo.blocked.submit.length) notes.push('제출 여부를 읽지 못한 과목: ' + todo.blocked.submit.join(', '));
  if (todo.blocked.announcements.length) notes.push('공지를 읽지 못한 과목: ' + todo.blocked.announcements.join(', '));
  if (raw.courses.some((c) => c.fromCalendar)) notes.push('일부 과목은 성적 칸 대신 일정에서 마감을 읽었어요(앞뒤 55일만).');
  if (todo.noDue) notes.push('마감일이 적히지 않은 항목 ' + todo.noDue + '개는 뺐어요.');
  if (!raw.courses.length) notes.push('이 학기에 듣는 과목이 없어요.');
  for (const n of notes) box.append(el('p', 'note', n));
}

function drawTermSelect(s) {
  const sel = $('term');
  const terms = s.terms || [];
  const sig = terms.map((t) => t.id).join(',');
  if (sel.dataset.sig !== sig) {
    sel.textContent = '';
    for (const t of terms) {
      const o = el('option', '', t.name);
      o.value = t.id;
      sel.append(o);
    }
    sel.dataset.sig = sig;
  }
  const cur = s.todoTerm || (terms[0] && terms[0].id);
  if (cur) sel.value = cur;
}

// ── 자료 받기 (예전 화면 그대로) ──
function drawFiles(s) {
  const terms = s.terms || [];
  const auto = new Set(s.autoTerms || []);
  const body = $('terms').querySelector('tbody');
  if (!body.dataset.drawn || body.dataset.drawn !== String(terms.length)) {
    body.textContent = '';
    for (const t of terms) {
      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td><input type="checkbox" class="pick"></td><td><div class="name"></div><div class="sub"></div></td><td><input type="checkbox" class="auto"></td>';
      tr.querySelector('.pick').value = t.id;
      tr.querySelector('.pick').setAttribute('aria-label', t.name + ' 받기');
      tr.querySelector('.auto').value = t.id;
      tr.querySelector('.auto').checked = auto.has(t.id);
      tr.querySelector('.auto').setAttribute('aria-label', t.name + ' 자동 확인');
      tr.querySelector('.name').textContent = t.name;
      tr.querySelector('.sub').textContent = t.courses.length + '과목 · ' + t.courses.slice(0, 3).join(', ') + (t.courses.length > 3 ? ' …' : '');
      body.appendChild(tr);
    }
    body.dataset.drawn = String(terms.length);
  }
  const st = s.state || {};
  const waiting = (s.queue || []).length + Object.keys(s.active || {}).length;
  const lines = [];
  if (st.phase) lines.push(st.phase);
  if (waiting) lines.push('받는 중 ' + waiting + '개 남음');
  lines.push('받은 파일 ' + Object.keys(s.seen || {}).length + '개' + (st.failed ? ' · 실패 ' + st.failed : ''));
  if (st.lastRun) lines.push('마지막 확인 ' + new Date(st.lastRun).toLocaleString('ko-KR'));
  if (st.recorded) lines.push('녹화 강의 ' + st.recorded + '개는 아직 받지 않음');
  if (st.lastFail && st.failed) lines.push('최근 실패: ' + st.lastFail);
  $('status').textContent = lines.join('\n');
  $('run').disabled = !!st.running;
}

async function draw() {
  const s = await chrome.storage.local.get(['terms', 'autoTerms', 'state', 'queue', 'active', 'seen', 'todoRaw', 'todoTerm', 'acks']);
  const st = s.state || {};
  const needLogin = st.error === '로그인 필요';
  $('login').hidden = !needLogin;
  $('msg').hidden = !st.error || needLogin;
  $('msg').textContent = st.error || '';
  $('refresh').disabled = !!st.todoBusy;
  drawTermSelect(s);
  drawTodo(s);
  drawFiles(s);
  return s;
}

$('refresh').addEventListener('click', () => send({ type: 'todo' }));
$('goLogin').addEventListener('click', () => chrome.tabs.create({ url: HOME }));
$('term').addEventListener('change', (e) => send({ type: 'todoTerm', termId: e.target.value }));

$('reload').addEventListener('click', async () => {
  $('status').textContent = '학기 목록 읽는 중…';
  await send({ type: 'terms' });
  draw();
});
$('run').addEventListener('click', () => {
  const ids = [...document.querySelectorAll('.pick:checked')].map((x) => x.value);
  if (!ids.length) {
    $('status').textContent = '받을 학기를 골라 주세요.';
    return;
  }
  send({ type: 'run', termIds: ids });
  setTimeout(draw, 300);
});
$('terms').addEventListener('change', (e) => {
  if (!e.target.classList.contains('auto')) return;
  send({ type: 'auto', termIds: [...document.querySelectorAll('.auto:checked')].map((x) => x.value) });
});
$('open').addEventListener('click', () => send({ type: 'open' }));

// ── 진단 ──
let probeText = '';
const codesText = (codes) =>
  Object.entries(codes)
    .map(([c, n]) => (c === '0' ? '연결 실패' : c) + (n > 1 ? '×' + n : ''))
    .join(' ');
function probeResult(r) {
  if (!r.tried) return '안 물어봄';
  if (r.open === r.tried) return r.tried > 1 ? '열림 ' + r.open + '/' + r.tried : '열림';
  if (!r.open) return '막힘 (' + codesText(r.codes) + ')';
  return '일부 열림 ' + r.open + '/' + r.tried + ' (' + codesText(r.codes) + ')';
}
$('probe').addEventListener('click', async () => {
  const termId = $('term').value;
  if (!termId) {
    $('probeMsg').textContent = '학기 목록이 없어요. eclass에 로그인한 뒤 ↻ 를 눌러 주세요.';
    return;
  }
  $('probe').disabled = true;
  $('probeMsg').textContent = '알아보는 중… (과목 수에 따라 10~30초)';
  const r = await send({ type: 'probe', termId });
  $('probe').disabled = false;
  const body = $('probeTable').querySelector('tbody');
  body.textContent = '';
  if (!r || r.error || (r.needLogin && !(r.rows || []).length)) {
    $('probeMsg').textContent = r && r.error ? '진단하지 못했어요: ' + r.error : 'eclass에 로그인한 뒤 다시 눌러 주세요.';
    $('probeTable').hidden = true;
    $('copy').hidden = true;
    return;
  }
  const lines = ['eclass 진단 · ' + new Date().toLocaleString('ko-KR') + ' · 과목 ' + (r.courses || 0) + '개'];
  for (const row of r.rows) {
    const tr = document.createElement('tr');
    const name = el('td');
    name.append(el('div', '', row.name), el('div', 'sub', row.path));
    const count = row.open ? row.count + (row.more ? '+' : '') + '개' : '';
    tr.append(name, el('td', '', probeResult(row)), el('td', '', count));
    body.append(tr);
    lines.push([row.name.trim(), probeResult(row), count || '-', row.path, '칸: ' + (row.keys.join(', ') || '-')].join(' | '));
  }
  probeText = lines.join('\n');
  $('probeMsg').textContent = r.needLogin ? '로그인이 풀려 있어요.' : r.courses ? '' : '이 학기에 과목이 없어 과목별 주소는 물어보지 못했어요. 다른 학기를 골라 보세요.';
  $('probeTable').hidden = false;
  $('copy').hidden = false;
});
$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(probeText);
  $('probeMsg').textContent = '표를 복사했어요. Claude 대화창에 붙여 넣어 주세요.';
});

chrome.storage.onChanged.addListener(draw);

(async () => {
  const { terms } = await chrome.storage.local.get('terms');
  if (!terms || !terms.length) await send({ type: 'terms' });
  const s = await draw();
  // 열 때마다 묵은 할 일이면 다시 읽는다
  const old = !s.todoRaw || Date.now() - Date.parse(s.todoRaw.at) > STALE_MIN * 60 * 1000;
  if (old && !(s.state || {}).todoBusy) send({ type: 'todo' });
})();
