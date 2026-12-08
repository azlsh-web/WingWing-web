/**
 * 🪄 v3 만들기 결과 검사 (docs/MAGIC_V3.md 4절 ②) — 순수 함수.
 * 장은 지금 검사기(src/core/workflow readResult)를 그대로 쓴다: 개념.md = 뼈대, 설명_<쌤>.md = 쌤 파일, 문제.md.
 * 수업 블록은 여기서: 머리줄 모양, 장·키가 개념 박스에 있나, 세 쌤 머리줄이 같은가. 장 하나·수업 하나가 틀려도 나머지는 받는다.
 */
import { allItems, readResult, type WfParsed, type WfProblem, type WfReport } from '../../../core';
import type { PetVoice } from '../../../types/schema';
import { SAMS, parseLecture, type LectureResult } from './lectureblocks';
import type { LectureNote, ProcFigure, Processed } from './workbench';
import { MAKE_PARTS, PART_FILES, resultFiles, type MakePart } from './generation';
import { figKey, tidyBox } from './lenient';
import type { PdfPageRef } from './todo';

const VOICE: Record<(typeof SAMS)[number], PetVoice> = { 딱쌤: 'ttak', 다정쌤: 'dajeong', 야야쌤: 'yaya' };

/** figures = 이 장 그림.json에서 받은 새 그림 (반영할 때 사이트가 잘라 올린다) */
export type ChapterResult = { chapter: string; missing: string[]; parsed?: WfParsed; report?: WfReport; files: Record<string, string>; parts?: MakePart[]; figures?: ProcFigure[] };
export type LectureBlock = LectureNote;
export type { LectureResult };
/** fixes = 받은 교정(번호 → 고친 글, 모든 장 합침 — 글자 0자 PDF), fixErrors = 교정.json에서 뺀 칸. 교정이 없거나 틀려도 장은 받는다 */
export type MakeCheck = { rejected?: string; chapters: ChapterResult[]; lectures: LectureResult[]; scope?: string[]; fixes?: Record<string, string>; fixErrors?: string[] };

/** 장 결과의 교정.json → 번호 → 고친 글. 번호 모양(교재-268-3)이 아니거나 글이 아닌 칸은 뺀다 */
export function readFixJson(c: string, text: string | undefined): { fixes: Record<string, string>; errors: string[] } {
  const fixes: Record<string, string> = {};
  if (text === undefined) return { fixes, errors: [] };
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { fixes, errors: [`${c}/교정.json: JSON을 읽을 수 없어요`] }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { fixes, errors: [`${c}/교정.json: {"번호": "고친 글"} 모양이 아니에요`] };
  const errors: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (!/^.+-\d+-\d+$/.test(k)) errors.push(`${c}/교정.json: ${k}는 교정 번호가 아니에요`);
    else if (typeof v !== 'string' || v.length > 300) errors.push(`${c}/교정.json: ${k}의 값이 글이 아니에요`);
    else fixes[k] = v;
  }
  return { fixes, errors };
}

/**
 * 장 결과의 그림.json (쪽 PDF에서 AI가 고른 그림) → 사이트가 자를 그림 목록. 틀린 줄은 오류로, 나머지는 받는다.
 * 쪽 = 쪽 PDF의 쪽 번호(pagePdf의 n째), 자리가 없으면 쪽 전체.
 */
