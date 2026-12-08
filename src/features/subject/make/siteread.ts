/**
 * 🪄 사이트 가공 (DECISIONS 2026-12-08 "AI 왕복 줄이기") — 순수 함수.
 * 글자가 있는 자료(글자 PDF·md·txt)는 ChatGPT 가공 zip 없이 사이트가 읽는다: 올릴 때 뽑아 둔 쪽 글을 그대로 쓰고,
 * AI 가공이 적던 것(찍힌 쪽·장 번호)을 쪽 글에서 찾아 같은 장 나누기(groupChapters)에 넣는다.
 * 그림은 만들기 결과의 그림.json(쪽 PDF의 쪽·자리)으로 사이트가 자른다 — 여기서는 하지 않는다.
 * 글자 0자 PDF(스캔 교재·스캔 노트·사진 PDF)는 브라우저 글자 인식(ocr.ts)으로 같은 길을 간다 (DECISIONS 2026-12-08 글자 인식):
 * 교재는 쪽 머리·꼬리 띠만 먼저 읽어 장·쪽 번호를 정하고, 만들 장의 쪽만 전체를 읽는다. 다른 0자 PDF는 처음부터 전체.
 * 사진, 쪽 글에서 장 번호를 못 찾은 교재(글자·인식 모두), 예전에 AI가 가공하던 스캔본은 지금처럼 AI 가공(aiRead)으로 보낸다.
 */
import type { Id, Material, MaterialPage } from '../../../types/schema';
import { isImage, isPdf, isScanned } from './process';
import { groupChapters, type PageInfo } from './readresult';
import type { Processed } from './workbench';

export type MaterialPages = MaterialPage[];

/** 예전에 AI가 쪽을 가공하던 스캔본 — 글자 인식 전에 시작한 과목은 하던 대로 (중간에 길을 바꾸면 장 쪽이 둘로 갈린다) */
const aiStarted = (p: Processed, m: Material) => isScanned(m) && !p.siteRead?.includes(m.id) && ((p.readPages?.[m.id]?.length ?? 0) > 0 || !!p.wantPages?.[m.id]?.length);
/** AI 가공으로 보낼 자료: 사진 · 사이트가 장을 못 찾은 교재 · 예전에 AI가 가공하던 스캔본 */
export const needsAi = (p: Processed, m: Material) => isImage(m) || !!p.aiRead?.includes(m.id) || aiStarted(p, m);
/** 브라우저 글자 인식으로 읽는 자료 (글자 0자 PDF). 교재는 쪽 띠 먼저, 나머지는 전체 */
export const isOcr = (p: Processed, m: Material) => isScanned(m) && !needsAi(p, m);
export const ocrMode = (m: Material): 'strip' | 'full' => (m.kind === 'textbook' ? 'strip' : 'full');

/** 이미 다 읽은 자료 (예전에 AI가 가공했어도 같다) */
const fullyRead = (p: Processed, m: Material) =>
  p.siteRead?.includes(m.id) || (isPdf(m) ? (p.readPages?.[m.id]?.length ?? 0) >= m.pageCount : p.readIds.includes(m.id));

/** 사이트가 읽을 차례인 자료 */
export const sitePending = (p: Processed, materials: Material[]) => materials.filter((m) => !needsAi(p, m) && !fullyRead(p, m));

