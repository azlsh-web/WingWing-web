/**
 * 🪄 v3 할 일 정하기 — 사이트의 한 함수 (docs/MAGIC_V3.md 2절). "재료는 있는데 아직 없거나 낡은 것"이 할 일이다.
 * 처음 켠 과목이든 이미 만든 과목이든 같은 규칙. 같은 AI에게 갈 일은 zip 하나로 묶는다.
 *   교재가 있는데 목차가 없다                   → 목차 zip
 *   만들 장의 PDF 쪽·사진에 가공이 안 됐다       → 가공 zip (스캔은 쪽 글+그림, 글자 PDF는 그림만)
 *   만들 장에 개념 박스가 없다 / 새 수업이 있다   → 만들기 zip
 * 순수 함수: 무엇을 보낼지(파일 목록)까지만 정한다. 쪽 그리기·글 읽기·zip 묶기는 화면이 한다.
 */
import type { Id, Material } from '../../../types/schema';
import { isImage, isPdf, isScanned, TOC_PAGES } from './process';
import { byChapter, type ProcChapter, type Processed, type Workbench } from './workbench';

export type AiName = 'ChatGPT' | 'Gemini';
export const AI_URL: Record<AiName, string> = { ChatGPT: 'https://chatgpt.com/', Gemini: 'https://gemini.google.com/' };
/** zip과 함께 보내는 고정 한 줄 (DECISIONS 2026-11-16) */
export const ONE_LINE = 'zip 안의 README.md가 지시의 전부야. 묻지 말고 끝까지 하고, 결과를 zip 하나로 돌려줘.';
export const SAMS = ['딱쌤', '다정쌤', '야야쌤'] as const;

/** 장 하나에서 가공할 PDF 쪽 */
export type PageAsk = { materialId: Id; chapter: string; pdfPages: number[] };

export type Task =
  | { kind: '목차'; ai: 'ChatGPT'; books: Id[]; notes: Id[]; lectures: string[]; files: string[] }
  | { kind: '가공'; ai: 'ChatGPT'; pages: PageAsk[]; whole: Id[]; files: string[] }
  | {
      kind: '만들기';
      ai: AiName;
      /** 개념 박스부터 새로 만들 장 */
      chapters: string[];
      /** 새 수업(아직 결과를 받지 않은 전사본) */
      lectures: string[];
      /** 새 수업이 다뤘을 수 있는, 이미 만든 장 (설명을 다시 쓸 후보) */
      touched: string[];
      files: string[];
    };

export type TodoInput = {
  materials: Material[];
  wb: Workbench;
  /** 전사본이 있는 수업 날짜 */
  lectures: string[];
  /** 과목마다 고른 만들기 AI (처음 값 ChatGPT) */
  makeAi?: AiName;
};

const pad = (n: number) => String(n).padStart(4, '0');
export const pagePath = (dir: string, pdfPage: number) => `${dir}/p${pad(pdfPage)}.jpg`;
const baseName = (name: string) => name.replace(/\.[^.]+$/, '');

/** 개념 박스가 있는 장 (v2 결과 이름 뼈대.md도 같은 것) */
export const hasConcepts = (wb: Workbench, c: string) => !!(wb.results[c]?.['개념.md'] ?? wb.results[c]?.['뼈대.md']);

/** 만들 장: 고른 장 + 수업이 다룬 장(목차의 자료 표 기준 — 아직 고르지 않았어도 넣는다) */
export const chaptersToMake = (p: Processed) =>
  Object.keys(p.chapters).filter((k) => p.chapters[k]!.make || p.chapters[k]!.lectures.length > 0).sort(byChapter);

/** 장 범위의 PDF 쪽 중 아직 가공 안 된 것 (md·txt 노트는 가공할 쪽이 없다) */
function unread(p: Processed, m: Material, ch: ProcChapter): number[] {
  const pm = p.materials[m.id];
  const r = pm ? ch.ranges[pm.short] : undefined;
  if (!r || !isPdf(m)) return [];
  const off = pm?.pageOffset ?? 0;
  const done = new Set(p.readPages?.[m.id] ?? []);
  const out: number[] = [];
  for (let b = r.from; b <= r.through; b++) {
    const pdf = b + off;
    if (pdf < 1 || pdf > m.pageCount || done.has(pdf)) continue;
    // v2에서 읽어 둔 스캔 쪽 글도 가공된 것으로 본다
    if (isScanned(m) && p.pageText[m.id]?.[String(pdf)] !== undefined) continue;
    out.push(pdf);
  }
  return out;
}

/** 통째로 가공할 자료: 사진, 스캔 PDF(교재가 아닌 것 — 교재는 장 쪽만) */
const needsWhole = (p: Processed, m: Material) =>
  (isImage(m) || (isScanned(m) && m.kind !== 'textbook')) && !p.readIds.includes(m.id) && !p.notChapters.includes(m.id);

