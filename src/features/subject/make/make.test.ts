import { describe, expect, it } from 'vitest';
import type { LectureSession, Material } from '../../../types/schema';
import { buildGenZip, genPlan, newLectures, PETS, zipOrder } from './generate';
import { applyRead, applyToc, assignShorts, autoChapters, figureKey, nextReadBatch, processState } from './process';
import { checkChapter, sortReturned } from './take';
import { emptyProcessed, readWorkbench, type Workbench } from './workbench';
// 실제 결과 (과목/오픈소스SW입문/Work/1장 — 서버 CLI로 검사·반영한 것)
import oss1Skeleton from '../../../../과목/오픈소스SW입문/Work/1장/뼈대.md?raw';
import oss1Ttak from '../../../../과목/오픈소스SW입문/Work/1장/펫쌤_딱쌤.md?raw';
import oss1Dajeong from '../../../../과목/오픈소스SW입문/Work/1장/펫쌤_다정쌤.md?raw';
import oss1Yaya from '../../../../과목/오픈소스SW입문/Work/1장/펫쌤_야야쌤.md?raw';
import oss1Quiz from '../../../../과목/오픈소스SW입문/Work/1장/문제.md?raw';
import ossCfg from '../../../../과목/오픈소스SW입문/Work/과목.json';

const mat = (id: string, name: string, kind: Material['kind'], pageCount: number, chars: number, extra: Partial<Material> = {}): Material => ({
  id, subjectId: 's', name, kind, pageCount, pageChars: Array.from({ length: pageCount }, () => chars), createdAt: `2026-11-15T00:00:0${id.length % 10}Z`, ...extra,
});
const lec = (date: string, text = '오늘은 리눅스를 배웁니다'): LectureSession => ({ id: `l${date}`, subjectId: 's', date, liveScratchpad: '', transcriptText: text, createdAt: '' });
const wbOf = (processed = emptyProcessed()): Workbench => ({ processed, results: {}, runs: [], applied: {} });

