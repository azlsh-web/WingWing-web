// 발표 화면 조작. 빌드 없이 파일 하나로 돌게 모듈·패키지를 쓰지 않는다.
(() => {
  'use strict';
  const API = 'https://wingwing-api.onrender.com';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const root = document.documentElement;
  const body = document.body;

  // 대본만 한 번에 보기: index.html?script (연습할 때 인쇄해도 된다)
  if (new URLSearchParams(location.search).has('script')) {
    body.classList.add('script');
    return;
  }
  root.classList.add('js');

  const slides = $$('.slide');
  const secs = slides.map((s) => Number(s.dataset.sec) || 30);
  const total = secs.reduce((a, b) => a + b, 0);
  const track = $('#track');
  track.innerHTML = secs.map((s) => `<i style="flex:${s}"></i>`).join('');
  const ticks = $$('i', track);
  const clock = $('#clock');
  const page = $('#page');
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  let cur = 0;
  let started = 0; // 첫 "다음"을 누를 때 시간을 잰다(표지에서 인사하는 동안은 세지 않음)
  let enteredAt = 0;

  function show(i) {
    cur = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, k) => s.classList.toggle('on', k === cur));
    ticks.forEach((t, k) => {
      t.classList.toggle('past', k < cur);
      t.classList.toggle('now', k === cur);
      t.classList.remove('late');
    });
    page.textContent = `${cur + 1} / ${slides.length}`;
    history.replaceState(null, '', `#${cur + 1}`);
    enteredAt = Date.now();
    onEnter(slides[cur]);
  }

  function go(d) {
    if (!started && d > 0) { started = Date.now(); body.classList.add('started'); }
    show(cur + d);
  }

  // 시간: 전체 시계 + 지금 장에 쓴 시간 막대(정한 시간을 넘으면 빨강)
  setInterval(() => {
    const el = started ? (Date.now() - started) / 1000 : 0;
    clock.textContent = `${fmt(el)} / ${fmt(total)}`;
    clock.classList.toggle('late', el > total);
    if (!started) return;
    const inSlide = (Date.now() - enteredAt) / 1000;
    const t = ticks[cur];
    t.style.setProperty('--fill', `${Math.min(100, (inSlide / secs[cur]) * 100)}%`);
    t.classList.toggle('late', inSlide > secs[cur]);
  }, 250);

  // 장에 들어올 때 할 일
  const trailer = $('#trailer');
  const pip = $('#pip');
  let demoTimer = 0;
  function onEnter(s) {
    if (trailer) {
      if (s.contains(trailer)) trailer.play().catch(() => {});
      else trailer.pause();
    }
    clearInterval(demoTimer);
    const count = $('#demo-count', s);
    if (count) {
      const end = Date.now() + Number(s.dataset.sec) * 1000;
      const tick = () => {
        const left = Math.round((end - Date.now()) / 1000);
        count.textContent = (left < 0 ? '-' : '') + fmt(Math.abs(left));
        count.classList.toggle('late', left < 0);
      };
      tick();
      demoTimer = setInterval(tick, 500);
      ping(); // 시연 직전에 서버를 한 번 더 깨운다
    }
  }

  // 키보드. 한글 자판으로 눌러도 되게 ㄴ(S) ㅐ(O) ㅂ(Q) ㅍ(V) ㄹ(F) ㄱ(R)도 받는다.
  const keyMap = { s: 'say', ㄴ: 'say', o: 'grid', ㅐ: 'grid', q: 'qa', ㅂ: 'qa', v: 'pip', ㅍ: 'pip', f: 'full', ㄹ: 'full', r: 'reset', ㄱ: 'reset' };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); go(1); return; }
    if (['ArrowLeft', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); go(-1); return; }
    if (k === 'Home') return show(0);
    if (k === 'End') return show(slides.length - 1);
    if (k === 'Escape') { body.classList.remove('grid'); $('#qa').hidden = true; return; }
    if (/^[1-9]$/.test(k)) return markStep(Number(k));
    switch (keyMap[k]) {
      case 'say': body.classList.toggle('show-say'); break;
      case 'grid': body.classList.toggle('grid'); break;
      case 'qa': $('#qa').hidden = !$('#qa').hidden; break;
      case 'pip': togglePip(); break;
      case 'full':
        if (document.fullscreenElement) document.exitFullscreen();
        else root.requestFullscreen().catch(() => {});
        break;
      case 'reset': started = 0; enteredAt = Date.now(); break;
    }
  });
  $('#prev').addEventListener('click', () => go(-1));
  $('#next').addEventListener('click', () => go(1));
  // 한눈에 보기에서 장을 누르면 그 장으로
  slides.forEach((s, k) => s.addEventListener('click', () => {
    if (body.classList.contains('grid')) { body.classList.remove('grid'); show(k); }
  }));
  document.addEventListener('fullscreenchange', () => body.classList.toggle('presenting', !!document.fullscreenElement));

  // 폰 모양으로 열기: 사이트가 다른 페이지 안에 끼워 넣기를 막아 둬서(X-Frame-Options: DENY)
  // 발표 화면 안에 넣지 못한다. 대신 폭 390 세로 창을 따로 띄운다. 사이트는 폭 760px 이하면 폰 배치로 바뀐다.
  $('#phone').addEventListener('click', () => {
    const w = 390;
    const h = Math.min(844, screen.availHeight - 60);
    const left = Math.max(0, screen.availWidth - w - 24);
    const win = window.open('https://wingwing-web.vercel.app/', 'wingwing-phone', `popup,width=${w},height=${h},left=${left},top=24`);
    if (!win) alert('팝업이 막혔어요. 주소창 오른쪽에서 이 페이지의 팝업을 허용해 주세요.');
  });

  // 시연 단계 표시: 숫자 키 = 지금 보여 주는 단계
  function markStep(n) {
    const steps = $$('#steps li');
    if (!slides[cur].contains($('#steps')) || n > steps.length) return;
    steps.forEach((li, k) => {
      li.classList.toggle('now', k === n - 1);
      li.classList.toggle('done', k < n - 1);
    });
  }

  // 근거: 5분 뒤 / 일주일 뒤. 막대 길이는 크기 비교만(논문 숫자를 그대로 옮기지 않았다).
  const EXP = {
    soon: { read: 82, test: 74, say: '바로 보면 다시 읽은 쪽이 조금 더 기억합니다.' },
    week: { read: 44, test: 78, say: '일주일 뒤에는 문제를 푼 쪽이 훨씬 더 기억합니다. 그런데 시험 전 자신감은 다시 읽은 쪽이 더 높았습니다.' },
  };
  function setWhen(w) {
    $$('#exp .when button').forEach((b) => b.classList.toggle('on', b.dataset.when === w));
    $('#exp .ebar[data-who="read"] i').style.setProperty('--w', `${EXP[w].read}%`);
    $('#exp .ebar[data-who="test"] i').style.setProperty('--w', `${EXP[w].test}%`);
    $('#exp-say').textContent = EXP[w].say;
  }
  $$('#exp .when button').forEach((b) => b.addEventListener('click', () => setWhen(b.dataset.when)));
  setWhen('soon');

  // 구조: 상자를 누르면 그 칸의 이유
  $$('#arch button').forEach((b) => b.addEventListener('click', () => {
    $$('#arch button').forEach((x) => x.classList.toggle('on', x === b));
    $('#why').textContent = b.dataset.why;
  }));

  // 트레일러: 영상 시간에 맞춰 오른쪽 목록을 밝히고, 목록을 누르면 그 장면으로
  const feats = $$('#feats li');
  if (trailer) {
    trailer.addEventListener('error', () => $('#noclip').classList.add('show'));
    trailer.addEventListener('loadeddata', () => $('#noclip').classList.remove('show'));
    trailer.addEventListener('timeupdate', () => {
      const t = trailer.currentTime;
      let now = 0;
      feats.forEach((li, k) => { if (t >= Number(li.dataset.at)) now = k; });
      feats.forEach((li, k) => li.classList.toggle('now', k === now));
    });
    feats.forEach((li) => li.addEventListener('click', () => {
      trailer.currentTime = Number(li.dataset.at);
      trailer.play().catch(() => {});
    }));
  }
  function togglePip() {
    if (pip.hidden) {
      pip.hidden = false;
      pip.play().catch(() => { pip.hidden = true; });
    } else {
      pip.pause();
      pip.hidden = true;
    }
  }

  // 서버 깨우기 + 상태 점. 무료 서버는 15분 쉬면 잠들고 깨는 데 30초 넘게 걸린다.
  // 서버가 "같은 사이트만 응답을 읽게"(Cross-Origin-Resource-Policy) 해 둬서, 이 발표 화면에서는
  // 답이 와도 브라우저가 버리고 fetch가 실패로 끝난다. 그 실패는 서버가 답한 뒤에야 나므로
  // 인터넷이 연결돼 있으면 "답이 왔다"로 세고 걸린 시간을 보여 준다.
  const dots = $$('[data-server]');
  function setServer(state, text) {
    dots.forEach((d) => {
      d.classList.remove('ok', 'wait', 'bad');
      d.classList.add(state);
      $('span', d).textContent = text;
    });
  }
  let pinging = false;
  async function ping() {
    if (pinging) return;
    pinging = true;
    const t0 = performance.now();
    const slow = setTimeout(() => setServer('wait', '서버 깨우는 중 (최대 1분)'), 2500);
    const ctrl = new AbortController();
    const kill = setTimeout(() => ctrl.abort(), 90000);
    const answered = () => setServer('ok', `서버 깨어 있음 ${((performance.now() - t0) / 1000).toFixed(1)}초`);
    try {
      await fetch(`${API}/health`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
      answered();
    } catch {
      if (navigator.onLine && !ctrl.signal.aborted) answered();
      else setServer('bad', '서버 답 없음 · 인터넷 확인');
    } finally {
      clearTimeout(kill);
      clearTimeout(slow);
      pinging = false;
    }
  }
  ping();
  setInterval(ping, 4 * 60 * 1000); // 발표 중에도 잠들지 않게 4분마다

  // 주소 끝 #번호 = 장 번호. 새로 고쳐도, 주소에 번호를 쳐도 그 장으로.
  const fromHash = () => {
    const n = Number(location.hash.slice(1)) - 1;
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  window.addEventListener('hashchange', () => { if (fromHash() !== cur) show(fromHash()); });
  show(fromHash());
})();
