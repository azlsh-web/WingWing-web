/**
 * 🪄 v3 할 일 정하기 — 사이트의 한 함수 (docs/MAGIC_V3.md 2절). "재료는 있는데 아직 없는 것"이 할 일이다.
 *   가공 안 된 쪽·파일이 있다              → 가공 zip (파일 순서대로, 저장 조각 하나까지)
 *   개념 박스가 없는 장 / 새 전사본이 있다   → 만들기 zip (새 장 + 수업 블록을 zip 하나에)
 * 순수 함수: 무엇을 보낼지(파일 목록)까지만 정한다. 쪽 그리기·글 읽기·zip 묶기는 화면이 한다.
 */
import type { Id, Material } from '../../../types/schema';
import { isPdf, isScanned } from './process';
import { needsAi } from './siteread';
import { byChapter, type PageRange, type Processed, type Workbench } from './workbench';
import { MAKE_PARTS, neededParts, selectedChapters, type MakePart } from './generation';

export type AiName = 'ChatGPT' | 'Gemini';
export const AI_URL: Record<AiName, string> = { ChatGPT: 'https://chatgpt.com/', Gemini: 'https://gemini.google.com/' };
/** zip과 함께 보내는 고정 한 줄 (DECISIONS 2026-11-16) */
export const ONE_LINE = 'zip 안의 README.md가 지시의 전부야. 같이 올린 PDF가 있으면 그건 자료 쪽 그림이야. 묻지 말고 끝까지 하고, 결과를 zip 하나로 돌려줘.';
export { SAMS } from './lectureblocks';

/** 가공 zip 하나에 넣을 쪽 수 (저장 조각이 이보다 크면 조각 하나를 통째로) — 오픈소스 검증 때 실제로 재서 정한다 */
export const BATCH_PAGES = 100;

/** 가공할 것: PDF는 쪽들, 사진·md·txt는 파일 통째(pages 없음) */
export type ReadAsk = { materialId: Id; pdfPages?: number[] };

export type Task =
  | { kind: '가공'; ai: 'ChatGPT'; asks: ReadAsk[]; files: string[] }
  | {
      kind: '만들기';
      ai: AiName;
      /** 개념 박스부터 새로 만들 장 */
      chapters: string[];
      /** 이번에 읽힐 새 전사본 날짜 — 그 수업이 다룬 장의 세 쌤 설명을 다시 만든다 */
      lectures: string[];
      parts?: Record<string, MakePart[]>;
      feedback?: string;
      files: string[];
      /** 교정 목록 칸 수 (글자 0자 PDF의 교정목록.md — 받은 것 미리보기의 '교정 N/M곳') */
      fixes?: number;
      /** 쪽 PDF (zip과 같이 올리는 파일): n째 쪽 = pagePdf[n-1]. 사이트가 읽은 글자 PDF 쪽만 — AI가 보고 그림을 고르면 사이트가 자른다 */
      pagePdf?: PdfPageRef[];
    };

/** 쪽 PDF 한 쪽 = 어느 장 · 어느 자료(짧은 이름)의 PDF 몇 쪽 */
export type PdfPageRef = { chapter: string; materialId: Id; short: string; pdfPage: number };

/** 만들 장들의 쪽 PDF: 사이트가 읽은 글자 PDF의 장 범위 쪽 (스캔은 가공에서 그림을 이미 받았다) */
export function pagePdfOf(p: Processed, materials: Material[], chapters: string[]): PdfPageRef[] {
  const out: PdfPageRef[] = [];
  for (const c of chapters) for (const [short, r] of Object.entries(p.chapters[c]?.ranges ?? {})) {
    const pm = Object.values(p.materials).find((x) => x.short === short);
    const m = pm && materials.find((x) => x.id === pm.materialId);
    if (!m || !isPdf(m) || !p.siteRead?.includes(m.id)) continue;
    for (let b = r.from; b <= r.through; b++) out.push({ chapter: c, materialId: m.id, short, pdfPage: b + (pm.pageOffset ?? 0) });
  }
  return out;
}

export type TodoInput = {
  materials: Material[];
  wb: Workbench;
  /** 전사본이 있는 수업 날짜 */
  lectures: string[];
  /** 과목마다 고른 만들기 AI (처음 값 ChatGPT) */
  makeAi?: AiName;
  /** 이번에 다룰 장만 — 장이 많을 때 화면에서 고르거나 장 하나를 다시 만들 때. 주면 그 장의 쪽만 가공하고 새 전사본은 다음 zip으로 */
  only?: string[];
};

const pad = (n: number) => String(n).padStart(4, '0');
export const pagePath = (dir: string, pdfPage: number) => `${dir}/p${pad(pdfPage)}.jpg`;
/** zip 안 폴더: 자료 종류 + 짧은 이름 (교재/교재, 노트/노트1 …) */
const DIR: Record<Material['kind'], string> = { textbook: '교재', slides: '노트', 'past-exam': '기출', other: '기타' };
export const materialDir = (p: Processed, m: Material) => `${DIR[m.kind]}/${p.materials[m.id]?.short ?? m.id}`;

