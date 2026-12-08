/**
 * 🪄 v3 가공 결과 받기 (docs/MAGIC_V3.md 4절 ①) — 순수 함수.
 *   checkRead:  결과 zip의 글 파일들을 맡긴 것과 견준다. 쪽 하나가 틀려도 나머지는 받고, 틀린 쪽만 다시 할 일로 남는다.
 *   mergeRead:  받은 쪽을 가공 데이터에 넣고, 장·쪽 보정을 처음부터 다시 계산한다(AI는 보이는 대로만 적었다).
 * 그림 파일(바이너리)은 부르는 쪽이 올리고, 여기서는 이름만 견준다.
 */
import type { Id, Material } from '../../../types/schema';
import { NOT_CHAPTER, isPdf } from './process';
import { materialDir, pagePath, type ReadAsk } from './todo';
import { byChapter, chapterNum, type ProcChapter, type ProcFigure, type Processed } from './workbench';

/** 쪽마다 AI가 보이는 대로 적은 것 */
export type PageInfo = { printed: string; ch: string; title: string };

export type GotPage = { materialId: Id; pdfPage: number; text: string; info: PageInfo };
/** file = 결과 zip 안 그림 파일 (없으면 '' — 사이트가 box로 자른다) */
export type GotFigure = { name: string; materialId: Id; pdfPage: number; box: [number, number, number, number]; alt: string; content: string; file: string };

export type ReadCheck = {
  /** 받은 쪽 (모든 검사 통과) */
  pages: GotPage[];
  figures: GotFigure[];
  /** 사람이 읽을 문제 (쪽마다 한 줄) */
  problems: string[];
  /** 결과 전체를 받지 않는 이유 (다른 일의 결과 등) */
  rejected?: string;
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const FIG = /!\[([^\]]*)\]\(fig:([^)\s]+)\)/g;
const IMG = /\.(png|jpe?g|webp)$/i;

/** zip을 "결과/…"처럼 한 폴더로 감싸 돌려줘도 같은 이름으로 본다 */
function unwrap(names: string[]): (n: string) => string {
  const top = names.find((n) => /(^|\/)작업\.json$/.test(n));
  const prefix = top ? top.slice(0, top.length - '작업.json'.length) : '';
  return (n) => (prefix && n.startsWith(prefix) ? n.slice(prefix.length) : n);
}

function parseJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return null; }
}

