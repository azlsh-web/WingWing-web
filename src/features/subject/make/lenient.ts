/**
 * 🪄 너그러운 수신 (DECISIONS 2026-12-08 "AI 왕복 줄이기") — 순수 함수.
 * AI가 돌려준 결과 zip의 흔한 형식 실수를 검사 전에 고친다. 형식 하나 때문에 같은 일을 다시 맡기는 왕복을 줄이려고.
 * 내용(정답 [x] 빠짐, 설명 빠짐)은 고치지 않는다 — 그건 검사가 잡아 그 장만 다시 맡긴다.
 * 고친 것은 fixes에 한 줄씩 남겨 받은 것 미리보기에 보인다(사이트가 몰래 바꾸지 않게).
 */

export type TidyExpect = {
  kind: '가공' | '만들기';
  /** 맡길 때 보낸 작업.json 글 — 결과에 빠졌으면 이것으로 채운다 */
  job: string;
  /** 만들기: 이번에 맡긴 장 (7장 …) */
  chapters?: string[];
};

export type Tidied<T> = { texts: Record<string, string>; images: Record<string, T>; fixes: string[] };

const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/;

/** 경로 모양: 역슬래시 · 맥 한글(자모 분리) · 앞의 ./ */
const cleanPath = (n: string) => n.replace(/\\/g, '/').normalize('NFC').replace(/^(\.\/|\/)+/, '');

