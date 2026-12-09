import { describe, expect, it } from 'vitest';
import type { Material } from '../../../types/schema';
import { assignShorts } from './process';
import { nextTask, readBatches, type Task } from './todo';
import { buildMakeZip } from './makezip';
import { dropMaterial, emptyProcessed, type ProcChapter, type Processed, type Workbench } from './workbench';

let order = 0;
const mat = (id: string, name: string, kind: Material['kind'], pageCount: number, extra: Partial<Material> = {}): Material => ({
  id, subjectId: 's', name, kind, pageCount, pageChars: Array.from({ length: pageCount }, () => 0), createdAt: `2026-11-15T00:00:${String(order++).padStart(2, '0')}Z`, ...extra,
});
/** 0자 PDF는 사이트가 글자 인식으로 읽는다 — AI 가공 묶음을 보는 테스트는 AI에게 맡긴 자료(aiRead)로 둔다 */
const toAi = (p: Processed, mats: Material[]): Processed => ({ ...p, aiRead: mats.map((m) => m.id) });
const wbOf = (processed: Processed, results: Workbench['results'] = {}): Workbench => ({ processed, results, runs: [], applied: {} });
const ch = (key: string): ProcChapter => ({ key, title: key, ranges: {}, make: true, lectures: [] });
const chapters = (...keys: string[]) => Object.fromEntries(keys.map((k) => [k, ch(k)]));
const made = { '개념.md': '### 단원', '설명_딱쌤.md': 'x', '설명_다정쌤.md': 'x', '설명_야야쌤.md': 'x', '문제.md': 'x' };
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const read = (t: Task | null) => (t?.kind === '가공' ? t.asks : null);

