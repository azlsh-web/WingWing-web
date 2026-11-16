/**
 * ② 가공 — 원초 자료를 모든 과목이 같은 모양의 '가공 데이터'(workbench.processed)로 (ChatGPT 전용, DECISIONS 2026-11-15).
 *   차례 읽기: 교재 앞쪽(차례) → 장 목록·장마다 책 쪽 범위·pageOffset·장마다 강의노트·장이 아닌 노트
 *   쪽 읽기:   장 쪽(스캔)·사진·스캔 기출 → 쪽 글·그림 위치(자르기는 브라우저가)·기출 글
 * 교재가 없고 글자 PDF·md 강의노트만 있는 과목(오픈소스SW입문)은 ②가 필요 없다 — 노트 하나 = 장 하나(make_zip add_new_notes와 같은 규칙).
 * 여기는 순수 함수만. 쪽 그림 그리기·zip 묶기·올리기는 화면(MakePage)이 한다.
 */
import type { Id, Material } from '../../../types/schema';
import { IMAGE } from './judge';
import { byChapter, chapterNum, type ProcChapter, type ProcFigure, type Processed, type ReadBatch } from './workbench';

export const PROCESS_AI = { name: 'ChatGPT', url: 'https://chatgpt.com/' } as const;

/** 쪽당 글자가 이보다 적으면 스캔본 (subject/magic/extract SPARSE_CHARS_PER_PAGE와 같다) */
const SPARSE = 40;
const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';
export const isImage = (m: Pick<Material, 'name'>) => IMAGE.test(ext(m.name));
export const isPdf = (m: Pick<Material, 'name'>) => ext(m.name) === 'pdf';
/** 글자 수를 모르면(예전 자료) 스캔본으로 보지 않는다 — 사이트 업로드·CLI 등록은 늘 pageChars를 채운다 */
export const isScanned = (m: Pick<Material, 'name' | 'pageCount' | 'pageChars'>) =>
  isPdf(m) && !!m.pageChars && m.pageChars.reduce((n, c) => n + c, 0) < Math.max(1, m.pageCount) * SPARSE;
/** ChatGPT가 읽어야 하는 자료인가 (교재는 장 쪽만 따로) */
const needsReading = (m: Material) => isImage(m) || (isScanned(m) && m.kind !== 'textbook');

/** 장이 아닌 강의노트로 보이는 이름 (강의 개요 등) — 화면에서 바꿀 수 있다 */
const NOT_CHAPTER = /개요|소개|오리엔테이션|syllabus|introduction|orientation|^0+[_\s-]/i;

/** 처음 본 자료에 짧은 이름(출처 {교재 140}의 '교재')을 붙인다. 한번 붙인 이름은 바꾸지 않는다(결과 파일이 그 이름을 쓴다) */
export function assignShorts(p: Processed, mats: Material[]): Processed {
  const used = new Set(Object.values(p.materials).map((m) => m.short));
  const materials = { ...p.materials };
  const base: Record<string, string> = { textbook: '교재', slides: '노트', 'past-exam': '기출', other: '기타' };
  for (const m of [...mats].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (materials[m.id]) continue;
    const b = base[m.kind] ?? '자료';
    let short = b === '교재' && !used.has('교재') ? '교재' : '';
    for (let n = 1; !short; n++) if (!used.has(`${b}${n}`)) short = `${b}${n}`;
    used.add(short);
    materials[m.id] = { materialId: m.id, short, ...(m.pageOffset !== undefined ? { pageOffset: m.pageOffset } : {}) };
  }
  return { ...p, materials };
}

export const hasTextbook = (mats: Material[]) => mats.some((m) => m.kind === 'textbook');

/**
 * 교재가 없는 과목: 장이 아닌 것 빼고 강의노트(글자 PDF·md)마다 새 장. 이미 장에 붙은 노트는 그대로.
 * 출처 범위 = 노트 전체 쪽, 그림 = 슬라이드 쪽 전체.
 */