/** 개념 박스가 있는 장 (v2 결과 이름 뼈대.md도 같은 것) */
/** 전사본이 그 장을 다뤘나 — 가공에서 장에 수업 날짜를 못 붙였으면 모든 수업이 후보 */
export const lectureCovers = (p: Processed, c: string, d: string) => !p.chapters[c]?.lectures.length || p.chapters[c]!.lectures.includes(d);

export const hasConcepts = (wb: Workbench, c: string) => !!(wb.results[c]?.['개념.md'] ?? wb.results[c]?.['뼈대.md']);

/** PDF 중 아직 가공 안 된 쪽 */
export const unreadPages = (p: Processed, m: Material): number[] => {
  const done = new Set(p.readPages?.[m.id] ?? []);
  return Array.from({ length: m.pageCount }, (_, i) => i + 1).filter((pg) => !done.has(pg));
};
/**
 * AI가 가공하는 스캔 교재: 교재 전체를 미리 가공하지 않고, 이번에 만들 장의 쪽 범위(wantPages)만 가공한다 (2026-12-08 사용자).
 * 글자 인식으로 읽는 스캔 교재(siteread isOcr)는 해당 없음 — 글자 인식이 장을 못 찾았거나 예전에 AI로 시작한 것만.
 */
export const isScanBook = (p: Processed, m: Material) => m.kind === 'textbook' && isScanned(m) && needsAi(p, m);
const wanted = (p: Processed, m: Material, pg: number) => !isScanBook(p, m) || (p.wantPages?.[m.id] ?? []).some((r) => pg >= r.from && pg <= r.through);
/** AI 가공을 기다리는 것 — 글자 자료는 사이트가 읽으므로(siteread.ts) 사진·스캔·장을 못 찾은 글자 교재만 */
const needsReading = (p: Processed, m: Material) => needsAi(p, m) && (isPdf(m) ? unreadPages(p, m).length > 0 : !p.readIds.includes(m.id));
/** 스캔 교재 중 가공할 장 쪽 범위가 하나도 안 남은 것 — 화면이 "이번에 만들 장의 쪽"을 묻는다 */
export const scanBooksWaiting = (p: Processed, materials: Material[]) => materials.filter((m) => isScanBook(p, m) && !unreadPages(p, m).some((pg) => wanted(p, m, pg)));

/** 한 번에 가공할 쪽 수 한도 — 장 하나면 충분하고, 많으면 AI 결과가 흐려진다 */
export const SCAN_MAX_PAGES = 80;

export type ScanBook = { m: Material; offset?: number; chosen: PageRange[] };

/** 넣은 쪽(교재 쪽 또는 PDF 쪽) → PDF 쪽 범위. 틀리면 이유 */
export function toPdfRange(b: ScanBook, from: number, through: number): PageRange | string {
  const o = b.offset ?? 0;
  const r = { from: from + o, through: through + o };
  if (!Number.isInteger(from) || !Number.isInteger(through) || from > through) return '앞 쪽이 뒤 쪽보다 크지 않게 넣어요';
  if (r.from < 1 || r.through > b.m.pageCount) return `${b.offset !== undefined ? '교재' : 'PDF'} ${1 - o}~${b.m.pageCount - o}쪽 안에서 골라요`;
  if (r.through - r.from + 1 > SCAN_MAX_PAGES) return `한 번에 ${SCAN_MAX_PAGES}쪽까지 — 장 하나만 골라요`;
  return r;
}

/** 다음 가공 묶음: 파일 넣은 순서대로 BATCH_PAGES까지(작은 파일은 쪼개지 않음). 저장 조각이 있는 큰 파일은 그 조각 하나만 따로 */
export function nextReadAsks(p: Processed, materials: Material[], chapterKeys?: string[]): ReadAsk[] {
  const asks: ReadAsk[] = [];
  let budget = BATCH_PAGES;
  for (const m of [...materials].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const short = p.materials[m.id]?.short;
    const ranges = chapterKeys?.flatMap((c) => { const r = short ? p.chapters[c]?.ranges[short] : undefined; return r ? [r] : []; });
    const extra = chapterKeys?.some((c) => p.chapters[c]?.extraIds?.includes(m.id));
    if (ranges && !ranges.length && !extra) continue;
    if (!needsReading(p, m)) continue;
    if (!isPdf(m)) {
      if (budget <= 0) break;
      asks.push({ materialId: m.id });
      budget -= 1;
      continue;
    }
    const offset = p.materials[m.id]?.pageOffset ?? 0;
    // 장을 정해 주면(only) 그 장 쪽, 아니면 스캔 교재는 고른 쪽(wantPages)만
    const left = unreadPages(p, m).filter((pg) => (ranges && !extra ? ranges.some((r) => pg - offset >= r.from && pg - offset <= r.through) : extra || wanted(p, m, pg)));
    if (!left.length) continue;
    const part = m.fileParts?.find((x) => left[0]! >= x.from && left[0]! <= x.through);
    if (part) {
      // 큰 원본: 조각 하나 = zip 하나 (이미 다른 파일을 담았으면 다음 zip으로)
      if (asks.length) break;
      asks.push({ materialId: m.id, pdfPages: left.filter((pg) => pg <= part.through) });
      break;
    }
    // 작은 파일은 쪼개지 않는다: 남은 자리에 안 들어가면 다음 zip으로 (파일 하나가 BATCH_PAGES보다 크면 그때만 나눈다)
    if (asks.length && left.length > budget) break;
    const take = left.slice(0, BATCH_PAGES);
    asks.push({ materialId: m.id, pdfPages: take });
    budget -= take.length;
  }
  return asks;
}