export function readFigureJson(c: string, text: string | undefined, pagePdf: PdfPageRef[], taken: Set<string>): { figures: ProcFigure[]; errors: WfProblem[] } {
  const figures: ProcFigure[] = [];
  const errors: WfProblem[] = [];
  if (text === undefined) return { figures, errors };
  let rows: unknown;
  try { rows = JSON.parse(text); } catch { return { figures, errors: [{ file: '그림.json', line: 0, message: 'JSON을 읽을 수 없어요' }] }; }
  if (!Array.isArray(rows)) return { figures, errors: [{ file: '그림.json', line: 0, message: '목록([ … ])이어야 해요' }] };
  rows.forEach((row, i) => {
    const at = (message: string) => errors.push({ file: '그림.json', line: i + 1, message });
    if (!row || typeof row !== 'object') return at('{"이름", "쪽", "자리", "내용"} 모양이어야 해요');
    const r = row as Record<string, unknown>;
    const key = figKey(String(r['이름'] ?? ''));
    const n = Number(r['쪽']);
    const ref = pagePdf[n - 1];
    if (!/^c[\w~-]+$/.test(key)) return at(`이름 "${key}"은 c<장>-03 모양이어야 해요`);
    if (taken.has(key)) return at(`이름 ${key}가 겹쳐요`);
    if (!ref || ref.chapter !== c) return at(`쪽 ${String(r['쪽'])}은 이 장의 쪽 PDF 쪽이 아니에요`);
    const raw = r['자리'];
    const box = raw === undefined || raw === null ? undefined : tidyBox(raw);
    if (raw !== undefined && raw !== null && (!box || box.some((x) => x < 0 || x > 1000) || box[0]! >= box[2]! || box[1]! >= box[3]!)) return at(`${key}의 자리가 0~1000 [왼, 위, 오른, 아래]가 아니에요`);
    const content = String(r['내용'] ?? '').trim();
    taken.add(key);
    figures.push({ key, chapter: c, material: ref.short, pdfPage: ref.pdfPage, ...(box ? { box: box as [number, number, number, number] } : {}), caption: String(r['제목'] ?? '').trim() || content.slice(0, 40) || key, content });
  });
  return { figures, errors };
}

/** 장 검사 설정: 쓸 수 있는 자료·쪽, 그림 키, 글이 있는 쪽 */
function configOf(p: Processed, c: string) {
  const ch = p.chapters[c]!;
  const slidePages: Record<string, number[]> = {};
  for (const [short, r] of Object.entries(ch.ranges)) {
    const pm = Object.values(p.materials).find((m) => m.short === short);
    const pages: number[] = [];
    for (let b = r.from; b <= r.through; b++) if ((p.pageText[pm?.materialId ?? '']?.[String(b + (pm?.pageOffset ?? 0))] ?? '').trim().length >= 20) pages.push(b);
    slidePages[short] = pages;
  }
  return { materials: ch.ranges, figures: p.figures.filter((f) => f.chapter === c).map((f) => f.key), lectureDates: [], slidePages };
}