export function autoChapters(p: Processed, mats: Material[]): Processed {
  if (hasTextbook(mats)) return p;
  const chapters = { ...p.chapters };
  const notChapters = [...p.notChapters];
  const taken = new Set(Object.values(chapters).map((c) => c.noteId));
  let n = Math.max(0, ...Object.keys(chapters).map(chapterNum).filter((x) => !Number.isNaN(x)));
  const notes = mats.filter((m) => m.kind === 'slides' && !isImage(m) && !isScanned(m)).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  for (const m of notes) {
    if (taken.has(m.id) || notChapters.includes(m.id)) continue;
    if (NOT_CHAPTER.test(m.name)) { notChapters.push(m.id); continue; }
    n++;
    const short = p.materials[m.id]?.short ?? `노트${n}`;
    chapters[`${n}장`] = { key: `${n}장`, title: m.name.replace(/\.[^.]+$/, ''), ranges: { [short]: { from: 1, through: Math.max(1, m.pageCount) } }, noteId: m.id, make: true, lectures: [] };
  }
  return { ...p, chapters, notChapters };
}

export type ProcessState = {
  /** 차례 읽기가 필요하다 (교재가 있는데 아직 안 함) */
  toc: boolean;
  /** 쪽 읽기가 남은 것: 교재 장 쪽 수, 통째로 읽을 자료 수 */
  pages: number;
  whole: number;
};

/** 장 쪽 중 아직 안 읽은 PDF 쪽 (스캔 교재만 — 글자 교재는 쪽 글이 이미 있다) */
function unreadPages(p: Processed, m: Material, ch: ProcChapter): number[] {
  const short = p.materials[m.id]?.short;
  const r = short ? ch.ranges[short] : undefined;
  if (!r || !isScanned(m)) return [];
  const off = p.materials[m.id]?.pageOffset ?? 0;
  const out: number[] = [];
  for (let b = r.from; b <= r.through; b++) {
    const pdf = b + off;
    if (pdf >= 1 && pdf <= m.pageCount && p.pageText[m.id]?.[String(pdf)] === undefined) out.push(pdf);
  }
  return out;
}

export function processState(p: Processed, mats: Material[]): ProcessState {
  const toc = hasTextbook(mats) && !p.tocDone;
  let pages = 0;
  if (!toc) for (const ch of Object.values(p.chapters)) if (ch.make) for (const m of mats) if (m.kind === 'textbook') pages += unreadPages(p, m, ch).length;
  const whole = mats.filter((m) => needsReading(m) && !p.readIds.includes(m.id) && !p.notChapters.includes(m.id)).length;
  return { toc, pages, whole };
}

// ───────── 차례 읽기 ─────────

/** 차례가 있을 법한 앞쪽 */
export const TOC_PAGES = 24;

/**
 * 차례 읽기 zip에 넣을 교재 쪽 (스캔이면 그림으로, 글자면 글로): 앞쪽 + 쪽 번호가 찍혔을 본문 쪽 셋(35·55·75%)
 * 2026-11-16 v2 2회차: 앞쪽만 보낸 ChatGPT가 pageOffset을 10으로 틀렸다(맞는 값 8) — 본문 쪽에서 짝을 읽어 확인하게
 */
export const tocPages = (m: Material) => {
  const front = Array.from({ length: Math.min(TOC_PAGES, m.pageCount) }, (_, i) => i + 1);
  const mid = [0.35, 0.55, 0.75].map((r) => Math.round(m.pageCount * r)).filter((p) => p > TOC_PAGES && p <= m.pageCount);
  return [...new Set([...front, ...mid])];
};