describe('할 일 정하기 (v3)', () => {
  it('아무것도 없으면 할 일 없음 (화면은 원본 넣기만)', () => {
    expect(nextTask({ materials: [], wb: wbOf(emptyProcessed()), lectures: [] })).toBeNull();
  });

  it('스캔 교재(저장 조각 여러 개): 고른 장 쪽만, 조각 하나 = 가공 zip 하나, 끝낸 쪽 다음 조각으로. md 노트는 사이트가 읽는다', () => {
    const book = mat('book', '생명과학.pdf', 'textbook', 522, { fileParts: [{ from: 1, through: 110 }, { from: 111, through: 230 }, { from: 231, through: 522 }] });
    const note = mat('n7', '7장.md', 'slides', 1, { pageChars: [500] });
    const mats = [book, note];
    // 고른 쪽이 없으면 교재 전체를 미리 가공하지 않는다
    let p = assignShorts(emptyProcessed(), mats);
    expect(nextTask({ materials: mats, wb: wbOf(p), lectures: [] })).toBeNull();
    p = { ...p, wantPages: { book: [{ from: 100, through: 130 }] } };
    const t1 = nextTask({ materials: mats, wb: wbOf(p), lectures: [] });
    expect(read(t1)).toEqual([{ materialId: 'book', pdfPages: range(100, 110) }]);
    expect(t1!.files).toContain('교재/교재/p0100.jpg');
    expect(t1!.files).toContain('지금장.md');
    // AI가 100~105쪽만 끝냈다 → 남은 106~110쪽부터 (같은 조각)
    p = { ...p, readPages: { book: range(100, 105) } };
    expect(read(nextTask({ materials: mats, wb: wbOf(p), lectures: [] }))).toEqual([{ materialId: 'book', pdfPages: range(106, 110) }]);
    p = { ...p, readPages: { book: range(100, 110) } };
    expect(read(nextTask({ materials: mats, wb: wbOf(p), lectures: [] }))).toEqual([{ materialId: 'book', pdfPages: range(111, 130) }]);
    // 고른 쪽을 다 끝내면 가공은 없다 (md 노트는 가공 zip에 안 들어간다)
    p = { ...p, readPages: { book: range(100, 130) } };
    expect(nextTask({ materials: mats, wb: wbOf(p), lectures: [] })?.kind).not.toBe('가공');
  });

  it('작은 파일 여러 개는 zip 하나에 (100쪽까지), 안 들어가는 파일은 쪼개지 않고 다음 zip', () => {
    const mats = [mat('o', '00_강의개요.pdf', 'slides', 7), mat('a', '01_linux.pdf', 'slides', 26), mat('b', '02_bash.pdf', 'slides', 62), mat('c', '03_git.pdf', 'slides', 24), mat('q', '퀴즈1.jpg', 'past-exam', 1)];
    const p = toAi(assignShorts(emptyProcessed(), mats), mats);
    expect(read(nextTask({ materials: mats, wb: wbOf(p), lectures: [] }))).toEqual([
      { materialId: 'o', pdfPages: range(1, 7) }, { materialId: 'a', pdfPages: range(1, 26) }, { materialId: 'b', pdfPages: range(1, 62) },
    ]);
    const p2 = { ...p, readPages: { o: range(1, 7), a: range(1, 26), b: range(1, 62) } };
    expect(read(nextTask({ materials: mats, wb: wbOf(p2), lectures: [] }))).toEqual([{ materialId: 'c', pdfPages: range(1, 24) }, { materialId: 'q' }]);
  });

  it('글자 0자 PDF(스캔 노트·교재)는 AI 가공 zip에 넣지 않는다 — 사이트가 글자 인식으로 읽는다', () => {
    const mats = [mat('n', '스캔노트.pdf', 'slides', 30), mat('b', '교재.pdf', 'textbook', 300)];
    const p = assignShorts(emptyProcessed(), mats);
    expect(nextTask({ materials: mats, wb: wbOf(p), lectures: [] })?.kind).not.toBe('가공');
    expect(readBatches(p, mats)).toBe(0);
  });

  it('조각 없는 큰 파일(100쪽 넘음)만 나눈다', () => {
    const mats = [mat('big', '스캔노트.pdf', 'slides', 250)];
    const p = toAi(assignShorts(emptyProcessed(), mats), mats);
    expect(read(nextTask({ materials: mats, wb: wbOf(p), lectures: [] }))).toEqual([{ materialId: 'big', pdfPages: range(1, 100) }]);
  });

  it('가공이 끝나면 개념 박스가 없는 장 모두 만들기 (수업에서 다루는지 따지지 않음)', () => {
    const mats = [mat('a', '01.pdf', 'slides', 3)];
    const p: Processed = { ...assignShorts(emptyProcessed(), mats), readPages: { a: [1, 2, 3] }, chapters: chapters('1장', '2장'), figures: [{ key: 'c1-01', chapter: '1장', material: '노트1', pdfPage: 2, caption: '그림' }], exercises: { '2장': '1. …' } };
    const t = nextTask({ materials: mats, wb: wbOf(p), lectures: [] });
    expect(t).toMatchObject({ kind: '만들기', ai: 'ChatGPT', chapters: ['1장', '2장'], lectures: [] });
    expect(t!.files).toEqual(['README.md', '작업.json', '지시서/개념.md', '지시서/설명.md', '지시서/문제.md', '1장/README.md', '1장/자료.md', '1장/그림목록.md', '2장/README.md', '2장/자료.md', '2장/기출.md']);
  });

  it('새 전사본만: 수업 블록 없이 그 수업이 다룬 장의 세 쌤 설명을 다시 만든다', () => {
    const mats = [mat('a', '01.pdf', 'slides', 3)];
    const p: Processed = { ...assignShorts(emptyProcessed(), mats), readPages: { a: [1, 2, 3] }, chapters: chapters('1장', '2장'), lecturesSeen: ['2026-10-30'] };
    const t = nextTask({ materials: mats, wb: { ...wbOf(p, { '1장': made, '2장': made }), learning: { includeLectures: true, feedback: '', pending: {} } }, lectures: ['2026-10-30', '2026-11-06'] });
    expect(t).toMatchObject({ kind: '만들기', chapters: ['1장', '2장'], lectures: ['2026-11-06'], parts: { '1장': ['설명'], '2장': ['설명'] } });
    expect(t!.files).toEqual(['README.md', '작업.json', '지시서/개념.md', '지시서/설명.md', '지시서/문제.md', '1장/README.md', '1장/자료.md', '2장/README.md', '2장/자료.md']);
    if (t?.kind !== '만들기') throw new Error('만들기여야 해요');
    const zip = buildMakeZip({ subject: '과목', run: 1, task: t, wb: wbOf(p, { '1장': made, '2장': made }), materials: mats, lectureTexts: { '2026-11-06': '교수님 말' } });
    expect(zip['1장/수업전사본_2026-11-06.txt']).toBe('교수님 말');
    expect(Object.keys(zip).some((f) => f.startsWith('수업/') || f === '지시서/수업.md')).toBe(false);
  });

  it('수업이 다룬 장이 정해져 있으면 그 장만 다시 만든다', () => {
    const mats = [mat('a', '01.pdf', 'slides', 3)];
    const cs = chapters('1장', '2장');
    const p: Processed = { ...assignShorts(emptyProcessed(), mats), readPages: { a: [1, 2, 3] }, chapters: { ...cs, '2장': { ...cs['2장']!, lectures: ['2026-10-30'] } } };
    const t = nextTask({ materials: mats, wb: wbOf(p, { '1장': made, '2장': made }), lectures: ['2026-11-06'] });
    expect(t).toMatchObject({ chapters: ['1장'], lectures: ['2026-11-06'] });
  });

  it('새 파일 + 새 전사본: 가공 먼저, 그다음 만들기 zip 하나에 새 장과 이미 만든 장의 설명', () => {
    const mats = [mat('a', '01.pdf', 'slides', 3), mat('b', '02.pdf', 'slides', 4)];
    let p: Processed = { ...toAi(assignShorts(emptyProcessed(), mats), mats), readPages: { a: [1, 2, 3] }, chapters: chapters('1장'), lecturesSeen: ['2026-10-30'] };
    const wb = (x: Processed) => ({ ...wbOf(x, { '1장': made }), learning: { includeLectures: true, feedback: '', pending: {} } });
    expect(nextTask({ materials: mats, wb: wb(p), lectures: ['2026-10-30', '2026-11-06'] })).toMatchObject({ kind: '가공', asks: [{ materialId: 'b', pdfPages: [1, 2, 3, 4] }] });
    p = { ...p, readPages: { a: [1, 2, 3], b: [1, 2, 3, 4] }, chapters: chapters('1장', '2장') };
    const t = nextTask({ materials: mats, wb: wb(p), lectures: ['2026-10-30', '2026-11-06'], makeAi: 'Gemini' });
    expect(t).toMatchObject({ kind: '만들기', ai: 'Gemini', chapters: ['1장', '2장'], lectures: ['2026-11-06'], parts: { '1장': ['설명'], '2장': ['개념', '설명', '문제'] } });
  });

  it('장이 아직 없으면 전사본은 기다린다, 다 됐으면 할 일 없음', () => {
    expect(nextTask({ materials: [], wb: wbOf(emptyProcessed()), lectures: ['2026-10-30'] })).toBeNull();
    const mats = [mat('a', '01.pdf', 'slides', 1)];
    const p: Processed = { ...assignShorts(emptyProcessed(), mats), readPages: { a: [1] }, chapters: chapters('1장'), lecturesSeen: ['2026-10-30'] };
    expect(nextTask({ materials: mats, wb: wbOf(p, { '1장': made }), lectures: ['2026-10-30'] })).toBeNull();
  });
});

