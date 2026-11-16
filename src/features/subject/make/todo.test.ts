import { describe, expect, it } from 'vitest';
import type { Material } from '../../../types/schema';
import { assignShorts, autoChapters } from './process';
import { nextTask, type Task } from './todo';
import { emptyProcessed, type ProcChapter, type Processed, type Workbench } from './workbench';

const mat = (id: string, name: string, kind: Material['kind'], pageCount: number, chars: number): Material => ({
  id, subjectId: 's', name, kind, pageCount, pageChars: Array.from({ length: pageCount }, () => chars), createdAt: `2026-11-15T00:00:0${id.length % 10}Z`,
});
const wbOf = (processed: Processed, results: Workbench['results'] = {}): Workbench => ({ processed, results, runs: [], applied: {} });
/** 사이트가 늘 하는 정리: 짧은 이름 붙이기, (교재 없으면) 노트마다 장 */
const norm = (p: Processed, mats: Material[]) => autoChapters(assignShorts(p, mats), mats);
const ch = (key: string, ranges: ProcChapter['ranges'], extra: Partial<ProcChapter> = {}): ProcChapter => ({ key, title: key, ranges, make: true, lectures: [], ...extra });
const made = { '개념.md': '### 단원', '설명_딱쌤.md': 'x', '설명_다정쌤.md': 'x', '설명_야야쌤.md': 'x', '문제.md': 'x', '수업기록.md': '' };
const kind = (t: Task | null) => t?.kind ?? '없음';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('할 일 정하기 (v3)', () => {
  it('아무것도 없으면 할 일 없음 (화면은 원본 넣기만)', () => {
    expect(nextTask({ materials: [], wb: wbOf(emptyProcessed()), lectures: [] })).toBeNull();
  });

  it('스캔 교재: 목차 → 가공(만들 장 쪽만) → 만들기', () => {
    const mats = [mat('book', '생명과학.pdf', 'textbook', 522, 0), mat('n7', '7장.md', 'slides', 1, 2000)];
    let p = norm(emptyProcessed(), mats);
    const t1 = nextTask({ materials: mats, wb: wbOf(p), lectures: ['2026-10-29'] });
    expect(kind(t1)).toBe('목차');
    expect(t1!.files).toContain('교재/교재/p0001.jpg');
    expect(t1!.files).toContain('교재/교재/p0183.jpg'); // 본문 쪽(쪽 번호 읽기용)
    expect(t1!.files).toContain('강의노트/7장.md');
    expect(t1!.files).toContain('전사본/2026-10-29.txt');

    // 목차를 받은 뒤 (차이 8, 7장 138–155에 노트, 8장은 노트·수업 없음)
    p = { ...p, tocDone: true, materials: { ...p.materials, book: { ...p.materials.book!, pageOffset: 8 } },
      chapters: { '7장': ch('7장', { 교재: { from: 138, through: 155 } }, { noteId: 'n7', lectures: ['2026-10-29'] }), '8장': ch('8장', { 교재: { from: 156, through: 175 } }, { make: false }) } };
    const t2 = nextTask({ materials: mats, wb: wbOf(p), lectures: ['2026-10-29'] });
    expect(kind(t2)).toBe('가공');
    if (t2?.kind !== '가공') throw new Error();
    expect(t2.pages).toEqual([{ materialId: 'book', chapter: '7장', pdfPages: range(146, 163) }]);

    p = { ...p, readPages: { book: range(146, 163) } };
    const t3 = nextTask({ materials: mats, wb: wbOf(p), lectures: ['2026-10-29'] });
    expect(t3).toMatchObject({ kind: '만들기', ai: 'ChatGPT', chapters: ['7장'], lectures: ['2026-10-29'], touched: [] });
    expect(t3!.files).toEqual(expect.arrayContaining(['지시서/개념.md', '지시서/설명.md', '지시서/문제.md', '7장/README.md', '7장/교재.md', '7장/강의노트.md', '수업/전사본_2026-10-29.txt']));
    expect(t3!.files.some((f) => f.startsWith('8장/'))).toBe(false);
  });

  it('글자 교재: 목차는 글로, 가공은 그림만 (같은 쪽 범위)', () => {
    const mats = [mat('book', '교재.pdf', 'textbook', 300, 1500), mat('n1', '1장.md', 'slides', 1, 2000)];
    let p = norm(emptyProcessed(), mats);
    const t1 = nextTask({ materials: mats, wb: wbOf(p), lectures: [] });
    expect(t1!.files).toContain('교재/교재/차례.md');
    expect(t1!.files.some((f) => f.endsWith('.jpg'))).toBe(false);
    p = { ...p, tocDone: true, chapters: { '1장': ch('1장', { 교재: { from: 1, through: 20 } }, { noteId: 'n1' }) } };
    expect(nextTask({ materials: mats, wb: wbOf(p), lectures: [] })).toMatchObject({ kind: '가공', pages: [{ materialId: 'book', chapter: '1장', pdfPages: range(1, 20) }] });
  });

  it('교재 없음 (오픈소스SW입문): 목차 없이 슬라이드 그림 가공 → 만들기', () => {
    const mats = [mat('m0', '00_강의개요.pdf', 'slides', 5, 300), mat('m1', '01_linux.pdf', 'slides', 26, 300), mat('m2', '02_bash.pdf', 'slides', 62, 300)];
    let p = norm(emptyProcessed(), mats);
    const t1 = nextTask({ materials: mats, wb: wbOf(p), lectures: [] });
    expect(kind(t1)).toBe('가공');
    if (t1?.kind !== '가공') throw new Error();
    expect(t1.pages.map((a) => [a.chapter, a.pdfPages.length])).toEqual([['1장', 26], ['2장', 62]]);
    expect(t1.files).toContain(`${p.materials.m1!.short}/p0001.jpg`);
    p = { ...p, readPages: { m1: range(1, 26), m2: range(1, 62) } };
    const t2 = nextTask({ materials: mats, wb: wbOf(p), lectures: [] });
    expect(t2).toMatchObject({ kind: '만들기', chapters: ['1장', '2장'], lectures: [] });
    expect(t2!.files).toContain('1장/강의노트.md');
    expect(t2!.files.some((f) => f.startsWith('수업/'))).toBe(false); // 새 장만: 수업 폴더 없음
  });

  it('md 노트만: 가공 없이 바로 만들기', () => {
    const mats = [mat('n1', '1장.md', 'slides', 1, 3000)];
    expect(kind(nextTask({ materials: mats, wb: wbOf(norm(emptyProcessed(), mats)), lectures: [] }))).toBe('만들기');
  });

  it('새 수업만 (교재 없음 — 어느 장인지 모름): 만든 장 모두가 후보, 장 폴더 없음', () => {
    const mats = [mat('n1', '1장.md', 'slides', 1, 3000), mat('n2', '2장.md', 'slides', 1, 3000)];
    const p = { ...norm(emptyProcessed(), mats), lecturesSeen: ['2026-10-30'] };
    const wb = wbOf(p, { '1장': made, '2장': made });
    const t = nextTask({ materials: mats, wb, lectures: ['2026-10-30', '2026-11-06'] });
    expect(t).toMatchObject({ kind: '만들기', chapters: [], lectures: ['2026-11-06'], touched: ['1장', '2장'] });
    expect(t!.files).not.toContain('지시서/개념.md');
    expect(t!.files).toEqual(expect.arrayContaining(['수업/README.md', '수업/전사본_2026-11-06.txt', '수업/1장/개념.md', '수업/1장/설명_딱쌤.md', '수업/1장/수업기록.md']));
    expect(t!.files.some((f) => /^\d+장\//.test(f))).toBe(false);
  });

  it('수업이 장 중간까지 — 다음 수업이 같은 장을 다룸: 그 장만 후보, 옛 수업도 함께(그 개념을 처음부터 다시 쓰려고)', () => {
    const mats = [mat('book', '교재.pdf', 'textbook', 300, 1500)];
    const p: Processed = { ...assignShorts(emptyProcessed(), mats), tocDone: true, lecturesSeen: ['2026-10-29'], readPages: { book: range(1, 40) },
      chapters: { '1장': ch('1장', { 교재: { from: 1, through: 20 } }, { lectures: ['2026-10-29', '2026-11-05'] }), '2장': ch('2장', { 교재: { from: 21, through: 40 } }, { lectures: [] }) } };
    const t = nextTask({ materials: mats, wb: wbOf(p, { '1장': made, '2장': made }), lectures: ['2026-10-29', '2026-11-05'] });
    expect(t).toMatchObject({ kind: '만들기', chapters: [], lectures: ['2026-11-05'], touched: ['1장'] });
    expect(t!.files).toEqual(expect.arrayContaining(['수업/전사본_2026-10-29.txt', '수업/전사본_2026-11-05.txt', '수업/1장/개념.md']));
    expect(t!.files.some((f) => f.startsWith('수업/2장/'))).toBe(false);
  });

  it('수업이 아직 만들지 않은 장을 다룸: 그 장을 만들 장에 넣는다 (가공부터)', () => {
    const mats = [mat('book', '교재.pdf', 'textbook', 300, 0)];
    const p: Processed = { ...assignShorts(emptyProcessed(), mats), tocDone: true, lecturesSeen: ['2026-10-29'], readPages: { book: range(1, 20) },
      chapters: { '1장': ch('1장', { 교재: { from: 1, through: 20 } }, { lectures: ['2026-10-29'] }), '2장': ch('2장', { 교재: { from: 21, through: 30 } }, { make: false, lectures: ['2026-11-12'] }) } };
    const wb = wbOf(p, { '1장': made });
    const t = nextTask({ materials: mats, wb, lectures: ['2026-10-29', '2026-11-12'] });
    expect(t).toMatchObject({ kind: '가공', pages: [{ materialId: 'book', chapter: '2장', pdfPages: range(21, 30) }] });
    const t2 = nextTask({ materials: mats, wb: { ...wb, processed: { ...p, readPages: { book: range(1, 30) } } }, lectures: ['2026-10-29', '2026-11-12'] });
    expect(t2).toMatchObject({ kind: '만들기', chapters: ['2장'], lectures: ['2026-11-12'], touched: [] });
  });

  it('새 장 + 새 수업은 zip 하나로, 다 됐으면 할 일 없음', () => {
    const mats = [mat('n1', '1장.md', 'slides', 1, 3000), mat('n2', '2장.md', 'slides', 1, 3000)];
    const p = { ...norm(emptyProcessed(), mats), lecturesSeen: ['2026-10-30'] };
    const t = nextTask({ materials: mats, wb: wbOf(p, { '1장': made }), lectures: ['2026-10-30', '2026-11-06'], makeAi: 'Gemini' });
    expect(t).toMatchObject({ kind: '만들기', ai: 'Gemini', chapters: ['2장'], lectures: ['2026-11-06'], touched: ['1장'] });
    expect(nextTask({ materials: mats, wb: wbOf({ ...p, lecturesSeen: ['2026-10-30', '2026-11-06'] }, { '1장': made, '2장': made }), lectures: ['2026-10-30', '2026-11-06'] })).toBeNull();
  });

  it('사진·스캔 기출은 통째로 가공', () => {
    const mats = [mat('n1', '1장.md', 'slides', 1, 3000), mat('q', '퀴즈1.jpg', 'past-exam', 1, 0)];
    expect(nextTask({ materials: mats, wb: wbOf(norm(emptyProcessed(), mats)), lectures: [] })).toMatchObject({ kind: '가공', whole: ['q'], files: ['README.md', '작업.json', '기출/퀴즈1.jpg'] });
  });
});