const num = (s: string) => /^\d{1,4}$/.test(s) ? Number(s) : Number.NaN;
const edgeLines = (text: string) => {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return [...lines.slice(0, 3), ...lines.slice(-3)];
};
/** 쪽 머리·꼬리 줄의 숫자 (찍힌 쪽 후보) */
const edgeNumbers = (text: string) => edgeLines(text).flatMap((l) => l.split(/[\s|·•—–-]+/).map(num).filter((n) => Number.isFinite(n)));
/** 머리·꼬리 줄의 장 번호: "7장" · "제7장" · "Chapter 7" · "CHAPTER 7" (절 번호 7.3은 장이 아니다) */
const CH = /(?:^|\s)(?:제\s*)?(\d{1,2})\s*장(?=\s|$|[.:·])|\bchapter\s+(\d{1,2})\b/i;
/**
 * 글자 인식으로 전체를 읽은 쪽만: 쪽 머리에 장 번호가 없을 때 본문의 절·그림 번호(줄 앞 "12.1 …", "그림 12.3")로 장을 본다.
 * 장 첫 쪽(표지·학습 개요)은 쪽 머리가 없고 큰 'CHAPTER 12'는 인식이 깨진다(28쪽 측정) — 두 번 넘게 보이는 번호 하나.
 */
const SECTION = /^\[?(\d{1,2})\.\d{1,2}(?:\.\d{1,2})?\]?\s+\S|(?:그림|표|Figure|Fig\.|Table)\s*(\d{1,2})\.\d/gim;
function bodyChapter(text: string): string | null {
  const count = new Map<string, number>();
  for (const m of text.matchAll(SECTION)) { const c = String(Number(m[1] ?? m[2])); count.set(c, (count.get(c) ?? 0) + 1); }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? best[0] : null;
}
function edgeChapter(text: string): { ch: string; title: string } | null {
  for (const l of edgeLines(text)) {
    const m = CH.exec(l);
    if (!m) continue;
    const title = l.slice(m.index + m[0].length).replace(/^[\s.:·|—–-]+/, '').replace(/\s+\d{1,4}$/, '').trim();
    return { ch: String(Number(m[1] ?? m[2])), title: title.length <= 40 ? title : '' };
  }
  return null;
}

/**
 * 글자 교재의 쪽마다 찍힌 쪽·장 (AI 가공의 쪽.json과 같은 모양). 장 번호를 한 쪽에서도 못 찾으면 null — AI 가공으로 보낸다.
 * 찍힌 쪽: 머리·꼬리 숫자 중 (PDF 쪽 − 차이)가 가장 많이 맞는 차이 하나를 고른다(셋 이상 맞아야).
 * 장: 머리·꼬리에 "7장"·"Chapter 7"이 보이는 쪽에서 장이 바뀐다. 앞 장보다 작은 번호(본문 속 "3장에서 본")는 무시한다.
 */
export function textbookInfo(pages: MaterialPages): Record<string, PageInfo> | null {
  const count = new Map<number, number>();
  for (const pg of pages) for (const n of new Set(edgeNumbers(pg.text))) { const d = pg.page - n; count.set(d, (count.get(d) ?? 0) + 1); }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  const offset = best && best[1] >= 3 ? best[0] : undefined;
  const info: Record<string, PageInfo> = {};
  let last = 0;
  let found = false;
  for (const pg of pages) {
    const printed = offset !== undefined && edgeNumbers(pg.text).includes(pg.page - offset) ? String(pg.page - offset) : '';
    // 본문 번호는 새 장을 시작할 때만 (같은 장이면 이미 그 장이다)
    const body = !edgeChapter(pg.text) && pg.ocr === 'full' ? bodyChapter(pg.text) : null;
    const c = edgeChapter(pg.text) ?? (body && Number(body) > last ? { ch: body, title: '' } : null);
    const ok = c && Number(c.ch) >= last;
    if (ok) { last = Number(c.ch); found = true; }
    info[String(pg.page)] = { printed, ch: ok ? c.ch : '', title: ok ? c.title : '' };
  }
  return found ? info : null;
}

/**
 * 글자 인식 교재: 만들 장 앞 몇 쪽을 전체로 읽은 뒤 장·쪽을 다시 정한다 — 장 첫 쪽(표지)은 쪽 머리가 없어 띠로는 앞 장에 붙는다.
 * pages = 그 자료의 쪽 전부(띠·전체 섞임). 인식으로 읽는 자료라 사이트가 정한 값이 그대로 맞다(AI가 적은 값이 없다).
 */
