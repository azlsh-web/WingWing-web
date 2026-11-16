import { describe, expect, it } from 'vitest';
import type { Material } from '../../../types/schema';
import { assignShorts } from './process';
import { checkRead, mergeRead, pageOffset } from './readresult';
import { emptyProcessed } from './workbench';

let order = 0;
const mat = (id: string, name: string, kind: Material['kind'], pageCount: number): Material => ({
  id, subjectId: 's', name, kind, pageCount, pageChars: [], createdAt: `2026-11-15T00:00:${String(order++).padStart(2, '0')}Z`,
});
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const job = (n: number) => JSON.stringify({ 작업: '가공', 과목: '생명과학', 번호: n });

describe('가공 결과 받기', () => {
  it('생명과학 스캔 교재: 찍힌 쪽 "X"·빈칸이 섞여도 7장 138–155, 8장 156–175, 차이 8', () => {
    const book = mat('book', '생명과학.pdf', 'textbook', 522);
    const p = assignShorts(emptyProcessed(), [book]);
    const pages = range(140, 183);
    const texts: Record<string, string> = { '작업.json': job(3) };
    const rows = pages.map((pg) => ({
      파일: '교재/교재', 쪽: pg,
      // 지난 회차처럼: 앞쪽은 로마 숫자 "X", 장 첫 쪽은 쪽 번호가 안 보임, 몇 쪽은 빈칸
      찍힌쪽: pg < 146 ? 'X' : pg === 146 || pg === 164 || pg === 170 ? '' : String(pg - 8),
      장: pg === 146 ? '7' : pg === 164 ? '8' : pg === 150 ? '7' : '',
      장제목: pg === 146 ? '진화 사상과 소진화' : pg === 164 ? '종분화' : '',
    }));
    for (const pg of pages) texts[`쪽/교재/교재/p${String(pg).padStart(4, '0')}.md`] = `쪽 ${pg}`;
    texts['쪽.json'] = JSON.stringify(rows);
    const got = checkRead({ run: 3, asks: [{ materialId: 'book', pdfPages: pages }], materials: [book], processed: p, texts, images: [] });
    expect(got.problems).toEqual([]);
    const { processed } = mergeRead(p, got, [book]);
    expect(processed.materials.book!.pageOffset).toBe(8);
    expect(processed.chapters['7장']).toMatchObject({ title: '진화 사상과 소진화', ranges: { 교재: { from: 138, through: 155 } } });
    expect(processed.chapters['8장']).toMatchObject({ title: '종분화', ranges: { 교재: { from: 156, through: 175 } } });
    expect(Object.keys(processed.chapters)).toEqual(['7장', '8장']); // 140~145(장 표시 전)는 어느 장도 아님
    expect(processed.readPages!.book).toEqual(pages);
  });

  it('슬라이드(장 번호 없음): 파일 하나 = 장 하나, 개요는 장이 아님, 번호 없는 그림은 c<장>-p<쪽>', () => {
    const mats = [mat('o', '00_강의개요.pdf', 'slides', 2), mat('a', '01_linux.pdf', 'slides', 2), mat('b', '02_bash.pdf', 'slides', 2)];
    const p = assignShorts(emptyProcessed(), mats);
    const texts: Record<string, string> = { '결과/작업.json': job(1) };
    const rows: object[] = [];
    for (const m of mats) for (const pg of [1, 2]) {
      const dir = `노트/${p.materials[m.id]!.short}`;
      // 실제 결과처럼 슬라이드 안 절 번호("1. Bash 개요")를 장으로 적어도 파일 하나 = 장 하나
      rows.push({ 파일: dir, 쪽: pg, 찍힌쪽: String(pg), 장: String(pg), 장제목: '절' });
      texts[`결과/쪽/${dir}/p000${pg}.md`] = pg === 1 ? `# ${m.name.slice(3, -4)} 시작` : '터미널 화면\n\n![터미널](fig:p0002a)';
    }
    texts['결과/쪽.json'] = JSON.stringify(rows);
    texts['결과/그림.json'] = JSON.stringify([{ 이름: 'p0002a', 파일: '노트/노트2', 쪽: 2, 자리: [10, 10, 900, 900], 내용: 'ls 결과' }]);
    const got = checkRead({ run: 1, asks: mats.map((m) => ({ materialId: m.id, pdfPages: [1, 2] })), materials: mats, processed: p, texts, images: ['결과/그림/p0002a.png'] });
    expect(got.problems).toEqual([]);
    const { processed } = mergeRead(p, got, mats);
    expect(Object.keys(processed.chapters)).toEqual(['1장', '2장']);
    expect(processed.chapters['1장']).toMatchObject({ title: 'linux 시작', noteId: 'a', ranges: { [p.materials.a!.short]: { from: 1, through: 2 } } });
    expect(processed.notChapters).toEqual(['o']);
    // 세 파일이 모두 p0002a라는 같은 이름을 썼다 → 장·쪽 이름으로 겹치지 않게, 쪽 글 안 표시도 바뀜
    expect(processed.figures.map((f) => f.key).sort()).toEqual(['c0-p02a', 'c1-p02a', 'c2-p02a']);
    expect(processed.pageText.b!['2']).toContain('](fig:c2-p02a)');
    expect(processed.figures.find((f) => f.key === 'c1-p02a')).toMatchObject({ content: 'ls 결과', caption: '터미널', box: [10, 10, 900, 900] });
  });

  it('틀린 쪽만 빼고 받는다 (그림 짝이 안 맞음, 글이 안 옴) → 그 쪽은 다음 가공에 다시', () => {
    const a = mat('a', '01.pdf', 'slides', 3);
    const p = assignShorts(emptyProcessed(), [a]);
    const dir = `노트/${p.materials.a!.short}`;
    const texts = {
      '작업.json': job(2),
      '쪽.json': JSON.stringify([1, 2, 3].map((pg) => ({ 파일: dir, 쪽: pg, 찍힌쪽: '', 장: '' }))),
      '그림.json': JSON.stringify([{ 이름: 'c1-01', 자리: [0, 0, 500, 1200] }]),
      [`쪽/${dir}/p0001.md`]: '글',
      [`쪽/${dir}/p0002.md`]: '![그림 1.1](fig:c1-01)',
    };
    const got = checkRead({ run: 2, asks: [{ materialId: 'a', pdfPages: [1, 2, 3] }], materials: [a], processed: p, texts, images: ['그림/c1-01.png'] });
    expect(got.pages.map((x) => x.pdfPage)).toEqual([1]);
    expect(got.problems).toEqual(['01.pdf 2쪽: 그림 c1-01의 자리가 0~1000 [왼, 위, 오른, 아래]가 아니에요', '01.pdf 3쪽: 글이 안 왔어요']);
    expect(mergeRead(p, got, [a]).processed.readPages!.a).toEqual([1]);
  });

  it('다른 일의 결과면 통째로 받지 않는다', () => {
    const a = mat('a', '01.pdf', 'slides', 1);
    const p = assignShorts(emptyProcessed(), [a]);
    expect(checkRead({ run: 2, asks: [], materials: [a], processed: p, texts: { '작업.json': job(1) }, images: [] }).rejected).toMatch(/다른 일/);
    expect(checkRead({ run: 2, asks: [], materials: [a], processed: p, texts: {}, images: [] }).rejected).toMatch(/작업.json이 없어요/);
  });

  it('쪽 차이는 둘 이상 맞아야 정한다', () => {
    expect(pageOffset({ '10': { printed: '2', ch: '', title: '' } })).toBeUndefined();
    expect(pageOffset({ '10': { printed: '2', ch: '', title: '' }, '11': { printed: '3', ch: '', title: '' }, '12': { printed: '99', ch: '', title: '' } })).toBe(8);
  });
});