export function tocReadme(subject: string, p: Processed, mats: Material[]): string {
  const books = mats.filter((m) => m.kind === 'textbook');
  const notes = mats.filter((m) => m.kind === 'slides');
  const list = [
    ...books.map((m) => `- 교재 \`${p.materials[m.id]!.short}\` — ${m.name}, PDF ${m.pageCount}쪽${isScanned(m) ? ' (스캔본: `' + p.materials[m.id]!.short + '/p0001.jpg`…가 앞쪽 그림)' : ' (앞쪽 글: `' + p.materials[m.id]!.short + '/차례.md`)'}`),
    ...notes.map((m) => `- 강의노트 \`${m.name}\` — ${m.pageCount}쪽`),
  ];
  return `# 이 zip을 받은 AI(${PROCESS_AI.name})에게 — 이 파일이 지시의 전부입니다

사람은 이 zip만 올리고 아무 말도 하지 않습니다. 묻거나 요약하지 말고, 이 파일대로 바로 끝까지 해 주세요.
(이 작업은 ${PROCESS_AI.name} 전용입니다. 결과 모양이 정해져 있어 다른 AI의 결과와 섞지 않습니다.)

## 할 일: ${subject} 교재의 차례 읽기

자료
${list.join('\n')}
${notes.length ? '\n강의노트마다 앞부분은 `강의노트/<이름>.md`에 있습니다(제목을 보고 어느 장인지 정합니다).\n' : ''}
1. 교재 앞쪽에서 **차례**를 찾아, 장마다 번호·제목·**책에 찍힌 첫 쪽**을 읽습니다.
2. 장의 끝 쪽 = 다음 장 첫 쪽 − 1. 마지막 장은 찾아보기·부록 바로 앞까지.
3. **쪽 번호 짝** — 그림 파일 이름의 숫자가 PDF 쪽입니다. 본문 쪽(뒤쪽 그림 \`p0183.jpg\` 같은 것) 아래·위에 **찍힌 책 쪽 번호**를 읽어, 서로 다른 쪽 **3군데**의 [PDF 쪽, 책 쪽] 짝을 \`pageCheck\`에 적습니다. 장 첫 쪽·사진만 있는 쪽처럼 번호가 안 보이는 쪽은 쓰지 않습니다.
   **pageOffset** = PDF 쪽 − 책 쪽 (세 짝 모두 같아야 합니다. 다르면 다시 읽습니다).
4. 강의노트마다 어느 장의 노트인지 정합니다. 장이 아닌 노트(강의 개요·오리엔테이션 등)는 \`notChapters\`에.
5. 강의노트 안에서 필기로 옮기지 않을 묶음 제목(연습문제·요약 등)이 있으면 장의 \`skip\`에.

## 돌려주는 것 — \`가공_차례.json\` 파일 하나

\`\`\`json
{
  "pageOffset": { "교재": 8 },
  "pageCheck": { "교재": [[183, 175], [287, 279], [392, 384]] },
  "chapters": [
    { "key": "7장", "title": "진화 사상과 소진화", "textbook": { "교재": { "from": 138, "through": 155 } }, "note": "7장.md", "skip": ["교재 연습문제"] }
  ],
  "notChapters": ["00_강의개요.pdf"]
}
\`\`\`
- \`key\`는 "<장 번호>장". 교재의 **모든 장**을 적습니다(수업에서 다룰 장은 사람이 고릅니다). 노트가 없는 장은 \`note\`를 빼요.
- 쪽은 모두 **책에 찍힌 쪽 번호**(pageOffset·pageCheck의 첫 숫자만 PDF 기준).
- 장의 끝 쪽을 모르면 \`through\`를 빼도 됩니다(사이트가 다음 장 첫 쪽 − 1로 채웁니다). 첫 쪽이 로마 숫자(x·xii)처럼 숫자가 아니면 \`from\`을 빼요(앞 장 끝 쪽 + 1로 채웁니다).
- 결과는 **파일로** 돌려줍니다(코드 실행으로 \`가공_차례.json\`을 쓰고 다운로드 링크). 파일을 만들 수 없으면 JSON만 코드 블록 하나로 답합니다. 다른 말은 쓰지 않습니다.
`;
}

/** AI 답(파일 글 또는 채팅 글)에서 JSON 하나를 꺼낸다 */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1]! : text;
  const a = body.indexOf('{');
  const b = body.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('JSON을 찾지 못했어요');
  return JSON.parse(body.slice(a, b + 1));
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const intOf = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? Number(v) : null);

