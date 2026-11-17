// 크롤 결과 → 받을 파일 목록과 저장 경로. 순수 함수라 node로 시험한다(plan.test.mjs).
// 폴더: eclass/<학기>/<과목>/<종류>/<eclass 폴더…>/[문서 제목/]파일

export const ROOT = 'eclass';

// Windows·크롬 다운로드가 거부하는 글자를 바꾸고 길이를 줄인다
export function clean(seg) {
  let s = String(seg || '')
    .replace(/[<>:"/\\|?*~\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = '_' + s;
  if (s.length > 80) s = s.slice(0, 80).trim();
  return s || '_';
}

function cleanFile(name) {
  const n = String(name || '파일');
  const dot = n.lastIndexOf('.');
  if (dot <= 0) return clean(n);
  return clean(n.slice(0, dot)) + '.' + clean(n.slice(dot + 1)).toLowerCase();
}

// "CV-05.pdf" → "CV-05 (11-10 수정).pdf"
export function versioned(path, modified, n) {
  const d = modified ? modified.slice(5, 10) : '';
  const tag = ' (' + (d ? d + ' 수정' : '새 판') + (n > 1 ? ' ' + n : '') + ')';
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  if (dot > slash) return path.slice(0, dot) + tag + path.slice(dot);
  return path + tag;
}

// seen: { [key]: 저장한 경로 } — 이미 받은 것은 다시 받지 않는다.
// 같은 자리에 다른 key(교수님이 새로 올린 파일)가 오면 새 판 이름으로 따로 둔다.
export function buildJobs(items, seen) {
  const used = new Set(Object.values(seen));
  const jobs = [];
  const linksByCourse = {};
  for (const it of items) {
    const coursePath = [ROOT, clean(it.term), clean(it.course)].join('/');
    const dir = [coursePath, it.kind === '링크' ? '강의자료' : it.kind]
      .concat(it.folders.map(clean))
      // 문서·과제 하나에 파일이 여럿 붙으므로 그 제목으로 한 칸 더 묶는다
      // ultraDocumentBody는 Ultra 문서 속 숨은 본문이라 화면에 없는 이름 — 폴더로 만들지 않는다
      .concat(it.handler === 'resource/x-bb-file' || it.title === 'ultraDocumentBody' ? [] : [clean(it.title)])
      .join('/');
    for (const f of it.files) {
      if (seen[f.key] || jobs.some((j) => j.key === f.key)) continue;
      let path = dir + '/' + cleanFile(f.name);
      let n = 1;
      const first = path;
      while (used.has(path)) path = versioned(first, it.modified, n++);
      used.add(path);
      jobs.push({ key: f.key, path, url: f.url });
    }
    if (it.links.length) {
      const list = (linksByCourse[coursePath] = linksByCourse[coursePath] || []);
      // 링크 항목은 제목이 곧 링크 이름이라 위치에는 폴더만 적는다
      const where = (it.kind === '링크' ? it.folders : it.folders.concat(it.title)).join(' > ') || '(맨 위)';
      for (const l of it.links) list.push({ where, ...l });
    }
  }
  const linkFiles = Object.entries(linksByCourse).map(([coursePath, list]) => ({
    path: coursePath + '/링크.txt',
    text: list.map((l) => l.where + '\n  ' + (l.title === l.url ? '' : l.title + '\n  ') + l.url).join('\n\n') + '\n',
  }));
  return { jobs, linkFiles };
}