export function refineOcr(p: Processed, materials: Material[], m: Material, pages: MaterialPages): Processed {
  if (m.kind !== 'textbook' || !isPdf(m)) return p;
  const info = textbookInfo(pages);
  return info ? groupChapters({ ...p, pageInfo: { ...(p.pageInfo ?? {}), [m.id]: info } }, materials) : p;
}

/**
 * 슬라이드·노트·기출 같은 파일: 파일 하나 = 장 하나. 첫 쪽 첫 줄을 장 제목 후보로 (AI 가공이 '# 제목'을 적던 자리).
 * 쪽마다 되풀이되는 머리말(오픈소스 슬라이드의 "(CC-BY-NC) … Ajou University")은 제목이 아니다 — 줄 안에 섞여 있어도 뺀다
 */
function fileInfo(pages: MaterialPages): Record<string, PageInfo> {
  const lines = (t: string) => t.split('\n').map((l) => l.replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const seen = new Map<string, number>();
  for (const pg of pages) for (const l of new Set(lines(pg.text))) seen.set(l, (seen.get(l) ?? 0) + 1);
  const heads = pages.length >= 3 ? [...seen].filter(([l, n]) => n >= pages.length / 2 && l.length >= 8).map(([l]) => l) : [];
  const first = lines(pages[0]?.text ?? '').map((l) => heads.reduce((s, h) => s.replace(h, ' '), l).replace(/^[\s/|·—–-]+|[\s/|·—–-]+$/g, '').trim()).find(Boolean) ?? '';
  return Object.fromEntries(pages.map((pg, i) => [String(pg.page), { printed: String(pg.page), ch: '', title: i === 0 && first.length <= 60 ? first : '' }]));
}

/**
 * 사이트 가공: 뽑아 둔 쪽 글로 찍힌 쪽·장을 정하고 장 나누기를 다시 계산한다.
 * materials = 과목의 자료 전부(장 나누기용), pages = 이번에 읽을 자료 id → 쪽 글 (부르는 쪽이 port.getMaterialPages로 받아 온다). 장을 못 찾은 글자 교재는 aiRead로.
 */
export function siteRead(p: Processed, materials: Material[], pages: Record<Id, MaterialPages>): { processed: Processed; toAi: Id[] } {
  const pageInfo = { ...(p.pageInfo ?? {}) };
  const readPages = { ...(p.readPages ?? {}) };
  const readIds = [...p.readIds];
  const siteReadIds = [...(p.siteRead ?? [])];
  const aiRead = [...(p.aiRead ?? [])];
  const toAi: Id[] = [];
  for (const m of materials) {
    // pages에 든 자료만 읽는다 (materials는 장 나누기를 위해 전부 받는다)
    if (!(m.id in pages)) continue;
    const got = pages[m.id]!;
    // 뽑은 글이 없는 파일은 읽을 것이 없다 — 다시 시도하지 않게 읽은 것으로 둔다
    if (!got.length) { siteReadIds.push(m.id); continue; }
    const info = m.kind === 'textbook' && isPdf(m) ? textbookInfo(got) : fileInfo(got);
    if (!info) { aiRead.push(m.id); toAi.push(m.id); continue; }
    // 예전에 AI가 적은 쪽은 그대로 둔다 (AI 쪽 글·그림이 이미 그 쪽을 가리킨다)
    pageInfo[m.id] = { ...info, ...(pageInfo[m.id] ?? {}) };
    if (isPdf(m)) readPages[m.id] = [...new Set([...(readPages[m.id] ?? []), ...got.map((x) => x.page)])].sort((a, b) => a - b);
    else if (!readIds.includes(m.id)) readIds.push(m.id);
    siteReadIds.push(m.id);
  }
  const next: Processed = { ...p, pageInfo, readPages, readIds, siteRead: [...new Set(siteReadIds)], ...(aiRead.length ? { aiRead: [...new Set(aiRead)] } : {}) };
  return { processed: groupChapters(next, materials), toAi };
}