/** 차례 읽기 결과를 가공 데이터에 넣는다. problems가 있으면 넣지 않는다 */
export function applyToc(text: string, p: Processed, mats: Material[]): { processed: Processed; problems: string[] } {
  const problems: string[] = [];
  let data: unknown;
  try { data = extractJson(text); } catch (e) { return { processed: p, problems: [(e as Error).message] }; }
  if (!isObj(data) || !Array.isArray(data.chapters)) return { processed: p, problems: ['"chapters" 목록이 없어요'] };
  const shortToId = new Map(Object.values(p.materials).map((m) => [m.short, m.materialId]));
  const books = mats.filter((m) => m.kind === 'textbook');
  const materials = { ...p.materials };
  if (isObj(data.pageOffset)) {
    for (const [short, v] of Object.entries(data.pageOffset)) {
      const id = shortToId.get(short);
      const n = intOf(v);
      if (!id || !books.some((m) => m.id === id)) problems.push(`pageOffset: 모르는 교재 "${short}"`);
      else if (n === null || Math.abs(n) > 2000) problems.push(`pageOffset ${short}: 숫자가 아니에요`);
      else materials[id] = { ...materials[id]!, pageOffset: n };
    }
  }
  // 쪽 번호 짝으로 pageOffset을 확인한다 — 짝끼리 다르거나 pageOffset과 다르면 받지 않는다
  for (const m of books) {
    const short = materials[m.id]!.short;
    const pairs = isObj(data.pageCheck) && Array.isArray(data.pageCheck[short]) ? (data.pageCheck[short] as unknown[]) : [];
    const offs = pairs.map((x) => (Array.isArray(x) && x.length === 2 && intOf(x[0]) !== null && intOf(x[1]) !== null ? intOf(x[0])! - intOf(x[1])! : null)).filter((x): x is number => x !== null);
    if (offs.length < 2) { if (isScanned(m)) problems.push(`pageCheck ${short}: [PDF 쪽, 책 쪽] 짝이 2개 이상 있어야 해요`); continue; }
    if (new Set(offs).size > 1) { problems.push(`pageCheck ${short}: 짝마다 차이가 달라요 (${offs.join(', ')}) — 쪽 번호를 다시 읽어야 해요`); continue; }
    const given = materials[m.id]!.pageOffset;
    if (given !== undefined && given !== offs[0] && isObj(data.pageOffset) && data.pageOffset[short] !== undefined) problems.push(`pageOffset ${short}: ${given}인데 쪽 번호 짝으로는 ${offs[0]}이에요`);
    else materials[m.id] = { ...materials[m.id]!, pageOffset: offs[0]! };
  }
  const byName = new Map(mats.filter((m) => m.kind === 'slides').map((m) => [m.name, m.id]));
  // 끝 쪽이 빠진 장: 같은 교재의 다음 장 첫 쪽 − 1, 마지막 장은 책 끝 (2회차: 19장 through가 null)
  const starts: { key: string; short: string; from: number }[] = [];
  for (const c of data.chapters) if (isObj(c) && typeof c.key === 'string' && isObj(c.textbook)) for (const [short, r] of Object.entries(c.textbook)) { const f = isObj(r) ? intOf(r.from) : null; if (f !== null) starts.push({ key: c.key, short, from: f }); }
  const endOf = (short: string, from: number) => {
    const next = starts.filter((x) => x.short === short && x.from > from).sort((a, b) => a.from - b.from)[0];
    if (next) return next.from - 1;
    const m = books.find((x) => x.id === shortToId.get(short));
    return m ? m.pageCount - (materials[m.id]?.pageOffset ?? 0) : null;
  };
  const ends: { short: string; through: number }[] = [];
  for (const c of data.chapters) if (isObj(c) && isObj(c.textbook)) for (const [short, r] of Object.entries(c.textbook)) { const t = isObj(r) ? intOf(r.through) : null; if (t !== null) ends.push({ short, through: t }); }
  const startOf = (short: string, through: number) => Math.max(0, ...ends.filter((x) => x.short === short && x.through < through).map((x) => x.through)) + 1;
  const noteId = (name: unknown) => (typeof name === 'string' ? byName.get(name) ?? byName.get(name.replace(/\.md$/, '')) ?? [...byName].find(([n]) => n.replace(/\.[^.]+$/, '') === name.replace(/\.[^.]+$/, ''))?.[1] : undefined);
  const chapters: Record<string, ProcChapter> = {};
  data.chapters.forEach((c, i) => {
    if (!isObj(c) || typeof c.key !== 'string' || !/^\d+장$/.test(c.key)) { problems.push(`chapters[${i}]: key가 "7장" 모양이 아니에요`); return; }
    const ranges: ProcChapter['ranges'] = {};
    if (isObj(c.textbook)) for (const [short, r] of Object.entries(c.textbook)) {
      const t0 = isObj(r) ? intOf(r.through) : null;
      // 첫 쪽이 숫자가 아니면(차례에 로마 숫자 "X"로 찍힌 1장 — 리허설 3회차) 앞 장 끝 쪽 + 1, 첫 장이면 1
      const from = (isObj(r) ? intOf(r.from) : null) ?? (t0 === null ? null : startOf(short, t0));
      const through = t0 ?? (from === null ? null : endOf(short, from));
      const id = shortToId.get(short);
      const m = books.find((x) => x.id === id);
      if (!m) { problems.push(`${c.key}: 모르는 교재 "${short}"`); continue; }
      if (from === null || through === null || from > through) { problems.push(`${c.key}: 쪽 범위가 이상해요`); continue; }
      const off = materials[m.id]?.pageOffset ?? 0;
      if (through + off > m.pageCount) problems.push(`${c.key}: ${through}쪽(PDF ${through + off})이 교재(${m.pageCount}쪽)보다 뒤예요`);
      ranges[short] = { from, through };
    }
    const nid = c.note === undefined || c.note === null ? undefined : noteId(c.note);
    if (c.note !== undefined && c.note !== null && !nid) problems.push(`${c.key}: 모르는 강의노트 "${String(c.note)}"`);
    const old = p.chapters[c.key];
    chapters[c.key] = {
      key: c.key,
      title: typeof c.title === 'string' ? c.title : c.key,
      ranges,
      ...(nid ? { noteId: nid } : {}),
      ...(Array.isArray(c.skip) ? { skip: c.skip.filter((x): x is string => typeof x === 'string') } : {}),
      // 노트가 있는 장만 기본으로 만든다 (사람이 바꿀 수 있고, 다시 받아도 고른 것은 그대로)
      make: old?.make ?? !!nid,
      lectures: old?.lectures ?? [],
      ...(old?.extraIds ? { extraIds: old.extraIds } : {}),
    };
  });
  const notChapters = Array.isArray(data.notChapters) ? data.notChapters.map(noteId).filter((x): x is Id => !!x) : [];
  if (!Object.keys(chapters).length) problems.push('장이 하나도 없어요');
  if (problems.length) return { processed: p, problems };
  return { processed: { ...p, materials, chapters: { ...p.chapters, ...chapters }, notChapters: [...new Set([...p.notChapters, ...notChapters])], tocDone: true }, problems };
}