/** 남은 가공 zip 수 — 묶음을 하나씩 다 읽었다고 치고 nextReadAsks를 다시 돌려 센다 (화면의 1/2) */
export function readBatches(p: Processed, materials: Material[], chapterKeys?: string[]): number {
  const sim: Processed = { ...p, readIds: [...p.readIds], readPages: { ...(p.readPages ?? {}) } };
  let n = 0;
  for (let asks = nextReadAsks(sim, materials, chapterKeys); asks.length && n < 99; asks = nextReadAsks(sim, materials, chapterKeys)) {
    n += 1;
    for (const a of asks) {
      if (a.pdfPages) sim.readPages![a.materialId] = [...(sim.readPages![a.materialId] ?? []), ...a.pdfPages];
      else sim.readIds.push(a.materialId);
    }
  }
  return n;
}

export function nextTask(input: TodoInput): Task | null {
  const { materials, wb, lectures, only } = input;
  const p = wb.processed;
  if (!materials.length && !lectures.length && !Object.keys(p.chapters).length) return null;

  // 1. 가공 — 넣은 파일은 모두
  const asks = nextReadAsks(p, materials, only);
  if (asks.length) {
    const files = ['README.md', '작업.json', '지금장.md'];
    for (const a of asks) {
      const m = materials.find((x) => x.id === a.materialId)!;
      const dir = materialDir(p, m);
      if (a.pdfPages) files.push(...a.pdfPages.map((pg) => pagePath(dir, pg)));
      else files.push(`${dir}/${m.name}`);
    }
    return { kind: '가공', ai: 'ChatGPT', asks, files };
  }

  // 2. 만들기 — 개념 박스가 없는 장 + 새 전사본이 다룬 장
  const chapters = selectedChapters(wb).sort(byChapter);
  const fresh = chapters.filter((c) => (!only || only.includes(c)) && neededParts(wb, c).length > 0);
  const seen = new Set(p.lecturesSeen ?? []);
  // 장마다 아직 설명에 녹이지 않은 전사본 (장을 고른 다시 만들기에서는 다음 zip으로 미룬다)
  const unread = (c: string) => (only ? [] : [...new Set(lectures)].filter((d) => !seen.has(d) && lectureCovers(p, c, d) && !p.lectureScopes?.[d]?.includes(c)));
  // 새 전사본은 따로 "수업 블록"을 만들지 않는다 — 그 수업이 다룬, 이미 만든 장의 세 쌤 설명을 전사본을 뼈대로 다시 쓴다 (2026-12-09)
  const redo = chapters.filter((c) => !fresh.includes(c) && hasConcepts(wb, c) && unread(c).length > 0);
  const todo = [...fresh, ...redo].sort(byChapter);
  if (!todo.length) return null;
  const parts = Object.fromEntries(todo.map((c): [string, MakePart[]] => {
    const need = neededParts(wb, c);
    return [c, MAKE_PARTS.filter((x) => need.includes(x) || (x === '설명' && unread(c).length > 0))];
  }));
  const newLectures = [...new Set(todo.flatMap(unread))].sort();

  const files = ['README.md', '작업.json', '지시서/개념.md', '지시서/설명.md', '지시서/문제.md'];
  for (const c of todo) {
    files.push(`${c}/README.md`, `${c}/자료.md`);
    if (p.figures.some((f) => f.chapter === c)) files.push(`${c}/그림목록.md`);
    if (p.exercises[c]) files.push(`${c}/기출.md`);
  }
  const pagePdf = pagePdfOf(p, materials, fresh);
  for (const c of fresh) if (pagePdf.some((x) => x.chapter === c)) files.push(`${c}/그림목록.md`);
  return { kind: '만들기', ai: input.makeAi ?? 'ChatGPT', chapters: todo, lectures: newLectures, parts, feedback: wb.learning?.feedback ?? '', files: [...new Set(files)], ...(pagePdf.length ? { pagePdf } : {}) };
}
