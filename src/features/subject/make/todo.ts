/**
 * 🪄 v3 할 일 정하기 — 사이트의 한 함수 (docs/MAGIC_V3.md 2절). "재료는 있는데 아직 없는 것"이 할 일이다.
 *   가공 안 된 쪽·파일이 있다              → 가공 zip (파일 순서대로, 저장 조각 하나까지)
 *   개념 박스가 없는 장 / 새 전사본이 있다   → 만들기 zip (새 장 + 수업 블록을 zip 하나에)
 * 순수 함수: 무엇을 보낼지(파일 목록)까지만 정한다. 쪽 그리기·글 읽기·zip 묶기는 화면이 한다.
 */
import type { Id, Material } from '../../../types/schema';
import { isPdf } from './process';
import { byChapter, type Processed, type Workbench } from './workbench';
import { neededParts, selectedChapters, type MakePart } from './generation';

export type AiName = 'ChatGPT' | 'Gemini';
export const AI_URL: Record<AiName, string> = { ChatGPT: 'https://chatgpt.com/', Gemini: 'https://gemini.google.com/' };
/** zip과 함께 보내는 고정 한 줄 (DECISIONS 2026-11-16) */
export const ONE_LINE = 'zip 안의 README.md가 지시의 전부야. 묻지 말고 끝까지 하고, 결과를 zip 하나로 돌려줘.';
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
      /** 결과를 아직 받지 않은 전사본 날짜 */
      lectures: string[];
      /** 수업 블록을 붙일 후보 중 이미 만든 장 */
      made: string[];
      parts?: Record<string, MakePart[]>;
      feedback?: string;
      files: string[];
    };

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
export const hasConcepts = (wb: Workbench, c: string) => !!(wb.results[c]?.['개념.md'] ?? wb.results[c]?.['뼈대.md']);

/** PDF 중 아직 가공 안 된 쪽 */
export const unreadPages = (p: Processed, m: Material): number[] => {
  const done = new Set(p.readPages?.[m.id] ?? []);
  return Array.from({ length: m.pageCount }, (_, i) => i + 1).filter((pg) => !done.has(pg));
};
const needsReading = (p: Processed, m: Material) => (isPdf(m) ? unreadPages(p, m).length > 0 : !p.readIds.includes(m.id));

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
    const left = unreadPages(p, m).filter((pg) => !ranges || extra || ranges.some((r) => pg - offset >= r.from && pg - offset <= r.through));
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

  // 2. 만들기 — 개념 박스가 없는 장 + 새 전사본
  const chapters = selectedChapters(wb).sort(byChapter);
  const fresh = chapters.filter((c) => (!only || only.includes(c)) && neededParts(wb, c).length > 0);
  const parts = Object.fromEntries(fresh.map((c) => [c, neededParts(wb, c)]));
  const seen = new Set(p.lecturesSeen ?? []);
  const newLectures = [...new Set(lectures)].filter((d) => !seen.has(d) && !chapters.every((c) => p.lectureScopes?.[d]?.includes(c)) && chapters.some((c) => !p.chapters[c]!.lectures.length || p.chapters[c]!.lectures.includes(d))).sort();
  // 수업 블록은 붙일 개념이 있어야 한다 — 장이 하나도 없으면 전사본은 기다린다
  const withLectures = !only && newLectures.length > 0 && chapters.length > 0;
  if (!fresh.length && !withLectures) return null;
  const made = withLectures ? chapters.filter((c) => hasConcepts(wb, c) && !fresh.includes(c)) : [];

  const files = ['README.md', '작업.json'];
  if (fresh.length) files.push('지시서/개념.md', '지시서/설명.md');
  files.push('지시서/문제.md');
  if (withLectures) files.push('지시서/수업.md');
  for (const c of fresh) {
    files.push(`${c}/README.md`, `${c}/자료.md`);
    if (p.figures.some((f) => f.chapter === c)) files.push(`${c}/그림목록.md`);
    if (p.exercises[c]) files.push(`${c}/기출.md`);
  }
  if (withLectures) {
    files.push('수업/README.md', ...newLectures.map((d) => `수업/전사본_${d}.txt`));
    for (const c of made) {
      files.push(`수업/${c}/개념.md`, `수업/${c}/자료.md`);
      if (p.figures.some((f) => f.chapter === c)) files.push(`수업/${c}/그림목록.md`);
    }
  }
  return { kind: '만들기', ai: input.makeAi ?? 'Gemini', chapters: fresh, lectures: withLectures ? newLectures : [], made, parts, feedback: wb.learning?.feedback ?? '', files };
}