// ───────── 쪽 읽기 ─────────

/** 한 번에 맡길 쪽 수 (많으면 ChatGPT가 앞부분만 읽고 끝낸다) */
export const READ_PAGES = 30;
export const READ_WHOLE = 15;

/** 다음 쪽 읽기 묶음: 장 순서로 쪽을 READ_PAGES까지(장은 쪼개지 않음, 첫 장은 크더라도 통째로), 그다음 사진·스캔 자료 */
export function nextReadBatch(p: Processed, mats: Material[], run: number): ReadBatch | null {
  const pages: ReadBatch['pages'] = [];
  let count = 0;
  for (const key of Object.keys(p.chapters).sort(byChapter)) {
    const ch = p.chapters[key]!;
    if (!ch.make) continue;
    for (const m of mats.filter((x) => x.kind === 'textbook')) {
      const left = unreadPages(p, m, ch);
      if (!left.length) continue;
      if (count && count + left.length > READ_PAGES) break;
      pages.push({ materialId: m.id, chapter: key, pdfPages: left });
      count += left.length;
    }
    if (count >= READ_PAGES) break;
  }
  const whole = mats.filter((m) => needsReading(m) && !p.readIds.includes(m.id) && !p.notChapters.includes(m.id)).slice(0, READ_WHOLE).map((m) => m.id);
  return pages.length || whole.length ? { run, pages, whole } : null;
}

