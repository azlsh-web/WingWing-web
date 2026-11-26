// eclass 탭 안에서 실행된다(chrome.scripting.executeScript의 func).
// 로그인이 브라우저에 묶여 있어 밖에서는 401이라, 반드시 eclass 페이지 안에서 부른다.
// 함수 하나로 닫혀 있어야 한다 — 바깥 변수·import를 쓰지 않는다.
export async function crawl(mode, termIds) {
  const HOST = 'https://eclass2.ajou.ac.kr'; // 상대 주소는 CDN으로 풀려서 절대 주소만 쓴다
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