export function tidyResult<T>(texts: Record<string, string>, images: Record<string, T>, expect: TidyExpect): Tidied<T> {
  const fixes = new Set<string>();
  const fix = (s: string) => fixes.add(s);
  let t: Record<string, string> = {};
  let im: Record<string, T> = {};
  for (const [k, v] of Object.entries(texts)) {
    if (JUNK.test(k)) continue;
    const n = cleanPath(k);
    if (n !== k && /\\/.test(k)) fix('윈도 경로(\\)를 /로');
    else if (n !== k && n !== k.replace(/^(\.\/|\/)+/, '')) fix('맥에서 만든 한글 파일 이름');
    let body = v.replace(/^\uFEFF/, '');
    if (body.includes('\r')) { body = body.replace(/\r\n?/g, '\n'); fix('줄바꿈(CRLF)'); }
    t[n] = body;
  }
  for (const [k, v] of Object.entries(images)) if (!JUNK.test(k)) im[cleanPath(k)] = v;

  // 1. 폴더로 한 번 더 감싼 zip: 작업.json이 있는 폴더를 맨 위로. 작업.json이 없으면 모두가 들어 있는 폴더 하나를 벗긴다
  const all = () => [...Object.keys(t), ...Object.keys(im)];
  const strip = (prefix: string) => {
    const cut = <V,>(r: Record<string, V>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.startsWith(prefix) ? k.slice(prefix.length) : k, v]));
    t = cut(t); im = cut(im);
  };
  const jobAt = Object.keys(t).filter((k) => /(^|\/)작업\.json$/.test(k)).sort((a, b) => a.length - b.length)[0];
  if (jobAt && jobAt !== '작업.json') strip(jobAt.slice(0, -'작업.json'.length));
  else if (!jobAt) {
    const tops = new Set(all().map((k) => k.split('/')[0]!));
    const only = [...tops][0];
    if (tops.size === 1 && all().every((k) => k.includes('/')) && only && !/^\d+장$/.test(only) && !['쪽', '그림', '수업'].includes(only)) strip(`${only}/`);
  }
  // 2. 작업.json이 빠짐 → 맡긴 일이 하나뿐이니 보낸 것으로 채운다 (다른 번호가 적혀 있으면 그대로 두어 검사가 거절한다)
  if (t['작업.json'] === undefined) { t['작업.json'] = expect.job; fix('작업.json이 빠져 맡긴 것으로 채움'); }

  // 3. 파일 이름
  const rename = (from: string, to: string, why: string) => {
    if (from === to || t[to] !== undefined) return;
    t[to] = t[from]!; delete t[from]; fix(why);
  };
  if (expect.kind === '만들기') {
    const chapters = expect.chapters ?? [];
    for (const k of Object.keys(t)) {
      const parts = k.split('/');
      // 장 폴더: 07장 · 제7장 · ch7 · chapter 7 · 7 → 7장 (맡긴 장일 때만)
      if (parts.length >= 2 && !chapters.includes(parts[0]!)) {
        const m = /^(?:제\s*)?0*(\d+)\s*장?$|^ch(?:apter)?[\s_-]*0*(\d+)$/i.exec(parts[0]!);
        const c = m && `${Number(m[1] ?? m[2])}장`;
        if (c && chapters.includes(c)) { const to = [c, ...parts.slice(1)].join('/'); rename(k, to, `장 폴더 이름 ${parts[0]} → ${c}`); parts[0] = c; }
      }
      const cur = parts.join('/');
      // 장이 하나뿐이면 맨 위에 둔 결과 파일을 그 장 폴더로
      const base = parts.at(-1)!;
      const dir = parts.length === 1 && chapters.length === 1 ? `${chapters[0]}/` : parts.slice(0, -1).map((x) => `${x}/`).join('');
      const inLecture = parts[0] === '수업';
      let name = base;
      const sam = /^(?:펫쌤|설명|수업)?[_\s-]*(딱쌤|다정쌤|야야쌤)\.(?:md|markdown|txt)$/.exec(base);
      if (sam) name = inLecture ? `수업_${sam[1]}.md` : `설명_${sam[1]}.md`;
      else if (/^뼈대\.(md|markdown|txt)$/.test(base)) name = '개념.md';
      else if (/^(개념|문제)\.(markdown|txt)$/.test(base)) name = base.replace(/\.(markdown|txt)$/, '.md');
      if (/^(교정|corrections?|fixes)\.json$/i.test(base)) name = '교정.json';
      const known = /^(개념\.md|문제\.md|설명_.+\.md|그림\.json|교정\.json)$/.test(name) || (inLecture && /^수업_.+\.md$/.test(name));
      if (!known) continue;
      const to = `${inLecture ? parts.slice(0, -1).map((x) => `${x}/`).join('') : dir}${name}`;
      if (to !== cur) rename(cur, to, base !== name ? `파일 이름 ${base} → ${name}` : `${name}을 ${chapters[0]} 폴더로`);
    }
  } else {
    for (const k of Object.keys(t)) {
      const m = /^(쪽\/.+\/)p(\d+)(?:\.(?:jpe?g|png))?\.(md|markdown|txt)$/.exec(k);
      if (m) rename(k, `${m[1]}p${m[2]!.padStart(4, '0')}.md`, '쪽 글 파일 이름(p146.md → p0146.md)');
    }
    // 그림 파일이 그림/ 밖에 있으면 그림/로
    for (const k of Object.keys(im)) if (!k.startsWith('그림/') && !k.startsWith('쪽/')) {
      const to = `그림/${k.split('/').pop()}`;
      if (im[to] === undefined) { im[to] = im[k]!; delete im[k]; fix('그림 파일을 그림/ 폴더로'); }
    }
  }

  // 4. JSON: ```json 감싸기 · 끝 쉼표 · 영어 키 · 자리 모양
  for (const k of Object.keys(t)) {
    if (!/(^|\/)(쪽|그림)\.json$/.test(k)) continue;
    const r = tidyJson(t[k]!);
    if (r.fixes.length) { t[k] = r.text; r.fixes.forEach(fix); }
  }
  for (const k of Object.keys(t)) {
    if (!/(^|\/)교정\.json$/.test(k)) continue;
    const r = tidyFixJson(t[k]!);
    if (r.fixes.length) { t[k] = r.text; r.fixes.forEach(fix); }
  }

  // 5. 그림 표시 fig:C7-03.png → fig:c7-03, 출처 {교재 279, 281} → {교재 279, 교재 281}
  for (const k of Object.keys(t)) {
    if (!/\.md$/.test(k)) continue;
    let s = t[k]!.replace(/\]\(fig:([^)\s]+)\)/g, (all, key: string) => {
      const n = figKey(key);
      if (n !== key) { fix('그림 키 모양(대문자·확장자)'); return `](fig:${n})`; }
      return all;
    });
    if (/(^|\/)개념\.md$/.test(k)) s = s.replace(/^((?:#{1,6}[ \t]+.*?|▸[ \t]+\S+)[ \t]*)\{([^}]*)\}[ \t]*$/gm, (all, head: string, src: string) => {
      const out = fillSources(src);
      if (out !== src) { fix('출처 쪽 앞에 자료 이름'); return `${head}{${out}}`; }
      return all;
    });
    t[k] = s;
  }
  return { texts: t, images: im, fixes: [...fixes] };
}

/** 그림 키: 소문자, 확장자 없이 */
export const figKey = (key: string) => key.trim().toLowerCase().replace(/\.(png|jpe?g|webp)$/, '');

/** "교재 279, 281-283" → "교재 279, 교재 281-283" (자료 이름이 빠진 쪽은 앞 자료 이름) */
export function fillSources(src: string): string {
  let last = '';
  const parts = src.split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const named = /^(\S+)\s+\d/.exec(x);
    if (named && !/^\d/.test(named[1]!)) { last = named[1]!; return x; }
    return /^\d+(\s*[-–]\s*\d+)?$/.test(x) && last ? `${last} ${x}` : x;
  });
  const joined = parts.join(', ');
  return joined === src.split(',').map((x) => x.trim()).filter(Boolean).join(', ') ? src : joined;
}

const KEYS: Record<string, string> = {
  name: '이름', file: '파일', page: '쪽', pdf_page: '쪽', printed: '찍힌쪽', printed_page: '찍힌쪽', '찍힌 쪽': '찍힌쪽',
  chapter: '장', chapter_title: '장제목', '장 제목': '장제목', bbox: '자리', box: '자리', position: '자리', rect: '자리',
  content: '내용', description: '내용', original: '원래', caption: '제목', title: '제목',
};