/** zip 안 이름: 교재 쪽 = <교재>/p0146.jpg, 통째 자료 = 자료/<짧은 이름>/<원래 이름 또는 p0001.jpg> */
export const pageFile = (short: string, pdfPage: number) => `${short}/p${String(pdfPage).padStart(4, '0')}.jpg`;
export const wholeDir = (short: string) => `자료/${short}`;

export function readReadme(subject: string, batch: ReadBatch, p: Processed, mats: Material[]): string {
  const name = (id: Id) => mats.find((m) => m.id === id);
  const chapterKeys = Object.keys(p.chapters).filter((k) => p.chapters[k]!.make).sort(byChapter);
  const pageLines = batch.pages.map((b) => {
    const s = p.materials[b.materialId]!.short;
    const off = p.materials[b.materialId]!.pageOffset ?? 0;
    return `- ${b.chapter} ${p.chapters[b.chapter]?.title ?? ''}: \`${s}/\` PDF ${b.pdfPages[0]}~${b.pdfPages.at(-1)}쪽 (책 ${b.pdfPages[0]! - off}~${b.pdfPages.at(-1)! - off}쪽)`;
  });
  const wholeLines = batch.whole.map((id) => `- \`${wholeDir(p.materials[id]!.short)}/\` — ${name(id)?.name} (${({ textbook: '교재', slides: '강의노트', 'past-exam': '기출', other: '기타' } as Record<string, string>)[name(id)?.kind ?? 'other']})`);
  return `# 이 zip을 받은 AI(${PROCESS_AI.name})에게 — 이 파일이 지시의 전부입니다

사람은 이 zip만 올리고 아무 말도 하지 않습니다. 묻거나 요약하지 말고, 이 파일대로 바로 끝까지 해 주세요.
(이 작업은 ${PROCESS_AI.name} 전용입니다.)

## 할 일: ${subject} — 스캔 쪽·사진 읽기 (맡김 ${batch.run})

zip 안의 jpg는 **쪽 그림**입니다. 그림을 직접 **눈으로 보고** 읽습니다(글자 인식 프로그램 결과를 그대로 쓰지 않습니다).
zip을 열어도 그림을 볼 수 없으면, 사람에게 "zip 옆에 받은 쪽 PDF를 올려 주세요"라고 한 줄만 말하고 멈춥니다.

${pageLines.length ? `### 교재 장 쪽\n${pageLines.join('\n')}\n\n1. 쪽마다 **본문 글을 빠짐없이** 옮깁니다(머리말·쪽 번호·장식 글은 뺍니다). 제목은 \`#\` 단계로, 굵은 글씨는 \`**\`로, 표는 마크다운 표로.\n2. 쪽 안의 **그림 M.N**(사진·도표·그래프, 표는 아님)마다 위치를 0~1000 비율로 적습니다: \`box: [왼, 위, 오른, 아래]\` (쪽 왼쪽 위 = 0,0, 오른쪽 아래 = 1000,1000). 그림 아래 설명 글(캡션)은 상자에 넣지 않고 \`caption\`에 옮깁니다. 여러 쪽에 걸친 그림은 쪽마다 따로.\n3. 장 끝 **연습문제·확인 문제**는 \`exercises\`에 장마다 글로 옮깁니다(번호·보기 그대로).\n` : ''}
${wholeLines.length ? `### 사진·스캔 자료\n${wholeLines.join('\n')}\n\n- 자료마다 보이는 글을 모두 옮기고, 어느 장 내용인지 \`chapter\`를 정합니다(장 목록: ${chapterKeys.join(', ') || '없음'}, 모르면 null).\n- 기출·퀴즈는 문제·보기·정답 표시를 그대로 옮기고 \`kind: "exam"\`, 슬라이드·필기 사진은 \`"note"\`, 나머지는 \`"other"\`.\n` : ''}
## 돌려주는 것 — \`가공_쪽.json\` 파일 하나

\`\`\`json
{
  "pages": { "교재": { "146": "## 7.1 진화사상의 발전\\n유럽인들은 …" } },
  "figures": [ { "chapter": "7장", "label": "그림 7.1", "material": "교재", "pdfPage": 146, "box": [80, 420, 930, 760], "caption": "커다란 날지 못하는 새들" } ],
  "exercises": { "7장": "1. 다음 중 …\\n① … ② …" },
  "files": { "자료/기출1/퀴즈1.jpg": { "chapter": "7장", "kind": "exam", "text": "…" } }
}
\`\`\`
- \`pages\`의 열쇠는 **PDF 쪽**(파일 이름의 숫자)입니다. 받은 쪽은 **모두** 적습니다(빈 쪽은 "").
- \`files\`의 열쇠는 zip 안 경로 그대로. 여러 쪽짜리 자료는 쪽 그림마다 따로 적습니다.
- 결과는 **파일로** 돌려줍니다(코드 실행으로 \`가공_쪽.json\`을 쓰고 다운로드 링크). 너무 길어 한 번에 못 끝내면 끝낸 쪽까지 파일로 주고 남은 쪽을 한 줄로 말합니다. 파일을 만들 수 없으면 JSON만 코드 블록 하나로 답합니다.
`;
}

