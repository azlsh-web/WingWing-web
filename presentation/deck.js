/* WingWing 기말 발표 — 넘기기 · 영상 · 대본 · 발표자 창
 * 의존성 없이 slides.js(window.TALK)만 읽는다. 파일을 그냥 열어도(file://) 돈다. */
(() => {
  'use strict';
  const T = window.TALK;
  const S = T.slides;
  const $ = (q) => document.querySelector(q);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const secName = (k) => (T.sections.find((x) => x.key === k) || {}).name || '';
  const planStart = []; // 각 장이 시작해야 할 시각(초)
  S.reduce((acc, s, i) => { planStart[i] = acc; return acc + (s.dur || 0); }, 0);
  const planTotal = S.reduce((a, s) => a + (s.dur || 0), 0);
  const mmss = (sec) => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };

  /* ---------- 영상 자리: mp4 → webm → png → "녹화 전" ---------- */
  function screen(name) {
    // 처음엔 빈 상자만 두고, 그 장에 올 때 채운다(영상 수십 개를 한 번에 받지 않도록).
    return `<div class="screen" data-media="${esc(name)}"></div>`;
  }
  function fill(box) {
    if (box.dataset.done) return;
    box.dataset.done = '1';
    const name = box.dataset.media;
    const tries = [`media/${name}.mp4`, `media/${name}.webm`, `media/${name}.png`, `media/${name}.webp`];
    const next = (i) => {
      if (i >= tries.length) {
        box.innerHTML = `<div class="ph"><b>녹화 전</b><code>media/${esc(name)}.mp4</code></div>`;
        return;
      }
      const src = tries[i];
      if (/\.(mp4|webm)$/.test(src)) {
        const v = document.createElement('video');
        Object.assign(v, { muted: true, loop: true, autoplay: true, playsInline: true, preload: 'auto' });
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.onloadeddata = () => { box.replaceChildren(v); v.play().catch(() => {}); };
        v.onerror = () => next(i + 1);
        v.src = src;
      } else {
        const im = new Image();
        im.className = 'still'; im.alt = '';
        im.onload = () => {
          box.replaceChildren(im);
          // 화면보다 긴 정지 화면만 위아래로 훑는다.
          requestAnimationFrame(() => {
            const extra = im.getBoundingClientRect().height / scale - box.getBoundingClientRect().height / scale;
            if (extra > 4) im.style.setProperty('--pan', `${Math.round(extra)}px`); else im.style.animation = 'none';
          });
        };
        im.onerror = () => next(i + 1);
        im.src = src;
      }
    };
    next(0);
  }
  const pc = (name, label) => `<div class="pc"><div class="chrome"><em>${esc(label || 'wingwing-web.vercel.app')}</em></div>${screen(name)}</div>`;
  const phone = (name) => `<div class="phone">${screen(name)}</div>`;

  /* ---------- 장 그리기 ---------- */
  const li = (xs) => (xs || []).map((x) => `<li>${esc(x)}</li>`).join('');
  // 세 단계 장 위의 그림: 화면 캡처 또는 자료 파일 묶음
  function stepPic(pic) {
    if (pic.media) return `<div class="step-pic">${screen(pic.media)}</div>`;
    return `<div class="step-pic files">${(pic.files || []).map((f) => `<span class="file">${esc(f)}</span>`).join('')}</div>`;
  }

  /* 글 장마다 내용에 맞는 그림 (표 대신) */
  const VIS = {
    // 문제: 페르소나 카드 + 막히는 자료 둘 + 시험 전 일주일
    problem: (v) => `
      <div class="pb-top">
        <div class="persona"><small>페르소나</small><b>${esc(v.persona.who)}</b><ul>${li(v.persona.lines)}</ul>${v.persona.from ? `<em>${esc(v.persona.from)}</em>` : ''}</div>
        <div class="mat note"><small>강의노트</small><div class="sheet"><i class="h"></i><i></i><i class="s"></i><i class="xs"></i></div><p>${esc(v.note)}</p></div>
        <div class="mat rec"><small>수업 녹음</small><div class="wave"><span></span><em>1시간+</em></div><p>${esc(v.rec)}</p></div>
        ${v.quiz ? `<div class="mat quiz"><small>문제집</small><div class="qbox"><span>?</span></div><p>${esc(v.quiz)}</p></div>` : ''}
      </div>
      <div class="week"><small>시험 전 일주일</small><ol>${['월', '화', '수', '목', '금', '토', '일'].map((d, k) => `<li class="${v.week[k] === '시험' ? 'exam' : ''}"><span>${d}</span><b>${esc(v.week[k])}</b></li>`).join('')}</ol></div>`,

    // 우선순위: P1 · P2 · P3 세 칸, 진하기로 먼저 할 것을 보인다
    priority: (v) => `
      <div class="prio">${v.cols.map(([p, sub, items], k) => `<div class="pcol p${k + 1}"><div class="ph-head"><b>${esc(p)}</b><span>${esc(sub)}</span></div><ul>${li(items)}</ul></div>`).join('<span class="prio-arrow">→</span>')}</div>
      <div class="keep"><small>끝까지 지키고 싶은 것</small><ul>${li(v.keep)}</ul></div>`,

    // 구조: 화면 · 서버 · DB, 서버 안은 MVCS 네 층, 아래로 예외 두 가지 우회선
    arch: () => `
      <div class="ar">
        <div class="box"><small>화면 · Vercel</small><b>React</b><p>PC · 폰 따로 배치</p></div>
        <div class="wire"><span>모든 요청</span></div>
        <div class="box"><small>서버 · Render</small><b>Express</b><ol class="mvcs"><li>MVCS</li></ol><p>권한 확인 · AI 호출</p></div>
        <div class="wire"><span>서버만</span></div>
        <div class="box"><small>DB · Supabase</small><b>Postgres</b><p>로그인 · 파일</p></div>
      </div>
      <div class="bypass"><span>예외: 로그인 · 큰 파일은 브라우저가 바로</span></div>`,

    // DB: 과목 내용 표와 내 기록 표를 두 줄로, 사이는 id로만 잇는다
    erd: (v) => {
      const ent = ([a, b]) => `<div class="ent"><b>${esc(a)}</b>${b ? `<code>${esc(b)}</code>` : ''}</div>`;
      return `
      <div class="erd">
        <div class="lane"><small>과목 내용</small><div class="chain">${v.content.map(ent).join('<i class="down">↓</i>')}</div></div>
        <div class="link"><span>id로만<br>연결</span></div>
        <div class="lane mine"><small>내 기록 · 사람마다</small><div class="stack">${v.mine.map(ent).join('')}</div><p>과목을 고쳐도 기록 유지</p></div>
      </div>
      <div class="tags${v.notes.length === 2 ? ' two' : ''}">${v.notes.map(([a, b]) => `<div class="tag"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`;
    },

    // 보안: 요청이 지나가는 문 네 개
    gates: (v) => `
      <div class="gates">
        <div class="gnode end"><b>${esc(v.start[0])}</b><span>${esc(v.start[1])}</span></div>
        <div class="gmid"><p class="bracket">${esc(v.bracket)}</p><div class="grow" style="grid-template-columns:repeat(${v.gates.length},1fr)">${v.gates.map(([a, b]) => `<div class="gnode gate"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div></div>
        <div class="gnode end"><b>${esc(v.end[0])}</b>${v.end[1] ? `<span>${esc(v.end[1])}</span>` : ''}</div>
      </div>
      <div class="tags two">${v.notes.map(([a, b]) => `<div class="tag"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,

    // AI 개발: 에이전트 셋 → 규칙 한 파일, 오른쪽은 같은 실수를 막은 방법
    agents: (v) => `
      <div class="ag">
        <div class="ag-left">
          <div class="ag-row">${v.agents.map(([a, b]) => `<div class="agent"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>
          <i class="down">↓</i>
          <div class="doc"><b>${esc(v.rule[0])}</b><span>${esc(v.rule[1])}</span></div>
        </div>
        <div class="ag-right"><small>같은 실수가 반복되면</small><ol>${li(v.loop)}</ol><p class="eg">${esc(v.example)}</p></div>
      </div>
      <div class="nums">${v.nums.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,

    // 배포 · 검색 · 결제
    ship: (v) => `
      <div class="sh">
        <div class="sh-deploy"><small>자동 배포</small>
          <div class="fan"><div class="src"><b>${esc(v.from[0])}</b>${v.from[1] ? `<span>${esc(v.from[1])}</span>` : ''}</div><div class="outs">${v.to.map(([a, b]) => `<div class="out"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div></div>
        </div>
        <div class="sh-seo"><small>검색에 걸리게</small>
          <div class="seo-pair"><div class="before"><em>전</em>${esc(v.before)}</div><i class="down">↓</i><div class="after"><em>후</em>${esc(v.after)}</div></div>
          <p>${esc(v.extra)}</p>
        </div>
        <div class="sh-pay"><small>결제</small><ol>${li(v.pay)}</ol></div>
      </div>`,

    // 강의 대조: 한 줄 막대 + 주차별로 어디에 썼는지
    audit: (v) => `
      <div class="au-top"><div class="au-total"><b>${v.total.toLocaleString('ko-KR')}</b><span>강의 16개 · 대조 항목</span></div>
        <div class="au-bar">${v.parts.map(([a, n, c]) => `<div class="seg ${c}" style="flex:${n}"><b>${n.toLocaleString('ko-KR')}</b><span>${esc(a)}</span></div>`).join('')}</div></div>
      <div class="au-weeks"><small>주차별 대표 적용</small><ol>${v.weeks.map(([w, t]) => `<li><b>${w}주</b><span>${esc(t)}</span></li>`).join('')}</ol></div>`,

    // KPI: 풀이 기록 한 곳에서 세 지표를 계산
    kpi: (v) => `
      <div class="kp">
        <div class="log"><small>풀이 기록</small><ul>${['o', 'x', 'o', 'o', 'x', 'o'].map((r) => `<li><i class="${r}">${r === 'o' ? 'O' : 'X'}</i><span></span><span class="s"></span></li>`).join('')}</ul></div>
        <i class="kp-arrow">→</i>
        <div class="kpis">${v.kpis.map(([a, u]) => `<div class="k"><span>${esc(a)}</span><b>— ${esc(u)}</b></div>`).join('')}</div>
        <div class="cost"><b>${esc(v.cost[0])}</b><span>운영비</span><p>${esc(v.cost[1])}</p></div>
      </div>`,

    // 지금: 된 것 · 안 된 것(지금은 어떻게) · 확인된 숫자
    status: (v) => `
      <div class="st">
        <div class="st-col done"><small>된 것</small><ul>${li(v.done)}</ul></div>
        <div class="st-col not"><small>아직 안 된 것 · 지금은</small><ul>${v.not.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul></div>
      </div>
      <div class="nums">${v.nums.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,

    // 정리를 줄인 방법: 자료 → zip → AI → 검사기 → 확인 · 반영, 아래는 항목마다 나오는 것과 고치는 고리
    pipeline: (v) => `
      <div class="pl">${v.steps.map(([a, items], k) => `<div class="pl-st${k === v.steps.length - 1 ? ' me' : ''}${a === '검사기' ? ' gate' : ''}"><b>${esc(a)}</b><ul>${li(items)}</ul></div>`).join('<i class="pl-arrow">→</i>')}</div>
      <div class="pl-bottom${v.num ? '' : ' two'}">
        <div class="pl-out"><small>${esc(v.out[0])}</small><ul>${li(v.out[1])}</ul></div>
        <div class="tag pl-loop"><b>${esc(v.loop[0])}</b><span>${esc(v.loop[1])}</span><em>${esc(v.loop[2])}</em></div>
        ${v.num ? `<div class="pl-num"><b>${esc(v.num[0])}</b><span>${esc(v.num[1])}</span></div>` : ''}
      </div>`,

    // AI를 쓴 방법: 콘텐츠 · 개발 두 줄, 왼쪽은 AI에게 맡긴 것, 오른쪽은 내가 판단한 것
    aiuse: (v) => `
      <div class="au2">
        <div class="au2-h"><span></span><small>${esc(v.heads[0])}</small><small>${esc(v.heads[1])}</small></div>
        ${v.lanes.map(([name, ai, me]) => `<div class="au2-row"><b class="au2-name">${esc(name)}</b><ul class="au2-ai">${li(ai)}</ul><ul class="au2-me">${li(me)}</ul></div>`).join('')}
      </div>
      <div class="nums">${v.nums.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,

    // 구조 · 데이터 · 권한: 핵심만 세 장
    base: (v) => `
      <div class="bs">${v.cards.map(([a, items]) => `<div class="bs-card"><b>${esc(a)}</b><ul>${li(items)}</ul></div>`).join('')}</div>`,

    // 앞으로: P2 → P3, 칸마다 왜 이 순서인지
    roadmap: (v) => `
      <div class="road">${v.cols.map(([p, sub, why, items], k) => `<div class="rcol r${k + 2}"><div class="ph-head"><b>${esc(p)}</b><span>${esc(sub)}</span></div><p class="why">${esc(why)}</p><ul>${li(items)}</ul></div>`).join('<span class="prio-arrow">→</span>')}</div>
      <div class="rnotes"><div class="tag"><b>${esc(v.basis[0])}</b><span>${esc(v.basis[1])}</span></div><div class="tag cut"><b>${esc(v.cut[0])}</b><span>${esc(v.cut[1])}</span></div></div>`,
  };
  const chip = (s) => (s.course ? `<span class="chip">수업 ${esc(s.course)}</span>` : '');
  function render(s, i) {
    const head = `<p class="kicker">${esc(secName(s.sec))}</p>${chip(s)}<h1>${esc(s.title)}</h1>`;
    const foot = s.foot ? `<p class="foot">${esc(s.foot)}</p>` : '';
    let body = '';
    switch (s.kind) {
      case 'title':
        body = `<div class="title-text"><div class="logo"><img src="assets/dajeong.svg" alt=""><img src="assets/ttak.svg" alt=""><img src="assets/yaya.svg" alt=""></div>
          <h1>${esc(s.title)}</h1><p class="lead">${esc(s.lead)}</p>${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ''}
          <p class="who">실전웹서비스개발 기말 프로젝트 · 이상혁 · ${esc(T.site.replace('https://', ''))}</p></div>${pc('05b-home-pc')}`;
        break;
      case 'text':
        body = head + `<ul class="rows">${(s.points || []).map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul>` + foot;
        break;
      case 'flow3':
        body = head + `<div class="flow3">${(s.steps || []).map(([a, b, pic], k) => `<div class="step">${pic ? stepPic(pic) : ''}<div class="step-t"><span class="n">${k + 1}</span><b>${esc(a)}</b></div><span>${esc(b)}</span></div>`).join('')}</div>` + foot;
        break;
      case 'vis':
        body = head + `<div class="vis vis-${esc(s.vis.type)}">${(VIS[s.vis.type] || (() => ''))(s.vis)}</div>` + foot;
        break;
      case 'demo': {
        const shots = s.shots || [];
        body = `<div class="text"><p class="kicker">${esc(secName(s.sec))}</p>${chip(s)}${s.login ? '<span class="badge">로그인 필요</span>' : ''}
          <h1>${esc(s.title)}</h1>
          <ol class="scenes">${shots.map((x, k) => `<li data-k="${k}">${esc(x.label)}</li>`).join('')}</ol>${s.note ? `<p class="tag demo-note"><b>${esc(s.note[0])}</b><span>${esc(s.note[1])}</span></p>` : ''}${foot}</div>
          <div class="scene-wrap">${shots.map((x, k) => `<div class="scene" data-k="${k}"><div class="shots">${pc(`${x.shot}-pc`)}${phone(`${x.shot}-m`)}</div></div>`).join('')}</div>`;
        break;
      }
      case 'feature': {
        const shots = s.shot2
          ? `<div class="shots two-pc">${pc(`${s.shot}-pc`)}${pc(`${s.shot2}-pc`)}</div>`
          : `<div class="shots">${pc(`${s.shot}-pc`)}${phone(`${s.shot}-m`)}</div>`;
        body = `<div class="text"><p class="kicker">${esc(secName(s.sec))}</p>${chip(s)}${s.login ? '<span class="badge">로그인 필요</span>' : ''}
          <h1>${esc(s.title)}</h1><ul>${(s.points || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${foot}</div>${shots}`;
        break;
      }
      case 'arch':
        body = head + `<div class="arch">
            <div class="box"><small>화면 · Vercel</small><b>React 19 + TS</b><p>Vite로 빌드<br>해시 주소(#/…)로 화면 이동<br>PWA — 폰 홈 화면에 설치</p></div>
            <div class="box"><small>서버 · Render</small><b>Express + TS</b><p>MVCS: 라우트 → 컨트롤러 → 서비스 → DB<br>미들웨어: CORS · 요청 제한 · 인증 → 역할<br>AI(Gemini) 호출은 서버에서만</p></div>
            <div class="box"><small>DB · Supabase</small><b>Postgres</b><p>Auth: 아주대 구글 로그인<br>Storage: 교재 · 자료 파일<br>행 단위 권한(RLS)</p></div>
          </div>
          <p class="arch-note"><b>예외 두 가지</b> — 로그인과 큰 파일 올리기는 브라우저가 Supabase에 바로 하고, 서버는 결과만 확인한다.</p>` + foot;
        break;
      case 'stats':
        body = head + `<div class="stats">${(s.stats || []).map(([a, b]) => `<div class="stat"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>` + foot;
        break;
      case 'live':
        body = `<div class="text">${head}<p class="live-url">${esc(T.site.replace('https://', ''))}</p>
          <p class="live-sub">${esc(T.liveSub || '')}</p>${foot}</div>
          <div class="live-phone">${phone('05b-home-m')}<img class="live-pet" src="assets/ttak.svg" alt=""></div>`;
        break;
      case 'end':
        body = `<div class="logo"><img src="assets/dajeong.svg" alt=""><img src="assets/ttak.svg" alt=""><img src="assets/yaya.svg" alt=""></div><h1>${esc(s.title)}</h1>
          ${s.lead ? `<p class="lead">${esc(s.lead)}</p>` : ''}
          ${(s.points || []).length ? `<ul class="rows">${s.points.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul>` : ''}
          ${s.ask ? `<p class="ask"><b>Discord</b>${esc(s.ask)}</p>` : ''}${s.learned ? `<p class="tag end-learned"><b>${esc(s.learned[0])}</b><span>${esc(s.learned[1])}</span></p>` : ''}
          <div class="links"><span><b>사이트</b>${esc(T.site.replace('https://', ''))}</span>${(T.repos || []).map(([k, u]) => `<span><b>${esc(k)}</b>${esc(u.replace('https://', ''))}</span>`).join('')}</div>`;
        break;
      default:
        body = head;
    }
    return `<section class="slide k-${esc(s.kind)}" data-sec="${esc(s.sec)}" data-i="${i}" aria-label="${i + 1}. ${esc(s.title)}">${body}</section>`;
  }

  /* ---------- 상태 ---------- */
  const params = new URLSearchParams(location.search);
  const isPresenter = params.has('presenter');
  const ch = 'BroadcastChannel' in window ? new BroadcastChannel('wingwing-talk') : null;
  let cur = 0;
  let sub = 0; // 시연 장 안의 장면 번호
  const nScenes = (i) => (S[i].kind === 'demo' ? (S[i].shots || []).length : 1);
  // 시연 장의 장면 표시를 바꾼다(발표 화면 · 발표자 창 미리보기 공용)
  function applySub(root, k) {
    if (!root) return;
    root.querySelectorAll('.scene, .scenes li').forEach((el) => {
      const on = Number(el.dataset.k) === k;
      el.classList.toggle('on', on);
      el.classList.toggle('past', Number(el.dataset.k) < k);
    });
    root.querySelectorAll('.scene').forEach((el) => {
      const on = Number(el.dataset.k) === k;
      el.querySelectorAll('video').forEach((v) => (on ? v.play().catch(() => {}) : v.pause()));
      if (on || Number(el.dataset.k) === k + 1) el.querySelectorAll('[data-media]').forEach(fill);
    });
  }
  let scale = 1;
  let typed = '';
  // 타이머는 두 창이 같은 값을 보도록 시작 시각을 주고받는다.
  let timer = { start: 0, acc: 0, running: false };
  const elapsed = () => timer.acc + (timer.running ? (Date.now() - timer.start) / 1000 : 0);

  function fit() {
    scale = Math.min(innerWidth / 1600, innerHeight / 900);
    document.documentElement.style.setProperty('--scale', scale);
  }

  function go(i, from, k = 0) {
    i = Math.max(0, Math.min(S.length - 1, i));
    cur = i;
    sub = k === 'last' ? nScenes(i) - 1 : Math.max(0, Math.min(nScenes(i) - 1, k));
    if (!isPresenter) {
      document.querySelectorAll('#deck .slide').forEach((el) => {
        const on = Number(el.dataset.i) === i;
        el.classList.toggle('on', on);
        el.querySelectorAll('video').forEach((v) => (on ? v.play().catch(() => {}) : v.pause()));
      });
      const el = document.querySelector(`#deck .slide[data-i="${i}"]`);
      if (S[i].kind === 'demo') applySub(el, sub); else el.querySelectorAll('[data-media]').forEach(fill);
      // 다음 장 영상은 미리 받아 둔다
      document.querySelectorAll(`#deck .slide[data-i="${i + 1}"] [data-media]`).forEach(fill);
      if (location.hash !== `#${i + 1}`) history.replaceState(null, '', `#${i + 1}`);
      drawNotes();
    } else {
      drawPresenter();
    }
    tick();
    if (ch && from !== 'remote') ch.postMessage({ t: 'go', i, k: sub });
  }
  function next() {
    if (sub < nScenes(cur) - 1) go(cur, null, sub + 1);
    else if (cur < S.length - 1) go(cur + 1, null, 0);
  }
  function prev() {
    if (sub > 0) go(cur, null, sub - 1);
    else if (cur > 0) go(cur - 1, null, 'last');
  }

  function cueHtml(text) {
    return esc(text).replace(/\[([^\]]+)\]/g, '<span class="cue">[$1]</span>');
  }
  function drawNotes() {
    const s = S[cur];
    $('#notes-title').textContent = `${cur + 1}. ${s.title}`;
    const sc = nScenes(cur) > 1 ? ` · 장면 ${sub + 1}/${nScenes(cur)}` : '';
    $('#notes-meta').textContent = `${s.dur}초 · 계획 ${mmss(planStart[cur])} 시작${sc}`;
    $('#notes-body').innerHTML = cueHtml(s.script);
    $('#notes-next').textContent = S[cur + 1] ? `다음 → ${S[cur + 1].title}` : '마지막 장';
  }

  function tick() {
    const e = elapsed();
    const late = timer.running && e > planStart[cur] + (S[cur].dur || 0) + 10;
    if (!isPresenter) {
      $('#bar-sec').textContent = secName(S[cur].sec);
      $('#bar-count').textContent = `${cur + 1} / ${S.length}${nScenes(cur) > 1 ? ` · 장면 ${sub + 1}/${nScenes(cur)}` : ''}`;
      $('#bar-fill').style.width = `${((cur + 1) / S.length) * 100}%`;
      // 흰 선 = 지금 시각이면 있어야 할 곳(계획). 막대가 선보다 뒤면 늦은 것.
      const planIdx = planStart.findIndex((p, k) => e < p + (S[k].dur || 0));
      const planPos = planIdx < 0 ? 1 : (planIdx + 1) / S.length;
      $('#bar-plan').style.left = `${planPos * 100}%`;
      const t = $('#bar-time');
      t.textContent = `${mmss(e)} / ${mmss(planTotal)}`;
      t.classList.toggle('running', timer.running);
      t.classList.toggle('late', late);
    } else {
      const c = document.querySelector('#pv .clock');
      if (c) {
        c.textContent = mmss(e);
        c.classList.toggle('late', late);
        document.querySelector('#pv .plan').textContent = `이 장은 ${mmss(planStart[cur])}에 시작해 ${S[cur].dur}초 · 전체 계획 ${mmss(planTotal)}`;
      }
    }
  }
  setInterval(tick, 500);

  function setTimer(next, from) {
    timer = next;
    tick();
    if (ch && from !== 'remote') ch.postMessage({ t: 'timer', timer });
  }
  const toggleTimer = () => setTimer(timer.running
    ? { start: 0, acc: elapsed(), running: false }
    : { start: Date.now(), acc: timer.acc, running: true });
  const resetTimer = () => setTimer({ start: 0, acc: 0, running: false });

  /* ---------- 발표자 창 ---------- */
  function drawPresenter() {
    const s = S[cur];
    const n = S[cur + 1];
    $('#pv').innerHTML = `
      <header><span class="clock">0:00</span><span>${cur + 1} / ${S.length}${nScenes(cur) > 1 ? ` · 장면 ${sub + 1}/${nScenes(cur)}` : ''} · ${esc(secName(s.sec))}</span><span class="plan"></span>
        <span class="buttons"><button data-a="prev">← 이전</button><button data-a="next">다음 →</button><button data-a="timer">T 타이머</button><button data-a="reset">R 다시</button></span></header>
      <div class="script"><strong>${esc(s.title)}</strong>\n\n${cueHtml(s.script)}</div>
      <div class="side">
        <span class="label">지금</span><div class="mini">${render(s, cur)}</div>
        <span class="label">다음${n ? ` — ${esc(n.title)}` : ''}</span><div class="mini">${n ? render(n, cur + 1) : ''}</div>
      </div>`;
    const minis = document.querySelectorAll('#pv .mini');
    minis.forEach((m, j) => {
      m.style.setProperty('--mini', m.clientWidth / 1600);
      const sl = m.querySelector('.slide');
      if (!sl) return;
      if (S[cur + j]?.kind === 'demo') applySub(sl, j === 0 ? sub : 0);
      else m.querySelectorAll('[data-media]').forEach(fill);
    });
    tick();
  }

  /* ---------- 키보드 ---------- */
  function key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) { typed += k; return; }
    if (k === 'Enter' && typed) { go(Number(typed) - 1); typed = ''; e.preventDefault(); return; }
    typed = '';
    switch (k) {
      case 'ArrowRight': case ' ': case 'PageDown': case 'ArrowDown': next(); break;
      case 'ArrowLeft': case 'PageUp': case 'ArrowUp': prev(); break;
      case 'Home': go(0); break;
      case 'End': go(S.length - 1); break;
      case 'f': case 'F':
        if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
        break;
      case 'n': case 'N': $('#notes').hidden = !$('#notes').hidden; break;
      case 'p': case 'P': window.open(`${location.pathname}?presenter#${cur + 1}`, 'wingwing-presenter', 'width=1280,height=760'); break;
      case 't': case 'T': toggleTimer(); break;
      case 'r': case 'R': resetTimer(); break;
      case 'h': case 'H': document.body.classList.toggle('nobar'); break;
      case '?': $('#help').hidden = !$('#help').hidden; break;
      case 'Escape': $('#help').hidden = true; break;
      default: return;
    }
    e.preventDefault();
  }

  /* ---------- 시작 ---------- */
  if (ch) {
    ch.onmessage = ({ data }) => {
      if (data.t === 'go') go(data.i, 'remote', data.k || 0);
      if (data.t === 'timer') setTimer(data.timer, 'remote');
      if (data.t === 'hello' && !isPresenter) { ch.postMessage({ t: 'go', i: cur, k: sub }); ch.postMessage({ t: 'timer', timer }); }
    };
  }
  addEventListener('keydown', key);
  const start = Math.max(0, (parseInt(location.hash.slice(1), 10) || 1) - 1);

  if (isPresenter) {
    document.body.classList.add('presenter');
    document.title = `발표자 — ${T.title}`;
    const pv = document.createElement('div');
    pv.id = 'pv';
    document.body.prepend(pv);
    pv.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'prev') prev();
      if (a === 'next') next();
      if (a === 'timer') toggleTimer();
      if (a === 'reset') resetTimer();
    });
    addEventListener('resize', drawPresenter);
    go(start, 'remote');
    ch?.postMessage({ t: 'hello' });
  } else {
    $('#deck').innerHTML = S.map(render).join('');
    fit();
    addEventListener('resize', fit);
    addEventListener('hashchange', () => {
      const i = (parseInt(location.hash.slice(1), 10) || 1) - 1;
      if (i !== cur) go(i);
    });
    // 화면을 누르면 다음 장(리모컨·클리커가 없을 때)
    $('#stage').addEventListener('click', (e) => { if (!e.target.closest('a,button,video')) next(); });
    go(start);
  }
})();