/** 쪽.json · 그림.json 하나를 고친다 */
export function tidyJson(text: string): { text: string; fixes: string[] } {
  const fixes: string[] = [];
  let s = text.replace(/^\uFEFF/, '').trim();
  const fence = /^```[a-z]*\s*\n([\s\S]*?)\n```$/i.exec(s);
  if (fence) { s = fence[1]!; fixes.push('JSON을 ``` 로 감쌈'); }
  let data: unknown;
  try { data = JSON.parse(s); }
  catch {
    const loose = s.replace(/,\s*([\]}])/g, '$1');
    try { data = JSON.parse(loose); fixes.push('JSON 끝 쉼표'); }
    catch { return { text, fixes: [] }; }
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const arr = Object.values(data).find(Array.isArray);
    if (arr) { data = arr; fixes.push('JSON 목록을 한 겹 감쌈'); }
    else { data = [data]; fixes.push('JSON 한 줄을 목록으로'); }
  }
  if (!Array.isArray(data)) return { text, fixes: [] };
  const rows = data.map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
      const key = KEYS[k.toLowerCase()] ?? k;
      if (key !== k) fixes.push('JSON 영어 키(name·page·bbox …)');
      out[key] = v;
    }
    if ('자리' in out) {
      const box = tidyBox(out['자리']);
      if (box && JSON.stringify(box) !== JSON.stringify(out['자리'])) { out['자리'] = box; fixes.push('그림 자리 숫자 모양'); }
    }
    if (typeof out['이름'] === 'string' && figKey(out['이름']) !== out['이름']) { out['이름'] = figKey(out['이름']); fixes.push('그림 키 모양(대문자·확장자)'); }
    return out;
  });
  return { text: fixes.length ? JSON.stringify(rows, null, 1) : text, fixes: [...new Set(fixes)] };
}

/**
 * 교정.json 하나를 고친다: ``` 감싸기 · 끝 쉼표 · 목록 모양 [{"번호", "고친 글"}] · 한 겹 더 감싼 {"교정": {…}} → {"번호": "고친 글"}.
 * 값이 글이 아닌 칸은 그대로 둔다(검사가 그 칸만 뺀다).
 */
export function tidyFixJson(text: string): { text: string; fixes: string[] } {
  const fixes: string[] = [];
  let s = text.replace(/^\uFEFF/, '').trim();
  const fence = /^```[a-z]*\s*\n([\s\S]*?)\n```$/i.exec(s);
  if (fence) { s = fence[1]!; fixes.push('JSON을 ``` 로 감쌈'); }
  let data: unknown;
  try { data = JSON.parse(s); }
  catch {
    try { data = JSON.parse(s.replace(/,\s*([\]}])/g, '$1')); fixes.push('JSON 끝 쉼표'); }
    catch { return { text, fixes: [] }; }
  }
  if (Array.isArray(data)) {
    const out: Record<string, unknown> = {};
    for (const row of data) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const id = r['번호'] ?? r['id'] ?? r['key'];
      const v = r['고친 글'] ?? r['고친글'] ?? r['값'] ?? r['value'] ?? r['fix'] ?? r['text'];
      if (typeof id === 'string') out[id] = v;
    }
    data = out;
    fixes.push('교정 목록 모양([{번호, 고친 글}])을 {번호: 고친 글}로');
  } else if (data && typeof data === 'object') {
    const vals = Object.values(data);
    if (vals.length === 1 && vals[0] && typeof vals[0] === 'object' && !Array.isArray(vals[0])) { data = vals[0]; fixes.push('교정 JSON을 한 겹 감쌈'); }
  }
  return { text: fixes.length ? JSON.stringify(data, null, 1) : text, fixes };
}

/** 자리: "80,420,930,760" · {x0,y0,x1,y1} · {left,top,right,bottom} · 0~1 비율 → [왼, 위, 오른, 아래] 0~1000 */
export function tidyBox(v: unknown): number[] | null {
  let nums: number[] | null = null;
  if (Array.isArray(v)) nums = v.map(Number);
  else if (typeof v === 'string') nums = v.replace(/[[\]()]/g, '').split(/[\s,]+/).filter(Boolean).map(Number);
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const pick = (...ks: string[]) => Number(ks.map((k) => o[k]).find((x) => x !== undefined));
    nums = [pick('x0', 'left', 'l'), pick('y0', 'top', 't'), pick('x1', 'right', 'r'), pick('y1', 'bottom', 'b')];
  }
  if (!nums || nums.length !== 4 || nums.some((x) => !Number.isFinite(x))) return null;
  if (nums.every((x) => x >= 0 && x <= 1) && nums.some((x) => x > 0 && x < 1)) nums = nums.map((x) => Math.round(x * 1000));
  return nums;
}