/** 그림 이름 "그림 7.1" → 키 c7-01 (장 안에서 겹치면 뒤에 -2) */
export function figureKey(chapter: string, label: string, taken: Set<string>): string {
  const n = chapterNum(chapter);
  const m = /(\d+)\s*[.-]\s*(\d+)\s*([a-z])?/i.exec(label);
  let key = m ? `c${n}-${m[2]!.padStart(2, '0')}${m[3]?.toLowerCase() ?? ''}` : `c${n}-f${taken.size + 1}`;
  for (let i = 2; taken.has(key); i++) key = `${key.replace(/~\d+$/, '')}~${i}`;
  taken.add(key);
  return key;
}

/**
 * 쪽 읽기 결과 → 가공 데이터. 새 그림은 assetId 없이 넣는다(화면이 잘라 올린 뒤 채운다).
 * 이 묶음에서 받기로 한 쪽·자료 중 빠진 것은 problems — 넣긴 하되(받은 것까지) 다음 묶음에 다시 들어간다.
 */
export function applyRead(text: string, batch: ReadBatch, p: Processed, mats: Material[]): { processed: Processed; problems: string[]; newFigures: ProcFigure[] } {
  const problems: string[] = [];
  let data: unknown;
  try { data = extractJson(text); } catch (e) { return { processed: p, problems: [(e as Error).message], newFigures: [] }; }
  if (!isObj(data)) return { processed: p, problems: ['JSON 객체가 아니에요'], newFigures: [] };
  const pageText = { ...p.pageText };
  const pages = isObj(data.pages) ? data.pages : {};
  for (const b of batch.pages) {
    const short = p.materials[b.materialId]!.short;
    const got = isObj(pages[short]) ? (pages[short] as Record<string, unknown>) : {};
    const mine = { ...(pageText[b.materialId] ?? {}) };
    const missing: number[] = [];
    for (const pg of b.pdfPages) {
      const t = got[String(pg)];
      if (typeof t === 'string') mine[String(pg)] = t;
      else missing.push(pg);
    }
    pageText[b.materialId] = mine;
    if (missing.length) problems.push(`${b.chapter}: ${missing.length}쪽을 못 받았어요 (PDF ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ' …' : ''}) — 다음 묶음에 다시 넣어요`);
  }

  // 그림: 이 묶음의 쪽에 있는 것만
  const asked = new Map<string, ReadBatch['pages'][number]>(batch.pages.flatMap((b) => b.pdfPages.map((pg) => [`${p.materials[b.materialId]!.short}:${pg}`, b] as const)));
  const taken = new Set(p.figures.map((f) => f.key));
  const newFigures: ProcFigure[] = [];
  const figures = p.figures.filter((f) => !batch.pages.some((b) => b.chapter === f.chapter && b.pdfPages.includes(f.pdfPage) && p.materials[b.materialId]!.short === f.material));
  for (const [i, f] of (Array.isArray(data.figures) ? data.figures : []).entries()) {
    if (!isObj(f)) continue;
    const pg = intOf(f.pdfPage);
    const short = typeof f.material === 'string' ? f.material : '';
    const b = asked.get(`${short}:${pg}`);
    if (!b || pg === null) { problems.push(`figures[${i}]: 맡긴 쪽이 아니에요 (${short} ${String(f.pdfPage)})`); continue; }
    const box = Array.isArray(f.box) && f.box.length === 4 ? f.box.map(intOf) : null;
    if (!box || box.some((x) => x === null || x < 0 || x > 1000) || box[0]! >= box[2]! || box[1]! >= box[3]!) { problems.push(`figures[${i}]: box가 0~1000 [왼, 위, 오른, 아래]가 아니에요`); continue; }
    const chapter = typeof f.chapter === 'string' && p.chapters[f.chapter] ? f.chapter : b.chapter;
    const label = typeof f.label === 'string' ? f.label : '';
    const fig: ProcFigure = { key: figureKey(chapter, label, taken), chapter, material: short, pdfPage: pg, box: box as [number, number, number, number], caption: [label, typeof f.caption === 'string' ? f.caption : ''].filter(Boolean).join(' ') };
    figures.push(fig);
    newFigures.push(fig);
  }

  const exercises = { ...p.exercises };
  if (isObj(data.exercises)) for (const [k, v] of Object.entries(data.exercises)) if (typeof v === 'string' && v.trim() && p.chapters[k]) exercises[k] = v.trim();

  // 통째 자료: 파일마다 글·장·종류
  const chapters = { ...p.chapters };
  const readIds = [...p.readIds];
  const files = isObj(data.files) ? data.files : {};
  for (const id of batch.whole) {
    const short = p.materials[id]!.short;
    const entries = Object.entries(files).filter(([k]) => k.startsWith(`${wholeDir(short)}/`));
    if (!entries.length) { problems.push(`${mats.find((m) => m.id === id)?.name ?? short}: 결과가 없어요 — 다음 묶음에 다시 넣어요`); continue; }
    const texts: Record<string, string> = {};
    let chapter: string | null = null;
    let kind = 'other';
    entries.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).forEach(([, v], i) => {
      if (!isObj(v)) return;
      texts[String(i + 1)] = typeof v.text === 'string' ? v.text : '';
      if (typeof v.chapter === 'string' && p.chapters[v.chapter]) chapter = v.chapter;
      if (typeof v.kind === 'string') kind = v.kind;
    });
    pageText[id] = texts;
    readIds.push(id);
    const m = mats.find((x) => x.id === id);
    const isExam = kind === 'exam' || m?.kind === 'past-exam';
    if (chapter) {
      const all = Object.values(texts).join('\n\n').trim();
      if (isExam) exercises[chapter] = [exercises[chapter], `### ${m?.name ?? short}\n${all}`].filter(Boolean).join('\n\n');
      else chapters[chapter] = { ...chapters[chapter]!, extraIds: [...new Set([...(chapters[chapter]!.extraIds ?? []), id])] };
    }
  }
  return { processed: { ...p, pageText, figures, exercises, chapters, readIds }, problems, newFigures };
}

/** 장 순서대로 고른 장 */
export const madeChapters = (p: Processed) => Object.keys(p.chapters).filter((k) => p.chapters[k]!.make).sort(byChapter);