describe('범위는 사이트가 정한다 (12-08 편집기 해체)', () => {
  const mats = [mat('a', '01.pdf', 'slides', 1)];
  const base = (): Processed => ({ ...assignShorts(emptyProcessed(), mats), readPages: { a: [1] }, chapters: chapters('1장', '2장', '3장', '4장', '5장'), lecturesSeen: [] });

  it('옛 편집기 값(장 1개 · 수업 끔)이 남아 있어도 새 장 모두 + 새 전사본을 함께', () => {
    const wb: Workbench = { ...wbOf(base(), { '1장': made }), learning: { chapters: ['2장'], includeLectures: false, feedback: '', pending: {} } };
    expect(nextTask({ materials: mats, wb, lectures: ['2026-10-30'] })).toMatchObject({ kind: '만들기', chapters: ['1장', '2장', '3장', '4장', '5장'], lectures: ['2026-10-30'] });
  });

  it('고른 장만(only): 그 장만 만들고 전사본은 다음 zip으로', () => {
    expect(nextTask({ materials: mats, wb: wbOf(base(), { '1장': made }), lectures: ['2026-10-30'], only: ['2장', '3장'] })).toMatchObject({ chapters: ['2장', '3장'], lectures: [] });
  });

  it('다시 만들기: 이미 만든 장도 대기(pending)에 둔 종류만', () => {
    const wb: Workbench = { ...wbOf(base(), { '1장': made }), learning: { includeLectures: false, feedback: '쉽게', pending: { '1장': ['문제'] } } };
    expect(nextTask({ materials: mats, wb, lectures: [], only: ['1장'] })).toMatchObject({ chapters: ['1장'], parts: { '1장': ['문제'] }, feedback: '쉽게' });
  });
});

