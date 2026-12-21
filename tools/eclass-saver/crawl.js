// eclass 탭 안에서 실행된다(chrome.scripting.executeScript의 func).
// 로그인이 브라우저에 묶여 있어 밖에서는 401이라, 반드시 eclass 페이지 안에서 부른다.
// 함수 하나로 닫혀 있어야 한다 — 바깥 변수·import를 쓰지 않는다.
// HOST는 site.js의 학교 주소. 상대 주소는 CDN으로 풀려서 절대 주소만 쓴다.
export async function crawl(mode, termIds, HOST) {
  const PUB = HOST + '/learn/api/public/v1';
  const get = async (url) => {
    const r = await fetch(url, { credentials: 'include' });
    if (r.status === 401) throw new Error('NEED_LOGIN');
    if (!r.ok) return null;
    return r.json();
  };
  const all = async (path) => {
    let out = [];
    let next = PUB + path + (path.includes('?') ? '&' : '?') + 'limit=200';
    while (next) {
      const j = await get(next);
      if (!j) return out;
      out = out.concat(j.results || []);
      next = j.paging && j.paging.nextPage ? HOST + j.paging.nextPage : null;
    }
    return out;
  };

  let me;
  try {
    me = await get(HOST + '/learn/api/v1/users/me');
  } catch (e) {
    return { needLogin: true };
  }
  if (!me) return { needLogin: true };

  const [mem, terms] = await Promise.all([
    get(HOST + '/learn/api/v1/users/' + me.id + '/memberships?expand=course&limit=500'),
    get(HOST + '/learn/api/v1/terms?limit=500'),
  ]);
  const termById = {};
  for (const t of (terms && terms.results) || []) termById[t.id] = t;
  const courses = ((mem && mem.results) || [])
    .map((m) => m.course)
    .filter(Boolean)
    .map((c) => ({
      id: c.id,
      termId: c.termId || 'none',
      // "SCE431_ 컴퓨터비젼(M004-1)" → "컴퓨터비젼"
      name: c.name.replace(/\([^)]*\)\s*$/, '').replace(/^[A-Z0-9]+_\s*/, '').trim() || c.courseId,
    }));

  if (mode === 'terms') {
    const map = {};
    for (const c of courses) {
      const t = termById[c.termId];
      map[c.termId] = map[c.termId] || {
        id: c.termId,
        name: t ? t.name : '학기 없음',
        start: t && t.startDate ? t.startDate : '',
        courses: [],
      };
      map[c.termId].courses.push(c.name);
    }
    return { terms: Object.values(map).sort((a, b) => (a.start < b.start ? 1 : -1)) };
  }

  const items = [];
  const parser = new DOMParser();

  // 할 일 재료: 과목마다 공지 · 성적 칸(마감) · 내 성적 · 내 제출 기록. 모두 GET.
  if (mode === 'todo') {
    const PUB2 = HOST + '/learn/api/public/v2';
    // 막힌 주소는 null, 열렸지만 비었으면 [] — "읽지 못함"과 "없음"을 가른다
    // none404: 제출 기록은 한 번도 시작하지 않은 과제면 404("찾을 수 없습니다")가 온다 — 막힌 게 아니라 없는 것
    const list = async (url, none404) => {
      let out = [];
      let next = url;
      while (next) {
        let r;
        try {
          r = await fetch(next, { credentials: 'include' });
        } catch (e) {
          return null;
        }
        if (r.status === 404 && none404) return [];
        if (!r.ok) return null;
        const j = await r.json();
        out = out.concat(j.results || []);
        next = j.paging && j.paging.nextPage ? HOST + j.paging.nextPage : null;
      }
      return out;
    };
    const plain = (html) =>
      html ? (parser.parseFromString(html, 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    // 성적 칸이 막힌 과목은 일정(과제 마감)에서 마감만이라도 읽는다. 한 번만 부른다. 최대 16주라 앞뒤 55일
    let cal;
    const calendar = async () => {
      if (cal === undefined) {
        const span = 55 * 24 * 60 * 60 * 1000;
        const q = '&since=' + encodeURIComponent(new Date(Date.now() - span).toISOString()) + '&until=' + encodeURIComponent(new Date(Date.now() + span).toISOString());
        cal = await list(PUB + '/calendars/items?type=GradebookColumn' + q);
      }
      return cal;
    };

    const out = [];
    for (const c of courses.filter((x) => termIds.includes(x.termId))) {
      const [ann, colsRaw, gradesRaw] = await Promise.all([
        list(PUB + '/courses/' + c.id + '/announcements'),
        list(PUB2 + '/courses/' + c.id + '/gradebook/columns'),
        list(PUB2 + '/courses/' + c.id + '/gradebook/users/' + me.id),
      ]);
      let columns =
        colsRaw &&
        colsRaw.map((k) => ({
          id: k.id,
          name: k.displayName || k.name,
          contentId: k.contentId,
          due: (k.grading && k.grading.due) || '',
          type: (k.grading && k.grading.type) || '',
          hidden: !!(k.availability && k.availability.available === 'No'),
        }));
      let fromCalendar = false;
      if (!columns) {
        const ev = await calendar();
        if (ev) {
          fromCalendar = true;
          // 일정 항목의 id가 곧 성적 칸 id다
          columns = ev.filter((e) => e.calendarId === c.id).map((e) => ({ id: e.id, name: e.title, due: e.end || e.start || '', type: 'Attempts', hidden: false }));
        }
      }
      // 점수 자체는 필요 없어서 "채점됐는지 · 0점인지"만 남긴다. 학생에게는 점수가 displayGrade 안에 온다
      const grades =
        gradesRaw &&
        gradesRaw.map((g) => {
          const d = g.displayGrade || {};
          const score = typeof d.score === 'number' ? d.score : typeof g.score === 'number' ? g.score : null;
          return {
            columnId: g.columnId,
            graded: score !== null || !!d.text || !!g.text,
            zero: score === 0, // 안 내서 0점 처리된 것일 수 있어 제출 기록을 따로 본다
            needsGrading: g.status === 'NeedsGrading',
            exempt: !!g.exempt,
          };
        });
      const settled = new Set((grades || []).filter((g) => (g.graded && !g.zero) || g.exempt).map((g) => g.columnId));
      // 제출 기록은 마감이 있고 아직 점수가 없는(또는 0점인) 칸만, 하나씩 차례로 묻는다(서버에 부담을 주지 않게)
      const attempts = {};
      for (const k of columns || []) {
        if (!k.due || k.type !== 'Attempts' || k.hidden || settled.has(k.id)) continue;
        const a = await list(PUB2 + '/courses/' + c.id + '/gradebook/columns/' + k.id + '/attempts?userId=' + me.id, true);
        attempts[k.id] = a && a.map((x) => ({ status: x.status, created: x.created || '' }));
      }
      out.push({
        id: c.id,
        name: c.name,
        fromCalendar,
        announcements: ann && ann.map((a) => ({ id: a.id, title: a.title, created: a.created || '', modified: a.modified || '', snippet: plain(a.body) })),
        columns,
        grades,
        attempts,
      });
    }
    return { courses: out };
  }
  // 본문에 박힌 파일([data-bbfile])과 바깥 링크를 뽑는다
  const fromBody = (html) => {
    const files = [];
    const links = [];
    if (!html) return { files, links };
    const doc = parser.parseFromString(html, 'text/html');
    for (const el of doc.querySelectorAll('[data-bbfile]')) {
      let info = {};
      try {
        info = JSON.parse(el.getAttribute('data-bbfile'));
      } catch (e) {
        /* 깨진 표시는 주소만으로 받는다 */
      }
      const href = el.getAttribute('href') || el.getAttribute('src') || info.resourceUrl;
      if (!href) continue;
      const url = href.startsWith('http') ? href : HOST + href;
      const xid = (url.match(/xid-[0-9_]+/) || [url])[0];
      files.push({ key: 'bbfile:' + xid, name: info.linkName || info.displayName || xid, url });
    }
    for (const el of doc.querySelectorAll('a[href], iframe[src]')) {
      const u = el.getAttribute('href') || el.getAttribute('src');
      if (!/^https?:/.test(u) || u.includes('bbcswebdav') || el.hasAttribute('data-bbfile')) continue;
      links.push({ title: (el.textContent || '').trim() || u, url: u });
    }
    return { files, links };
  };

  const kindOf = (h, folders) => {
    if (h.includes('bltiplacement-bb312') || h.includes('xinics')) return '녹화강의';
    if (h === 'resource/x-bb-assignment') return '과제';
    const path = folders.join('/');
    if (/과제|assignment/i.test(path)) return '과제';
    if (/녹화|동영상/.test(path)) return '녹화강의';
    return '강의자료';
  };

  const walk = async (course, path, folders) => {
    for (const it of await all(path)) {
      const h = (it.contentHandler && it.contentHandler.id) || '';
      const base = {
        termId: course.termId,
        courseId: course.id,
        course: course.name,
        folders,
        itemId: it.id,
        title: it.title,
        modified: it.modified || it.created || '',
        handler: h,
      };
      if (h === 'resource/x-bb-folder' || h === 'resource/x-bb-lesson') {
        if (it.hasChildren) await walk(course, '/courses/' + course.id + '/contents/' + it.id + '/children', folders.concat(it.title));
        continue;
      }
      const kind = kindOf(h, folders);
      if (h === 'resource/x-bb-externallink') {
        items.push({ ...base, kind: '링크', files: [], links: [{ title: it.title, url: it.contentHandler.url }] });
        continue;
      }
      if (h === 'resource/x-bb-file' || h === 'resource/x-bb-document' || h === 'resource/x-bb-assignment') {
        const att = await all('/courses/' + course.id + '/contents/' + it.id + '/attachments');
        const files = att.map((a) => ({
          key: 'att:' + a.id,
          name: a.fileName,
          url: PUB + '/courses/' + course.id + '/contents/' + it.id + '/attachments/' + a.id + '/download',
        }));
        const body = fromBody(it.body);
        items.push({ ...base, kind, files: files.concat(body.files), links: body.links });
        continue;
      }
      if (kind === '녹화강의') items.push({ ...base, kind, files: [], links: [] });
      // 시험·Zoom·강의계획서·학습분석차트는 자료가 아니라 받지 않는다
    }
  };

  const want = courses.filter((c) => termIds.includes(c.termId));
  for (const c of want) {
    const t = termById[c.termId];
    c.termName = t ? t.name : '학기 없음';
    await walk(c, '/courses/' + c.id + '/contents', []);
  }
  const termName = {};
  for (const c of want) termName[c.termId] = c.termName;
  return { items: items.map((i) => ({ ...i, term: termName[i.termId] })) };
}
