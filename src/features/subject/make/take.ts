/**
 * ④ 결과 넣기 — tools/workflow/take.py를 옮긴 것 + 검사기(src/core/workflow)로 검사.
 * 받은것.zip(안은 받은것/<장>/<파일> 또는 <장>/<파일>, 다운로드 이름 <장>_<파일>도) → 장마다 결과 파일 →
 * 쓰기로 한 결과(results)에 겹쳐 놓고, 펫쌤·강조에 달린 날짜로 장 ↔ 수업을 잇고, 검사한다. 순수 함수.
 */
import { noteOutline, readResult, type WfConfig, type WfParsed, type WfReport } from '../../../core';
import type { LectureSession, Material, PetVoice } from '../../../types/schema';
import { chapterFigures, PETS } from './generate';
import { isScanned } from './process';
import type { Workbench } from './workbench';

const RESULT_FILES = new Set(['뼈대.md', ...PETS, '강조.md', '문제.md']);

/** zip 안 이름들 → 장 → 파일 → 글. 결과 파일이 아닌 것(README·보낸 자료)은 버린다 */
export function sortReturned(entries: { name: string; text: string }[]): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const e of entries) {
    const parts = e.name.replace(/\\/g, '/').split('/').filter(Boolean);
    if (parts.includes('..')) continue;
    let chapter = parts.find((x) => /^\d+장$/.test(x));
    let file = parts.at(-1)!;
    // 다운로드 이름 그대로 "7장_뼈대.md"
    const flat = /^(\d+장)_(.+)$/.exec(file);
    if (!chapter && flat) { chapter = flat[1]; file = flat[2]!; }
    if (!chapter || !RESULT_FILES.has(file)) continue;
    (out[chapter] ??= {})[file] = e.text.replace(/\r\n/g, '\n');
  }
  return out;
}

const DATE_LINE = /^▸\s+\S+\s+(?:설명|강조)\s+(\d{4}-\d{2}-\d{2})\s*$/gm;

/** 펫쌤·강조에 달린 수업 날짜 (전사본이 있는 날만) */
export function datesIn(files: Record<string, string>, lectures: LectureSession[]): string[] {
  const have = new Set(lectures.filter((l) => l.transcriptText.trim()).map((l) => l.date));
  const found = new Set<string>();
  for (const [name, text] of Object.entries(files)) {
    if (!name.startsWith('펫쌤_') && name !== '강조.md') continue;
    for (const m of text.matchAll(DATE_LINE)) if (have.has(m[1]!)) found.add(m[1]!);
  }
  return [...found].sort();
}

/** 글자 PDF 슬라이드의 내용 있는 쪽 (저작권 한 줄만 있는 쪽은 뺀다) — 출처에 안 나오면 검사기가 경고 */
const SLIDE_CONTENT = 50;
function slidePages(wb: Workbench, chapter: string, materials: Material[]): Record<string, number[]> {
  const ch = wb.processed.chapters[chapter];
  const out: Record<string, number[]> = {};
  for (const [short, r] of Object.entries(ch?.ranges ?? {})) {
    const id = Object.values(wb.processed.materials).find((m) => m.short === short)?.materialId;
    const m = materials.find((x) => x.id === id);
    if (!m || m.kind === 'textbook' || !/\.pdf$/i.test(m.name) || !m.pageChars || isScanned(m)) continue;
    const pages: number[] = [];
    for (let p = r.from; p <= r.through; p++) if ((m.pageChars[p - 1] ?? 0) > SLIDE_CONTENT) pages.push(p);
    out[short] = pages;
  }
  return out;
}

const VOICE_FILE: Record<PetVoice, string> = { ttak: PETS[0]!, dajeong: PETS[1]!, yaya: PETS[2]! };

export type ChapterCheck = {
  chapter: string;
  /** 이번에 받은 파일 이름 */
  got: string[];
  /** 받은 것 + 이미 쓰기로 한 것 */
  files: Record<string, string>;
  lectures: string[];
  report: WfReport;
  parsed: WfParsed;
  /** 이번에 받아야 했는데 안 온 파일 */
  missing: string[];
};

/**
 * 장 하나 검사. expected = 이번 맡김에서 돌려받기로 한 파일(보정은 바뀐 경우만이라 빠져도 된다).
 * noteText = 이 장 강의노트가 md면 그 글 — 노트의 제목·소주제가 뼈대에 빠짐없이 있는지 본다.
 */
export function checkChapter(wb: Workbench, chapter: string, got: Record<string, string>, materials: Material[], lectures: LectureSession[], noteText: string, expected: string[] = []): ChapterCheck {
  const ch = wb.processed.chapters[chapter];
  const files = { ...(wb.results[chapter] ?? {}), ...got };
  const linked = [...new Set([...(ch?.lectures ?? []), ...datesIn(files, lectures)])].sort();
  const cfg: WfConfig = {
    materials: ch?.ranges ?? {},
    figures: chapterFigures(wb.processed, chapter, materials).map((f) => f.key),
    lectureDates: linked,
    ...(noteText ? { outline: noteOutline(noteText, ch?.skip) } : {}),
    slidePages: slidePages(wb, chapter, materials),
  };
  const pets = Object.fromEntries(Object.entries(VOICE_FILE).map(([v, f]) => [v, files[f] ?? ''])) as Record<PetVoice, string>;
  const { report, parsed } = readResult({ skeleton: files['뼈대.md'] ?? '', pets, emphasis: files['강조.md'] ?? '', quizzes: files['문제.md'] ?? '' }, cfg);
  if (!ch) report.errors.unshift({ file: chapter, line: 0, message: `가공 데이터에 없는 장이에요` });
  return { chapter, got: Object.keys(got), files, lectures: linked, report, parsed, missing: expected.filter((f) => !got[f] && !(wb.results[chapter] ?? {})[f]) };
}

/** 장마다 돌려받을 파일 (③ 계획에서) */
export function expectedFiles(plan: string[]): string[] {
  return plan.flatMap((s) => (s === '뼈대' ? ['뼈대.md'] : s === '펫쌤' ? PETS : s === '강조' ? [] /* 수업이 없으면 안 온다 */ : s === '문제' ? ['문제.md'] : []));
}