export function checkRead(input: {
  run: number;
  asks: ReadAsk[];
  materials: Material[];
  processed: Processed;
  /** 결과 zip 안 글 파일 (md·json) */
  texts: Record<string, string>;
  /** 결과 zip 안 그림 파일 이름 */
  images: string[];
}): ReadCheck {
  const { run, asks, materials, processed: p } = input;
  const norm = unwrap([...Object.keys(input.texts), ...input.images]);
  const texts = Object.fromEntries(Object.entries(input.texts).map(([k, v]) => [norm(k), v]));
  const images = new Map(input.images.map((n) => [norm(n).replace(/^그림\//, '').replace(IMG, ''), norm(n)]));
  const out: ReadCheck = { pages: [], figures: [], problems: [] };

  const job = parseJson(texts['작업.json']);
  if (!isObj(job)) return { ...out, rejected: '결과 zip에 작업.json이 없어요 — 가공 zip의 결과가 맞는지 확인해 주세요' };
  if (str(job['작업']) !== '가공' || Number(job['번호']) !== run) return { ...out, rejected: `이 결과는 다른 일(${str(job['작업'])} ${str(job['번호'])}번)의 것이에요. 지금 기다리는 건 가공 ${run}번이에요` };

  const rows = parseJson(texts['쪽.json']);
  const figs = parseJson(texts['그림.json']);
  if (!Array.isArray(rows)) out.problems.push('쪽.json이 없거나 읽을 수 없어요');
  if (figs !== undefined && !Array.isArray(figs)) out.problems.push('그림.json을 읽을 수 없어요');
  const rowOf = new Map<string, Record<string, unknown>>();
  for (const r of Array.isArray(rows) ? rows : []) if (isObj(r)) rowOf.set(`${str(r['파일'])}:${str(r['쪽']) || '1'}:${str(r['원래'])}`, r);
  const figOf = new Map<string, Record<string, unknown>>();
  for (const f of Array.isArray(figs) ? figs : []) if (isObj(f) && str(f['이름'])) figOf.set(str(f['이름']), f);

  const accept = (m: Material, pdfPage: number, mdPath: string, original: string) => {
    const where = `${m.name}${isPdf(m) ? ` ${pdfPage}쪽` : ''}`;
    const text = texts[mdPath];
    const dir = materialDir(p, m);
    const row = rowOf.get(`${dir}:${pdfPage}:${original}`) ?? rowOf.get(`${dir}:${pdfPage}:`);
    if (text === undefined) return void out.problems.push(`${where}: 글이 안 왔어요`);
    if (!row) return void out.problems.push(`${where}: 쪽.json에 줄이 없어요`);
    const used: GotFigure[] = [];
    for (const [, alt, name] of text.matchAll(FIG)) {
      const f = figOf.get(name!);
      // 그림 파일은 없어도 받는다 — 사이트가 자리 숫자로 쪽에서 잘라 쓴다(2026-12-08). 있으면 AI가 자른 것을 쓴다
      const file = images.get(name!) ?? '';
      if (!f) return void out.problems.push(`${where}: 그림 ${name} — 그림.json에 없어요`);
      const box = Array.isArray(f['자리']) ? f['자리'].map(Number) : [];
      if (box.length !== 4 || box.some((x) => !Number.isFinite(x) || x < 0 || x > 1000) || box[0]! >= box[2]! || box[1]! >= box[3]!) return void out.problems.push(`${where}: 그림 ${name}의 자리가 0~1000 [왼, 위, 오른, 아래]가 아니에요`);
      used.push({ name: name!, materialId: m.id, pdfPage, box: box as GotFigure['box'], alt: alt!, content: str(f['내용']), file });
    }
    out.pages.push({ materialId: m.id, pdfPage, text, info: { printed: str(row['찍힌쪽']), ch: str(row['장']), title: str(row['장제목']) } });
    out.figures.push(...used);
  };

  for (const a of asks) {
    const m = materials.find((x) => x.id === a.materialId);
    if (!m) continue;
    const dir = materialDir(p, m);
    if (a.pdfPages) for (const pg of a.pdfPages) accept(m, pg, `쪽/${pagePath(dir, pg).replace(/\.jpg$/, '.md')}`, '');
    else accept(m, 1, `쪽/${dir}/${m.name}.md`, m.name);
  }
  return out;
}

/** 찍힌 쪽 → PDF 쪽과의 차이: 숫자로 찍힌 쪽들의 (PDF 쪽 − 찍힌 쪽) 중 가장 많은 값 (둘 이상 맞아야) */
export function pageOffset(info: Record<string, PageInfo>): number | undefined {
  const count = new Map<number, number>();
  for (const [pg, i] of Object.entries(info)) if (/^\d+$/.test(i.printed)) { const d = Number(pg) - Number(i.printed); count.set(d, (count.get(d) ?? 0) + 1); }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? best[0] : undefined;
}

/** 받은 쪽을 넣고, 그림 이름을 과목 안에서 겹치지 않게 정한 뒤, 장·쪽 보정을 다시 계산한다 */
export function mergeRead(p: Processed, got: ReadCheck, materials: Material[]): { processed: Processed; renamed: Record<string, string> } {
  const pageText = { ...p.pageText };
  const pageInfo = { ...(p.pageInfo ?? {}) };
  const readPages = { ...(p.readPages ?? {}) };
  const readIds = [...p.readIds];
  for (const g of got.pages) {
    pageText[g.materialId] = { ...(pageText[g.materialId] ?? {}), [String(g.pdfPage)]: g.text };
    pageInfo[g.materialId] = { ...(pageInfo[g.materialId] ?? {}), [String(g.pdfPage)]: g.info };
    const m = materials.find((x) => x.id === g.materialId);
    if (m && isPdf(m)) readPages[g.materialId] = [...new Set([...(readPages[g.materialId] ?? []), g.pdfPage])].sort((a, b) => a - b);
    else if (!readIds.includes(g.materialId)) readIds.push(g.materialId);
  }
  let next: Processed = { ...p, pageText, pageInfo, readPages, readIds };
  next = groupChapters(next, materials);

  // 그림 이름: 번호 있는 그림(c7-03)은 그대로, 나머지는 장·쪽으로(c2-p17a). 이미 다른 자리에 같은 이름이 있으면 ~2
  const taken = new Map(next.figures.map((f) => [f.key, f]));
  const renamed: Record<string, string> = {};
  const figures: ProcFigure[] = next.figures.filter((f) => !got.figures.some((g) => g.materialId === materialOf(next, f.material) && g.pdfPage === f.pdfPage));
  for (const f of figures) taken.set(f.key, f);
  for (const g of got.figures) {
    const chapter = chapterOfPage(next, g.materialId, g.pdfPage);
    const n = chapterNum(chapter ?? '') || 0;
    const letter = /([a-z])$/i.exec(g.name)?.[1]?.toLowerCase() ?? '';
    let key = /^c\d+-\d+[a-z]?$/i.test(g.name) ? g.name.toLowerCase() : `c${n}-p${String(g.pdfPage).padStart(2, '0')}${letter}`;
    for (let i = 2; taken.has(key); i++) key = `${key.replace(/~\d+$/, '')}~${i}`;
    const fig: ProcFigure = { key, chapter: chapter ?? '', material: next.materials[g.materialId]?.short ?? '', pdfPage: g.pdfPage, box: g.box, caption: g.alt, content: g.content };
    taken.set(key, fig);
    figures.push(fig);
    renamed[`${g.materialId}:${g.pdfPage}:${g.name}`] = key;
  }
  // 쪽 글 안의 그림 표시도 새 이름으로
  for (const g of got.pages) {
    const t = next.pageText[g.materialId]![String(g.pdfPage)]!;
    next.pageText[g.materialId]![String(g.pdfPage)] = t.replace(FIG, (all, alt: string, name: string) => {
      const k = renamed[`${g.materialId}:${g.pdfPage}:${name}`];
      return k ? `![${alt}](fig:${k})` : all;
    });
  }
  return { processed: { ...next, figures }, renamed };
}

const materialOf = (p: Processed, short: string) => Object.values(p.materials).find((m) => m.short === short)?.materialId;

export function chapterOfPage(p: Processed, materialId: Id, pdfPage: number): string | undefined {
  const pm = p.materials[materialId];
  if (!pm) return undefined;
  const book = pdfPage - (pm.pageOffset ?? 0);
  return Object.keys(p.chapters).find((c) => { const r = p.chapters[c]!.ranges[pm.short]; return r && book >= r.from && book <= r.through; });
}

/**
 * 장 나누기 — 늘 처음부터 다시 계산한다(받은 쪽이 늘면 결과도 같이 는다).
 *   교재(쪽에 장 번호가 보임): 번호가 바뀌는 곳에서 장이 바뀐다. 장이 안 적힌 쪽은 앞 쪽의 장.
 *   그 밖의 파일(슬라이드·노트·사진): 파일 하나 = 장 하나. 개요·소개는 장이 아니다.
 */
export function groupChapters(p: Processed, materials: Material[]): Processed {
  const info = p.pageInfo ?? {};
  const materialsP = { ...p.materials };
  const chapters: Record<string, ProcChapter> = {};
  const notChapters = [...p.notChapters];
  const put = (key: string, title: string, short: string, from: number, through: number, noteId?: Id) => {
    const old = chapters[key] ?? { ...(p.chapters[key] ?? {}), key, title: '', ranges: {}, make: true, lectures: p.chapters[key]?.lectures ?? [] };
    const r = old.ranges[short];
    chapters[key] = { ...old, title: old.title || title, ranges: { ...old.ranges, [short]: r ? { from: Math.min(r.from, from), through: Math.max(r.through, through) } : { from, through } }, ...(noteId ? { noteId } : {}) };
  };
  const ordered = [...materials].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // 1) 장 번호가 보이는 파일
  const fileChapters: Material[] = [];
  for (const m of ordered) {
    const pages = info[m.id];
    if (!pages) continue;
    const pm = materialsP[m.id];
    if (!pm) continue;
    // 쪽에 적힌 장 번호는 교재에서만 쓴다 — 슬라이드의 "1. Bash 개요" 같은 번호는 절 번호다(2026-11-16 오픈소스 실제 결과)
    if (m.kind !== 'textbook' || !Object.values(pages).some((i) => /^\d+$/.test(i.ch))) { fileChapters.push(m); continue; }
    const off = pageOffset(pages);
    if (off !== undefined) materialsP[m.id] = { ...pm, pageOffset: off };
    const o = off ?? 0;
    let ch = '';
    for (const pg of Object.keys(pages).map(Number).sort((a, b) => a - b)) {
      const i = pages[String(pg)]!;
      if (/^\d+$/.test(i.ch)) ch = String(Number(i.ch));
      if (ch) put(`${ch}장`, /^\d+$/.test(i.ch) ? i.title : '', pm.short, pg - o, pg - o);
    }
  }
  // 2) 파일 하나 = 장 하나 (이미 장이 된 파일은 그 장, 새 파일은 이름 앞 번호 → 없으면 다음 번호)
  for (const m of fileChapters) {
    if (NOT_CHAPTER.test(m.name)) { if (!notChapters.includes(m.id)) notChapters.push(m.id); continue; }
    const pm = materialsP[m.id]!;
    const pages = Object.keys(info[m.id]!).map(Number);
    const had = Object.keys(p.chapters).find((c) => p.chapters[c]!.noteId === m.id);
    const lead = /^(\d+)/.exec(m.name)?.[1];
    const used = new Set([...Object.keys(chapters), ...Object.keys(p.chapters).filter((c) => c !== had)]);
    let key = had ?? (lead && Number(lead) > 0 && !used.has(`${Number(lead)}장`) ? `${Number(lead)}장` : '');
    for (let n = 1; !key; n++) if (!used.has(`${n}장`)) key = `${n}장`;
    const first = p.pageText[m.id]?.[String(Math.min(...pages))] ?? '';
    // 제목: AI가 옮긴 첫 쪽의 '# 제목' → 사이트 가공이 찾은 첫 줄(siteread) → 파일 이름
    const title = /^#\s+(.+)$/m.exec(first)?.[1]?.trim() || info[m.id]?.[String(Math.min(...pages))]?.title || m.name.replace(/\.[^.]+$/, '');
    put(key, title, pm.short, Math.min(...pages), Math.max(...pages), m.id);
  }
  const sorted = Object.fromEntries(Object.keys(chapters).sort(byChapter).map((k) => [k, chapters[k]!]));
  return { ...p, materials: materialsP, chapters: sorted, notChapters };
}