export function checkMake(input: { run: number; chapters: string[]; lectures: string[]; processed: Processed; madeConcepts: Record<string, string>; texts: Record<string, string>; parts?: Record<string, MakePart[]>; existing?: Record<string, Record<string, string>>; subject?: string; pagePdf?: PdfPageRef[] }): MakeCheck {
  const { run, processed: p } = input;
  const top = Object.keys(input.texts).find((n) => /(^|\/)작업\.json$/.test(n));
  const prefix = top ? top.slice(0, -'작업.json'.length) : '';
  const t = Object.fromEntries(Object.entries(input.texts).map(([k, v]) => [prefix && k.startsWith(prefix) ? k.slice(prefix.length) : k, v.replace(/^\uFEFF/, '')]));
  let job: unknown = null;
  try { job = JSON.parse(t['작업.json'] ?? ''); } catch { /* 아래에서 */ }
  const j = job as { 작업?: string; 번호?: number; 과목?: string } | null;
  if (!j || j.작업 !== '만들기' || Number(j.번호) !== run) return { rejected: !j ? '결과 zip에 작업.json이 없어요' : `이 결과는 다른 일(${j.작업} ${j.번호}번)의 것이에요. 지금 기다리는 건 만들기 ${run}번이에요`, chapters: [], lectures: [] };
  if (input.subject && j.과목 !== input.subject) return { rejected: '다른 과목의 결과예요.', chapters: [], lectures: [] };
  for (const name of Object.keys(t)) {
    const m = /^([^/]+)\/(개념\.md|뼈대\.md|(?:설명|펫쌤)_[^/]+\.md|문제\.md)$/.exec(name);
    if (m && (!input.chapters.includes(m[1]!) || (input.parts && !(input.parts[m[1]!] ?? []).flatMap((p) => PART_FILES[p]).includes(m[2]!))))
      return { rejected: `요청 범위 밖의 파일 ${name}이 있어요. 이번에 요청한 장·종류만 돌려주세요.`, chapters: [], lectures: [] };
  }

  const chapters: ChapterResult[] = input.chapters.map((c) => {
    const parts = input.parts?.[c] ?? [...MAKE_PARTS];
    const names = parts.flatMap((p) => PART_FILES[p]);
    const baseline = resultFiles(input.existing?.[c]);
    const files = { ...baseline, ...Object.fromEntries(names.filter((n) => t[`${c}/${n}`] !== undefined).map((n) => [n, t[`${c}/${n}`]!])) };
    const missing = names.filter((n) => !t[`${c}/${n}`]?.trim());
    if (!files['개념.md']?.trim() && !missing.includes('개념.md')) missing.push('개념.md');
    if (missing.length) return { chapter: c, missing, files, parts };
    // 쪽 PDF에서 고른 그림 — 다른 장의 키와만 겹치지 않으면 된다(같은 장을 다시 만들면 같은 키를 다시 쓴다)
    const taken = new Set(p.figures.filter((f) => f.chapter !== c).map((f) => f.key));
    const fig = readFigureJson(c, t[`${c}/그림.json`], input.pagePdf ?? [], taken);
    const cfg = configOf(p, c);
    cfg.figures = [...new Set([...cfg.figures, ...fig.figures.map((f) => f.key)])];
    const { parsed, report } = readResult({ skeleton: files['개념.md']!, pets: Object.fromEntries(SAMS.map((s) => [VOICE[s], files[`설명_${s}.md`]!])), quizzes: files['문제.md']! }, cfg);
    // 종류를 나눠 만드는 중에는 아직 요청하지 않은 설명·문제의 빈칸으로 막지 않는다.
    report.errors = report.errors.filter((e) => e.file === '뼈대.md' || (e.file.startsWith('펫쌤') && parts.includes('설명')) || (e.file === '문제.md' && parts.includes('문제')));
    // 항목 키·목차가 바뀌어도 받는다 — 반영(buildMergePlan)이 같은 키는 같은 블록으로 잇고, 빠진 항목은 미리보기에서 알린다
    let inCode = false;
    for (const [index, line] of files['개념.md']!.split('\n').entries()) {
      if (/^\s*(```|~~~)/.test(line)) { inCode = !inCode; continue; }
      if (!inCode && /^(?:[-+*]\s+)?\*\*\[시험 제외/.test(line.trim()) && (!/교수님 명시/.test(line) || !/\d{4}-\d{2}-\d{2}/.test(line) || !/범위[:：]/.test(line) || !/근거[:：]/.test(line))) report.errors.push({ file: '개념.md', line: index + 1, message: '시험 제외 표시에 교수님 명시·날짜·범위·근거가 필요해요.' });
    }
    // 지금 검사기는 옛 파일 이름(뼈대.md·펫쌤_<쌤>.md)으로 말한다 — 화면엔 새 이름으로
    const rename = (f: string) => f.replace('뼈대.md', '개념.md').replace(/^펫쌤_/, '설명_');
    for (const x of [...report.errors, ...report.warnings]) x.file = rename(x.file);
    // 그림.json의 틀린 줄은 그 그림만 뺀다(경고). 글이 그 키를 쓰면 위 검사가 '없는 그림'으로 막는다
    report.warnings.push(...fig.errors);
    return { chapter: c, missing, parsed, report, files, parts, ...(fig.figures.length ? { figures: fig.figures } : {}) };
  });

  // 개념 박스의 키: 이번에 통과한 장 + 이미 만든 장
  const keysOf: Record<string, Set<string>> = {};
  for (const r of chapters) if (r.parsed && !r.report!.errors.length) keysOf[r.chapter] = new Set(allItems(r.parsed.chapters).map((x) => x.item.key));
  for (const [c, text] of Object.entries(input.madeConcepts)) keysOf[c] = new Set([...text.matchAll(/^▸\s+(\S+)/gm)].map((m) => m[1]!));

  const lectures: LectureResult[] = input.lectures.map((date) => parseLecture(date, t, keysOf));
  const fixes: Record<string, string> = {};
  const fixErrors: string[] = [];
  for (const c of input.chapters) { const r = readFixJson(c, t[`${c}/교정.json`]); Object.assign(fixes, r.fixes); fixErrors.push(...r.errors); }
  return { chapters, lectures, scope: [...new Set([...input.chapters, ...Object.keys(input.madeConcepts)])], ...(Object.keys(fixes).length ? { fixes } : {}), ...(fixErrors.length ? { fixErrors } : {}) };
}