describe('② 가공', () => {
  it('교재 없는 과목: 강의노트(글자 PDF)마다 장 하나, 강의 개요는 장이 아님, ②가 필요 없다', () => {
    const mats = [mat('m0', '00_강의개요.pdf', 'slides', 5, 300), mat('m1', '01_linux.pdf', 'slides', 26, 300), mat('m2', '02_bash.pdf', 'slides', 62, 300)];
    let p = assignShorts(emptyProcessed(), mats);
    p = autoChapters(p, mats);
    expect(Object.keys(p.chapters)).toEqual(['1장', '2장']);
    expect(p.chapters['2장']!.ranges).toEqual({ [p.materials.m2!.short]: { from: 1, through: 62 } });
    expect(p.notChapters).toEqual(['m0']);
    expect(processState(p, mats)).toEqual({ toc: false, pages: 0, whole: 0 });
    // 다시 돌려도 장이 늘지 않는다
    expect(Object.keys(autoChapters(p, mats).chapters)).toHaveLength(2);
  });

  it('스캔 교재: 차례 읽기 → 장 쪽 읽기 묶음 → 쪽 글·그림 위치', () => {
    const mats = [mat('book', '교재.pdf', 'textbook', 400, 0), mat('n7', '7장.md', 'slides', 1, 2000), mat('q', '퀴즈.jpg', 'past-exam', 1, 0)];
    let p = assignShorts(emptyProcessed(), mats);
    expect(p.materials.book!.short).toBe('교재');
    expect(processState(p, mats).toc).toBe(true);
    const toc = applyToc('```json\n{"pageOffset":{"교재":8},"pageCheck":{"교재":[[183,175],[287,279]]},"chapters":[{"key":"7장","title":"진화","textbook":{"교재":{"from":138,"through":155}},"note":"7장.md","skip":["교재 연습문제"]},{"key":"8장","title":"종분화","textbook":{"교재":{"from":156,"through":175}}}],"notChapters":[]}\n```', p, mats);
    expect(toc.problems).toEqual([]);
    p = toc.processed;
    expect(p.chapters['7장']).toMatchObject({ make: true, noteId: 'n7', skip: ['교재 연습문제'] });
    expect(p.chapters['8장']!.make).toBe(false); // 노트 없는 장은 기본으로 안 만든다
    expect(p.materials.book!.pageOffset).toBe(8);
    expect(processState(p, mats)).toEqual({ toc: false, pages: 18, whole: 1 });

    const batch = nextReadBatch(p, mats, 1)!;
    expect(batch.pages).toEqual([{ materialId: 'book', chapter: '7장', pdfPages: Array.from({ length: 18 }, (_, i) => 146 + i) }]);
    expect(batch.whole).toEqual(['q']);
    const pages = Object.fromEntries(batch.pages[0]!.pdfPages.slice(0, 17).map((pg) => [pg, `쪽 ${pg}`]));
    const got = applyRead(JSON.stringify({
      pages: { 교재: pages },
      figures: [{ chapter: '7장', label: '그림 7.1', material: '교재', pdfPage: 147, box: [50, 100, 950, 600], caption: '날지 못하는 새' }, { material: '교재', pdfPage: 999, box: [0, 0, 1, 1] }],
      exercises: { '7장': '1. 다윈은?' },
      files: { [`자료/${p.materials.q!.short}/퀴즈.jpg`]: { chapter: '7장', kind: 'exam', text: '퀴즈 1번' } },
    }), batch, p, mats);
    expect(got.newFigures.map((f) => [f.key, f.pdfPage, f.caption])).toEqual([['c7-01', 147, '그림 7.1 날지 못하는 새']]);
    expect(got.problems.join()).toMatch(/1쪽을 못 받았어요.*163/);
    expect(got.problems.join()).toMatch(/맡긴 쪽이 아니에요/);
    expect(got.processed.exercises['7장']).toContain('퀴즈 1번');
    // 못 받은 쪽만 다음 묶음에
    expect(nextReadBatch(got.processed, mats, 2)!.pages[0]!.pdfPages).toEqual([163]);
  });

  it('차례: 쪽 번호 짝이 pageOffset과 다르면 받지 않고, 끝 쪽이 없으면 다음 장 첫 쪽 − 1·책 끝으로 채운다', () => {
    const mats = [mat('book', '교재.pdf', 'textbook', 522, 0)];
    const p = assignShorts(emptyProcessed(), mats);
    const ch = (through: number | null) => [{ key: '18장', textbook: { 교재: { from: 412, through: 439 } } }, { key: '19장', textbook: { 교재: { from: 440, through } } }];
    // 2회차 실제: ChatGPT가 pageOffset 10 (맞는 값 8)
    expect(applyToc(JSON.stringify({ pageOffset: { 교재: 10 }, pageCheck: { 교재: [[183, 175], [287, 279]] }, chapters: ch(null) }), p, mats).problems.join()).toMatch(/짝으로는 8/);
    expect(applyToc(JSON.stringify({ pageOffset: { 교재: 8 }, pageCheck: { 교재: [[183, 175], [287, 280]] }, chapters: ch(null) }), p, mats).problems.join()).toMatch(/짝마다 차이가 달라요/);
    expect(applyToc(JSON.stringify({ pageOffset: { 교재: 8 }, chapters: ch(null) }), p, mats).problems.join()).toMatch(/pageCheck/);
    const ok = applyToc(JSON.stringify({ pageCheck: { 교재: [[183, 175], [287, 279], [392, 384]] }, chapters: [{ key: '18장', textbook: { 교재: { from: 412 } } }, ...ch(null).slice(1)] }), p, mats);
    expect(ok.problems).toEqual([]);
    expect(ok.processed.materials.book!.pageOffset).toBe(8);
    expect(ok.processed.chapters['18장']!.ranges['교재']).toEqual({ from: 412, through: 439 });
    expect(ok.processed.chapters['19장']!.ranges['교재']).toEqual({ from: 440, through: 514 });
    // 3회차 실제: 차례에 1장 첫 쪽이 로마 숫자 "X"로 찍혀 ChatGPT가 "from": "X" — 결과 전체를 거부하지 않고 1로 채운다
    const roman = applyToc(JSON.stringify({ pageOffset: { 교재: 8 }, pageCheck: { 교재: [[183, 175], [287, 279], [392, 384]] }, chapters: [{ key: '1장', textbook: { 교재: { from: 'X', through: 29 } } }, { key: '2장', textbook: { 교재: { from: 30, through: 53 } } }, { key: '3장', textbook: { 교재: { through: 71 } } }] }), p, mats);
    expect(roman.problems).toEqual([]);
    expect(roman.processed.chapters['1장']!.ranges['교재']).toEqual({ from: 1, through: 29 });
    expect(roman.processed.chapters['3장']!.ranges['교재']).toEqual({ from: 54, through: 71 });
  });

  it('그림 키는 장 번호·그림 번호, 겹치면 뒤에 붙인다', () => {
    const taken = new Set<string>();
    expect(figureKey('7장', '그림 7.1', taken)).toBe('c7-01');
    expect(figureKey('7장', '그림 7.12b', taken)).toBe('c7-12b');
    expect(figureKey('7장', '그림 7.1', taken)).toBe('c7-01~2');
    expect(figureKey('7장', '사진', taken)).toMatch(/^c7-f/);
  });
});