export function nextTask(input: TodoInput): Task | null {
  const { materials, wb, lectures } = input;
  const p = wb.processed;
  if (!materials.length) return null;
  const short = (id: Id) => p.materials[id]?.short ?? id;

  // 1. 목차 — 교재가 있는 과목에 한 번
  const books = materials.filter((m) => m.kind === 'textbook');
  if (books.length && !p.tocDone) {
    const notes = materials.filter((m) => m.kind === 'slides' && !p.notChapters.includes(m.id));
    const files = ['README.md', '작업.json'];
    for (const m of books) {
      if (isScanned(m)) files.push(...tocPdfPages(m).map((pg) => pagePath(`교재/${short(m.id)}`, pg)));
      else files.push(`교재/${short(m.id)}/차례.md`);
    }
    for (const m of notes) files.push(isImage(m) || isScanned(m) ? `강의노트/${baseName(m.name)}.jpg` : `강의노트/${baseName(m.name)}.md`);
    for (const d of [...lectures].sort()) files.push(`전사본/${d}.txt`);
    return { kind: '목차', ai: 'ChatGPT', books: books.map((m) => m.id), notes: notes.map((m) => m.id), lectures: [...lectures].sort(), files };
  }

  // 2. 가공 — 만들 장(개념 박스가 아직 없는 장)의 쪽 + 통째 자료
  const fresh = chaptersToMake(p).filter((c) => !hasConcepts(wb, c));
  const pages: PageAsk[] = [];
  for (const c of fresh) {
    const ch = p.chapters[c]!;
    for (const m of materials) {
      const left = unread(p, m, ch);
      if (left.length) pages.push({ materialId: m.id, chapter: c, pdfPages: left });
    }
  }
  const whole = materials.filter((m) => needsWhole(p, m)).map((m) => m.id);
  if (pages.length || whole.length) {
    const files = ['README.md', '작업.json'];
    for (const a of pages) files.push(...a.pdfPages.map((pg) => pagePath(short(a.materialId), pg)));
    for (const id of whole) {
      const m = materials.find((x) => x.id === id)!;
      const dir = { textbook: '교재', slides: '사진', 'past-exam': '기출', other: '기타' }[m.kind];
      if (isImage(m)) files.push(`${dir}/${m.name}`);
      else for (let pg = 1; pg <= m.pageCount; pg++) files.push(pagePath(`${dir}/${baseName(m.name)}`, pg));
    }
    return { kind: '가공', ai: 'ChatGPT', pages, whole, files };
  }

  // 3. 만들기 — 새 장 + 새 수업
  const seen = new Set(p.lecturesSeen ?? []);
  const newLectures = [...new Set(lectures)].filter((d) => !seen.has(d)).sort();
  if (!fresh.length && !newLectures.length) return null;
  const made = Object.keys(p.chapters).filter((c) => hasConcepts(wb, c)).sort(byChapter);
  // 새 수업이 어느 장을 다뤘는지 목차가 알려 줬으면 그 장만, 모르면(교재 없는 과목) 만든 장 모두가 후보
  const mapped = made.filter((c) => newLectures.some((d) => p.chapters[c]!.lectures.includes(d)));
  const unknown = newLectures.some((d) => !Object.values(p.chapters).some((ch) => ch.lectures.includes(d)));
  const touched = newLectures.length ? (unknown ? made : mapped) : [];

  const files = ['README.md', '작업.json'];
  if (fresh.length) files.push('지시서/개념.md');
  files.push('지시서/설명.md', '지시서/문제.md');
  for (const c of fresh) {
    const ch = p.chapters[c]!;
    files.push(`${c}/README.md`);
    const mats = Object.keys(ch.ranges).map((s) => materials.find((m) => p.materials[m.id]?.short === s)).filter((m): m is Material => !!m);
    if (mats.some((m) => m.kind === 'textbook')) files.push(`${c}/교재.md`);
    if (mats.some((m) => m.kind !== 'textbook') || ch.noteId) files.push(`${c}/강의노트.md`);
    if (p.figures.some((f) => f.chapter === c)) files.push(`${c}/그림목록.md`);
    if (p.exercises[c]) files.push(`${c}/기출.md`);
    if (ch.extraIds?.length) files.push(`${c}/사진글.md`);
  }
  // 수업 전사본은 zip에 한 번만: 새 수업 + 다시 쓸 후보 장이 이미 다룬 옛 수업 + 새 장을 다룬 옛 수업(목차 기준)
  const old = new Set<string>();
  for (const c of [...touched, ...fresh]) for (const d of p.chapters[c]!.lectures) if (seen.has(d)) old.add(d);
  const allLectures = [...new Set([...newLectures, ...old])].sort();
  if (allLectures.length) files.push('수업/README.md', ...allLectures.map((d) => `수업/전사본_${d}.txt`));
  for (const c of touched) files.push(`수업/${c}/개념.md`, ...SAMS.map((s) => `수업/${c}/설명_${s}.md`), `수업/${c}/수업기록.md`);
  return { kind: '만들기', ai: input.makeAi ?? 'ChatGPT', chapters: fresh, lectures: newLectures, touched, files };
}

/** 목차 zip에 넣을 스캔 교재 쪽: 앞쪽 + 본문 쪽 셋(찍힌 쪽 번호 읽기용) */
export const tocPdfPages = (m: Material) => {
  const front = Array.from({ length: Math.min(TOC_PAGES, m.pageCount) }, (_, i) => i + 1);
  const mid = [0.35, 0.55, 0.75].map((r) => Math.round(m.pageCount * r)).filter((x) => x > TOC_PAGES && x <= m.pageCount);
  return [...new Set([...front, ...mid])];
};
