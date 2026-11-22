/**
 * 🪄 v3 만들기 결과 검사 (docs/MAGIC_V3.md 4절 ②) — 순수 함수.
 * 장은 지금 검사기(src/core/workflow readResult)를 그대로 쓴다: 개념.md = 뼈대, 설명_<쌤>.md = 쌤 파일, 문제.md.
 * 수업 블록은 여기서: 머리줄 모양, 장·키가 개념 박스에 있나, 세 쌤 머리줄이 같은가. 장 하나·수업 하나가 틀려도 나머지는 받는다.
 */
import { allItems, readResult, type WfParsed, type WfReport } from '../../../core';
import type { PetVoice } from '../../../types/schema';
import { SAMS } from './todo';
import type { LectureNote, Processed } from './workbench';
import { MAKE_PARTS, PART_FILES, resultFiles, type MakePart } from './generation';
import { sameRevisionStructure } from './revise';

const VOICE: Record<(typeof SAMS)[number], PetVoice> = { 딱쌤: 'ttak', 다정쌤: 'dajeong', 야야쌤: 'yaya' };

export type ChapterResult = { chapter: string; missing: string[]; parsed?: WfParsed; report?: WfReport; files: Record<string, string>; parts?: MakePart[] };
export type LectureBlock = LectureNote;
export type LectureResult = { date: string; blocks: LectureBlock[]; errors: string[] };
export type MakeCheck = { rejected?: string; chapters: ChapterResult[]; lectures: LectureResult[]; scope?: string[] };

const BLOCK_HEAD = /^▸\s+(\S+)\s+(\S+)\s+수업(\s+⭐)?\s*$/;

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

export function checkMake(input: { run: number; chapters: string[]; lectures: string[]; processed: Processed; madeConcepts: Record<string, string>; texts: Record<string, string>; parts?: Record<string, MakePart[]>; existing?: Record<string, Record<string, string>>; subject?: string }): MakeCheck {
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
    const { parsed, report } = readResult({ skeleton: files['개념.md']!, pets: Object.fromEntries(SAMS.map((s) => [VOICE[s], files[`설명_${s}.md`]!])), quizzes: files['문제.md']! }, configOf(p, c));
    // 종류를 나눠 만드는 중에는 아직 요청하지 않은 설명·문제의 빈칸으로 막지 않는다.
    report.errors = report.errors.filter((e) => e.file === '뼈대.md' || (e.file.startsWith('펫쌤') && parts.includes('설명')) || (e.file === '문제.md' && parts.includes('문제')));
    if (baseline['개념.md']?.trim() && !sameRevisionStructure(baseline['개념.md'], parsed)) report.errors.push({ file: '개념.md', line: 0, message: '기존 항목 키·순서·목차 계층이 바뀌었어요. 본문과 제목 문구만 고쳐 주세요.' });
    let inCode = false;
    for (const [index, line] of files['개념.md']!.split('\n').entries()) {
      if (/^\s*(```|~~~)/.test(line)) { inCode = !inCode; continue; }
      if (!inCode && /^(?:[-+*]\s+)?\*\*\[시험 제외/.test(line.trim()) && (!/교수님 명시/.test(line) || !/\d{4}-\d{2}-\d{2}/.test(line) || !/범위[:：]/.test(line) || !/근거[:：]/.test(line))) report.errors.push({ file: '개념.md', line: index + 1, message: '시험 제외 표시에 교수님 명시·날짜·범위·근거가 필요해요.' });
    }
    // 지금 검사기는 옛 파일 이름(뼈대.md·펫쌤_<쌤>.md)으로 말한다 — 화면엔 새 이름으로
    const rename = (f: string) => f.replace('뼈대.md', '개념.md').replace(/^펫쌤_/, '설명_');
    for (const x of [...report.errors, ...report.warnings]) x.file = rename(x.file);
    return { chapter: c, missing, parsed, report, files, parts };
  });

  // 개념 박스의 키: 이번에 통과한 장 + 이미 만든 장
  const keysOf: Record<string, Set<string>> = {};
  for (const r of chapters) if (r.parsed && !r.report!.errors.length) keysOf[r.chapter] = new Set(allItems(r.parsed.chapters).map((x) => x.item.key));
  for (const [c, text] of Object.entries(input.madeConcepts)) keysOf[c] = new Set([...text.matchAll(/^▸\s+(\S+)/gm)].map((m) => m[1]!));

  const lectures: LectureResult[] = input.lectures.map((date) => {
    const errors: string[] = [];
    const blocks: LectureBlock[] = [];
    const heads: Record<string, string[]> = {};
    for (const s of SAMS) {
      const file = `수업/${date}/수업_${s}.md`;
      const text = t[file];
      if (text === undefined) { errors.push(`${file}이 안 왔어요`); continue; }
      heads[s] = [];
      let cur: LectureBlock | null = null;
      text.split('\n').forEach((line, i) => {
        if (line.startsWith('▸')) {
          const m = BLOCK_HEAD.exec(line.trim());
          if (!m) { errors.push(`${file}:${i + 1} 머리줄 모양이 "▸ <장> <키> 수업"이 아니에요`); cur = null; return; }
          const [, chapter, key, star] = m;
          if (!keysOf[chapter!]) errors.push(`${file}:${i + 1} ${chapter}은 아직 개념 박스가 없어요`);
          else if (!keysOf[chapter!]!.has(key!)) errors.push(`${file}:${i + 1} ${chapter}에 없는 항목 ${key}`);
          cur = { chapter: chapter!, key: key!, star: !!star, voice: VOICE[s], markdown: '' };
          blocks.push(cur);
          heads[s]!.push(`${chapter} ${key}${star ? ' ⭐' : ''}`);
        } else if (cur) (cur as LectureBlock).markdown += `${line}\n`;
      });
    }
    for (const b of blocks) { b.markdown = b.markdown.trim(); if (!b.markdown) errors.push(`${date} ${b.chapter} ${b.key}: 본문이 비었어요`); }
    const [a, ...rest] = SAMS.map((s) => (heads[s] ?? []).join('|'));
    if (rest.some((x) => x !== a)) errors.push(`${date}: 세 쌤 파일의 머리줄(장·키·⭐)이 서로 달라요`);
    return { date, blocks, errors };
  });
  return { chapters, lectures, scope: [...new Set([...input.chapters, ...Object.keys(input.madeConcepts)])] };
}