describe('③ 생성 zip (make_zip 버튼 하나 규칙)', () => {
  const mats = [mat('m1', '01_linux.pdf', 'slides', 3, 300)];
  const p = autoChapters(assignShorts(emptyProcessed(), mats), mats);
  const pageTexts = { m1: { 1: 'Linux 소개', 2: 'ls 명령', 3: '' } };

  it('새 장: 뼈대·펫쌤·문제, 수업이 있으면 강조, 결과가 있으면 다시 안 만든다', () => {
    expect(genPlan(wbOf(p), [])).toEqual({ '1장': ['뼈대', '펫쌤', '문제'] });
    expect(genPlan(wbOf(p), [lec('2026-10-30')])).toEqual({ '1장': ['뼈대', '펫쌤', '강조', '문제'] });
    const done: Workbench = { ...wbOf(p), results: { '1장': Object.fromEntries(['뼈대.md', ...PETS, '문제.md'].map((f) => [f, 'x'])) } };
    expect(genPlan(done, [])).toEqual({});
    // 새 수업이 오면 이미 펫쌤이 있는 장은 보정 (+ 강조 없으면 강조)
    expect(genPlan(done, [lec('2026-11-04')])).toEqual({ '1장': ['강조', '보정'] });
    const seen = { ...done, processed: { ...done.processed, lecturesSeen: ['2026-11-04'] } };
    expect(newLectures(seen.processed, [lec('2026-11-04')])).toEqual([]);
  });

  it('zip 내용: README가 맨 앞, 장 폴더에 자료글·그림목록·원본 PDF 요청, Gemini 고정', () => {
    const z = buildGenZip({ subject: '오픈소스SW입문', wb: wbOf(p), materials: mats, lectures: [lec('2026-10-30')], pageTexts })!;
    const names = Object.keys(z.files).sort(zipOrder);
    expect(names[0]).toBe('README.md');
    expect(names[1]).toBe('지금까지.md');
    expect(names).toContain('1장/README.md');
    expect(names).toContain('수업/전사본_2026-10-30.txt');
    expect(names).toContain('지시서/뼈대.md');
    expect(z.files['README.md']).toContain('AI(Gemini)');
    expect(z.files['1장/자료글.md']).toContain('## 노트1 2\n\nls 명령');
    expect(z.files['1장/그림목록.md']).toContain('`fig:c1-p02`');
    expect(z.pdfs).toEqual([{ path: '1장/노트1.pdf', materialId: 'm1', from: 1, through: 3 }]);
    expect(z.guides).toMatch(/뼈대 판 \d+/);
  });
});

describe('④ 결과 넣기·검사 — 실제 오픈소스SW입문 1장 결과로', () => {
  const raw: Record<string, string> = { '뼈대.md': oss1Skeleton, [PETS[0]!]: oss1Ttak, [PETS[1]!]: oss1Dajeong, [PETS[2]!]: oss1Yaya, '문제.md': oss1Quiz };
  const read = (f: string) => raw[f]!.replace(/fig:foss-1-/g, 'fig:c1-');
  const range = (ossCfg as { chapters: Record<string, { materials: Record<string, { from: number; through: number }> }> }).chapters['1장']!.materials['리눅스노트']!;

  it('받은것.zip 구조 세 가지를 모두 읽고, 결과 파일이 아닌 것은 버린다', () => {
    const got = sortReturned([
      { name: '받은것/1장/뼈대.md', text: 'a' },
      { name: '2장/문제.md', text: 'b' },
      { name: '3장_강조.md', text: 'c' },
      { name: 'README.md', text: 'x' },
      { name: '받은것/1장/메모.md', text: 'x' },
    ]);
    expect(got).toEqual({ '1장': { '뼈대.md': 'a' }, '2장': { '문제.md': 'b' }, '3장': { '강조.md': 'c' } });
  });

  it('검사기를 통과한다 (CLI npm run workflow -- check와 같은 결과)', () => {
    const mats = [mat('linux', '01_linux_beginner_20250908.pdf', 'slides', range.through, 300)];
    let p = assignShorts(emptyProcessed(), mats);
    p = { ...p, materials: { linux: { materialId: 'linux', short: '리눅스노트' } } };
    p = autoChapters(p, mats);
    const files = Object.fromEntries(['뼈대.md', ...PETS, '문제.md'].map((f) => [f, read(f)]));
    const dates = [...new Set([...Object.values(files).join('\n').matchAll(/▸ \S+ (?:설명|강조) (\d{4}-\d{2}-\d{2})/g)].map((m) => m[1]!))];
    const r = checkChapter(readWorkbench({ processed: p }), '1장', files, mats, dates.map((d) => lec(d)), '');
    expect(r.report.errors).toEqual([]);
    expect(r.report.stats.items).toBeGreaterThan(10);
    expect(r.lectures).toEqual(dates.sort());
  });
});