describe('자료 지우기', () => {
  it('작업대에서 그 자료의 쪽 글 · 장 범위 · 안 올린 그림을 뺀다', () => {
    const mats = [mat('a', '01.pdf', 'slides', 2), mat('b', '교재.pdf', 'textbook', 9)];
    const p0 = assignShorts(emptyProcessed(), mats);
    const sa = p0.materials.a!.short;
    const sb = p0.materials.b!.short;
    const p: Processed = { ...p0, readPages: { a: [1, 2], b: [1] }, pageText: { a: { '1': 'x' } }, readIds: ['a'],
      chapters: { '1장': { ...ch('1장'), noteId: 'a', ranges: { [sa]: { from: 1, through: 2 }, [sb]: { from: 1, through: 9 } }, extraIds: ['a'] } },
      figures: [{ key: 'f1', chapter: '1장', material: sa, pdfPage: 1, caption: '' }, { key: 'f2', chapter: '1장', material: sa, pdfPage: 2, caption: '', assetId: 'x' }] };
    const out = dropMaterial(wbOf(p), 'a').processed;
    expect(out.materials.a).toBeUndefined();
    expect(out.readPages).toEqual({ b: [1] });
    expect(out.pageText.a).toBeUndefined();
    expect(out.readIds).toEqual([]);
    expect(out.chapters['1장']).toMatchObject({ ranges: { [sb]: { from: 1, through: 9 } }, extraIds: [] });
    expect(out.chapters['1장']!.noteId).toBeUndefined();
    expect(out.figures.map((f) => f.key)).toEqual(['f2']);
  });
});

describe('가공 zip 수 (화면의 1/2)', () => {
  it('오픈소스SW입문 1회차 모양: 7+26+62쪽 한 zip, git 24쪽 다음 zip → 2개, 하나 끝내면 1개', () => {
    const mats = [mat('o0', '00_강의개요.pdf', 'slides', 7), mat('o1', '01_linux.pdf', 'slides', 26), mat('o2', '02_bash.pdf', 'slides', 62), mat('o3', '03_git.pdf', 'slides', 24)];
    const p = toAi(assignShorts(emptyProcessed(), mats), mats);
    expect(readBatches(p, mats)).toBe(2);
    expect(readBatches({ ...p, readPages: { o0: range(1, 7), o1: range(1, 26), o2: range(1, 62) } }, mats)).toBe(1);
    expect(readBatches({ ...p, readPages: { o0: range(1, 7), o1: range(1, 26), o2: range(1, 62), o3: range(1, 24) } }, mats)).toBe(0);
  });
  it('저장 조각 세 개짜리 스캔 교재에서 조각 둘에 걸친 장 + md 노트 → 2개 (md는 사이트가 읽는다)', () => {
    const mats = [mat('b', '교재.pdf', 'textbook', 522, { fileParts: [{ from: 1, through: 110 }, { from: 111, through: 230 }, { from: 231, through: 522 }] }), mat('n', '7장.md', 'slides', 1, { pageChars: [500] })];
    const p = assignShorts(emptyProcessed(), mats);
    expect(readBatches(p, mats)).toBe(0);
    expect(readBatches({ ...p, wantPages: { b: [{ from: 100, through: 130 }] } }, mats)).toBe(2);
  });
});
