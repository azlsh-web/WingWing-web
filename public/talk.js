// 발표 화면(talk.html)의 동작: 장 넘기기 · 시간 막대 · "지금 확인"(진짜 서버 응답) · 강의 지도.
// 인라인 스크립트는 화면 CSP(script-src 'self')에 막히므로 이 파일 하나에 둔다.
(function () {
  'use strict';

  var API = 'https://wingwing-api.onrender.com';
  var root = document.documentElement;
  var body = document.body;
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var track = document.getElementById('track');
  var clock = document.getElementById('clock');
  var page = document.getElementById('page');
  var demoCount = document.getElementById('demo-count');

  // 연습 · 인쇄용: 넘기지 않고 전부 펼친다
  if (/[?&]script\b/.test(location.search)) {
    body.classList.add('script');
    return;
  }
  root.classList.add('js');

  var secs = slides.map(function (s) { return Number(s.dataset.sec) || 30; });
  var total = secs.reduce(function (a, b) { return a + b; }, 0);
  var ends = [];
  secs.reduce(function (acc, s, i) { ends[i] = acc + s; return ends[i]; }, 0);

  var segs = secs.map(function (s) {
    var i = document.createElement('i');
    i.style.flex = String(s);
    track.appendChild(i);
    return i;
  });

  var cur = 0;
  var startedAt = 0; // 처음 다음 장으로 넘길 때부터 잰다 (표지에서 기다리는 시간은 안 잰다)
  var enteredAt = 0;

  function mmss(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function show(n, keepClock) {
    cur = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach(function (s, i) { s.classList.toggle('on', i === cur); });
    segs.forEach(function (s, i) {
      s.classList.toggle('done', i < cur);
      s.classList.toggle('now', i === cur);
    });
    page.textContent = cur + 1 + ' / ' + slides.length;
    if (!keepClock) enteredAt = Date.now();
    if (location.hash !== '#' + (cur + 1)) history.replaceState(null, '', '#' + (cur + 1));
    tick();
  }

  function go(d) {
    if (body.classList.contains('grid')) return;
    if (!startedAt && d > 0) startedAt = Date.now();
    show(cur + d);
  }

  function tick() {
    var elapsed = startedAt ? (Date.now() - startedAt) / 1000 : 0;
    var late = elapsed > ends[cur]; // 이 장이 끝났어야 할 시각을 넘겼나
    clock.textContent = mmss(elapsed) + ' / ' + mmss(total);
    clock.classList.toggle('late', late);
    var inSlide = startedAt ? (Date.now() - enteredAt) / 1000 : 0;
    var seg = segs[cur];
    seg.style.setProperty('--fill', Math.min(100, (inSlide / secs[cur]) * 100) + '%');
    seg.classList.toggle('late', late);
    if (demoCount && slides[cur].contains(demoCount)) {
      var left = secs[cur] - inSlide;
      demoCount.textContent = (left < 0 ? '+' : '') + mmss(Math.abs(left));
      demoCount.classList.toggle('late', left < 0);
    }
  }
  setInterval(tick, 500);

  document.getElementById('prev').addEventListener('click', function () { go(-1); });
  document.getElementById('next').addEventListener('click', function () { go(1); });

  function toggleGrid(on) {
    body.classList.toggle('grid', on);
    if (!on) show(cur, true);
  }
  slides.forEach(function (s, i) {
    s.addEventListener('click', function () {
      if (!body.classList.contains('grid')) return;
      toggleGrid(false);
      show(i);
    });
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); go(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); go(-1); }
    else if (k === 'Home') show(0);
    else if (k === 'End') show(slides.length - 1);
    else if (k === 's' || k === 'S' || k === 'ㄴ') body.classList.toggle('show-say');
    else if (k === 'o' || k === 'O' || k === 'ㅐ') toggleGrid(!body.classList.contains('grid'));
    else if (k === 't' || k === 'T' || k === 'ㅅ') root.dataset.theme = root.dataset.theme === 'dark' ? '' : 'dark';
    else if (k === 'r' || k === 'R' || k === 'ㄱ') { startedAt = 0; enteredAt = Date.now(); tick(); }
    else if (k === 'Escape') toggleGrid(false);
  });

  // ── 지금 확인: 진짜 서버에 물어 받은 답을 그대로 적는다 (받은 글은 textContent로만 넣는다)
  function line(out, text, cls) {
    out.textContent = text;
    out.className = 'out' + (cls ? ' ' + cls : '');
  }

  function blocked(path) {
    return path + '\n브라우저가 답을 가렸습니다.\n서버가 허용한 주소(wingwing-web.vercel.app)에서 온 요청이 아니기 때문입니다.\n배포된 발표 화면에서는 서버의 답이 그대로 보입니다.';
  }

  function ask(path, out) {
    var t0 = performance.now();
    line(out, 'GET ' + path + '\n기다리는 중 (서버가 자고 있으면 30초쯤 걸립니다)', 'wait');
    fetch(API + path, { cache: 'no-store' })
      .then(function (res) {
        return res.text().then(function (text) {
          var ms = Math.round(performance.now() - t0);
          var pretty = text;
          try { pretty = JSON.stringify(JSON.parse(text), null, 1); } catch (_) { /* JSON이 아니면 그대로 */ }
          line(out, 'GET ' + path + '\n' + res.status + ' · ' + ms + 'ms\n' + pretty.slice(0, 400), res.ok ? 'ok' : 'bad');
        });
      })
      .catch(function () { line(out, blocked('GET ' + path)); });
  }

  function headers(out) {
    line(out, 'HEAD /talk.html\n읽는 중', 'wait');
    fetch(location.pathname, { method: 'HEAD', cache: 'no-store' })
      .then(function (res) {
        var csp = res.headers.get('content-security-policy');
        if (!csp) {
          line(out, 'HEAD /talk.html\n이 주소에는 보안 헤더가 없습니다.\n개발용 서버라서 그렇고, 배포된 주소(vercel.json)에서 붙습니다.');
          return;
        }
        var script = (csp.split(';').filter(function (p) { return p.trim().indexOf('script-src') === 0; })[0] || '').trim();
        // 해시 값은 길어서 줄인다 — 보여 줄 것은 "우리 파일과 정해 둔 두 곳만"이라는 점
        script = script.replace(/'sha256-[^']+'/g, "'sha256-…'");
        line(out, [
          'content-security-policy:',
          ' ' + script,
          'x-frame-options: ' + (res.headers.get('x-frame-options') || '-'),
          'x-content-type-options: ' + (res.headers.get('x-content-type-options') || '-'),
          'referrer-policy: ' + (res.headers.get('referrer-policy') || '-'),
        ].join('\n'), 'ok');
      })
      .catch(function () { line(out, 'HEAD /talk.html\n읽지 못했습니다.'); });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-proof]'), function (btn) {
    btn.addEventListener('click', function () {
      var kind = btn.dataset.proof;
      var out = document.querySelector('[data-out="' + kind + '"]');
      if (kind === 'health') ask('/health/db', out);
      else if (kind === 'unauth') ask('/api/subjects', out);
      else if (kind === 'headers') headers(out);
    });
  });

  // ── 강의 지도: 강의를 누르면 "배운 것 → WingWing에서 → 어디"
  var WEEKS = [
    ['웹 서비스는 화면 · 서버 · DB로 나뉜다', '화면은 Vercel, 서버는 Render, DB는 Supabase에 따로 올렸습니다.', 'docs/ARCHITECTURE.md'],
    ['HTML · CSS, 그리고 어디서 화면을 그릴지', '누를 수 있는 건 전부 button, 색과 간격은 변수 한 곳. 브라우저에서 그리는 방식을 고른 이유도 적었습니다.', 'src/ui/tokens.css · index.html'],
    ['타입, 비동기, 테스트', 'TypeScript 엄격 모드에 any 금지. 계산 로직은 한 폴더에 모으고 테스트를 붙였습니다.', 'tsconfig.json · src/core/*.test.ts'],
    ['컴포넌트, 상태, props', '기능마다 폴더를 나누고, 화면은 데이터를 한 길(useData)로만 받습니다.', 'src/features · src/data/DataProvider.tsx'],
    ['한 장 기획서, 대표 사용자, 우선순위', '문제 문장, 대표 사용자, 사용 과정, 기능 우선순위를 한 문서로 정리했습니다.', 'docs/ONE_PAGER.md'],
    ['주소로 화면 나누기, 데이터 받아 오기', '주소로 화면을 나누고, 받은 데이터는 기억해 두고, 무거운 화면은 필요할 때 받습니다.', 'src/utils/hashRoute.ts · src/app'],
    ['주소, 중간 처리, 오류 처리', '주소 → 처리 → 일의 순서로 나누고, 오류 답은 모양 하나로 통일했습니다. 주소 102개를 표로 만들었습니다.', 'server/src · docs/API.md'],
    ['API를 테스트로 확인하기', '주소마다 "로그인 없으면 401, 권한 없으면 403"을 자동으로 검사합니다.', 'server/tests/api.test.ts'],
    ['표 나누기, 제약, 트랜잭션, 행 단위 권한', '표 29개. 빈 이름은 DB가 거절하고, 함께 저장돼야 하는 건 DB 함수 하나로 묶었습니다.', 'supabase/migrations · docs/ERD.md'],
    ['DB 바꾼 기록 관리하기', 'DB를 바꾼 기록 46개를 테스트에서 처음부터 실제로 돌려 봅니다.', 'server/tests/migrations.postgres.ts'],
    ['로그인, 권한, 배포와 운영', '구글 로그인, 역할 셋. 로그아웃한 토큰은 서버가 바로 거부합니다. 배포 뒤 점검표와 되돌리는 순서가 있습니다.', 'docs/AUTH.md · docs/OPERATIONS.md'],
    ['AI에게 일 시키기: 지침, 끝난 기준, 자동 검사', '모든 AI가 먼저 읽는 규칙 한 장, 끝났다고 말할 기준, 올리면 도는 자동 검사 3단계.', 'AGENTS.md · docs/ACCEPTANCE.md · .github/workflows/ci.yml'],
    ['모델 견주기, 반복하는 일 묶기', '모델을 견준 기록을 남기고, 반복하는 일 6가지를 정해진 절차로 만들었습니다.', 'docs/MODEL_EVAL.md · .claude/skills'],
    ['웹 공격과 막는 법, AI를 속이는 입력', '보안 원칙 5개와 어기면 실패하는 테스트, 스크립트 실행 제한, 자료 속 지시 무시.', 'docs/SECURITY.md · vercel.json'],
    ['검색에 걸리기, 방문 통계, AI 붙이기, 돈 벌기', '공개 페이지와 사이트맵, 방문 통계, AI에게 물어보기, 요금제와 테스트 결제. 도메인은 사지 않았습니다.', 'public/sitemap.xml · src/analytics'],
  ];
  var wLearn = document.getElementById('w-learn');
  var wUse = document.getElementById('w-use');
  var wWhere = document.getElementById('w-where');
  var wBtns = Array.prototype.slice.call(document.querySelectorAll('[data-w]'));
  wBtns.forEach(function (btn) {
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () {
      var w = WEEKS[Number(btn.dataset.w)];
      wBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      wLearn.textContent = w[0];
      wUse.textContent = w[1];
      wWhere.textContent = w[2];
    });
  });

  var first = Number(location.hash.slice(1));
  show(first >= 1 && first <= slides.length ? first - 1 : 0);
})();
