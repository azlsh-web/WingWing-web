const $ = (id) => document.getElementById(id);
const send = (msg) => chrome.runtime.sendMessage(msg);

async function draw() {
  const s = await chrome.storage.local.get(['terms', 'autoTerms', 'state', 'queue', 'active', 'seen']);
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
  $('msg').hidden = !st.error;
  $('msg').textContent = st.error === '로그인 필요' ? 'eclass에 로그인한 뒤 다시 눌러 주세요.' : st.error || '';
  $('run').disabled = !!st.running;
}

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
chrome.storage.onChanged.addListener(draw);

(async () => {
  const { terms } = await chrome.storage.local.get('terms');
  if (!terms || !terms.length) await send({ type: 'terms' });
  draw();
})();
