import { describe, expect, it } from 'vitest';
import type { Material } from '../../../types/schema';
import { needsAi, siteRead, sitePending, textbookInfo } from './siteread';
import { emptyProcessed } from './workbench';
import { assignShorts } from './process';
import { nextTask, scanBooksWaiting } from './todo';

const mat = (id: string, name: string, kind: Material['kind'], pages: string[], at = '2026-12-08T00:00:00Z'): Material =>
  ({ id, subjectId: 's', name, kind, pageCount: pages.length, pageChars: pages.map((t) => t.length), createdAt: at });
const pagesOf = (texts: string[]) => texts.map((text, i) => ({ page: i + 1, text }));

// 오픈소스 슬라이드처럼 쪽마다 같은 머리말이 붙은 글자 PDF
const HEAD = '(CC-BY-NC) Hwanyong Lee and Ajou University';
const slides = [`${HEAD} \nLecture : Linux 명령어 초급 \n• 강사`, `${HEAD} \nLinux Kernel`, `${HEAD} \nGeneral File command \n• touch`, `${HEAD} \nFile text editor`];

describe('사이트 가공 (글자 자료는 AI 가공 없이)', () => {
  it('슬라이드 PDF는 파일 하나 = 장 하나, 제목은 되풀이 머리말이 아닌 첫 줄', () => {
    const introText = ['강의 개요 소개입니다 여러 줄 — 이 과목에서 배우는 것과 진행 방식', '평가 방법은 중간 30 기말 40 과제 30으로 나눈다'].map((t) => `${t}\n${'설명 '.repeat(20)}`);
    const intro = mat('m0', '00_강의개요.pdf', 'slides', introText);
    const m = mat('m1', '01_linux_beginner.pdf', 'slides', slides, '2026-12-08T00:00:01Z');
    const p0 = assignShorts(emptyProcessed(), [intro, m]);
    expect(sitePending(p0, [intro, m]).map((x) => x.id)).toEqual(['m0', 'm1']);
    const { processed, toAi } = siteRead(p0, [intro, m], { m0: pagesOf(introText), m1: pagesOf(slides) });
    expect(toAi).toEqual([]);
    expect(processed.chapters['1장']).toMatchObject({ title: 'Lecture : Linux 명령어 초급', ranges: { 노트2: { from: 1, through: 4 } } });
    expect(processed.notChapters).toEqual(['m0']);
    expect(sitePending(processed, [intro, m])).toEqual([]);
    // 가공 zip 없이 바로 만들기, 쪽 PDF에 그 장 4쪽
    const t = nextTask({ materials: [intro, m], wb: { processed, results: {}, runs: [], applied: {} }, lectures: [] });
    expect(t).toMatchObject({ kind: '만들기', ai: 'ChatGPT', chapters: ['1장'] });
    expect(t?.kind === '만들기' && t.pagePdf?.map((x) => x.pdfPage)).toEqual([1, 2, 3, 4]);
  });

  it('md 노트도 사이트가 읽는다', () => {
    const m = mat('n', '7장.md', 'slides', ['# 진화 사상\n## 7.1']);
    const { processed } = siteRead(assignShorts(emptyProcessed(), [m]), [m], { n: pagesOf(['# 진화 사상\n## 7.1']) });
    expect(processed.readIds).toContain('n');
    expect(processed.chapters['7장']?.title).toBe('진화 사상');
  });

  it('글자 교재: 머리·꼬리의 찍힌 쪽과 "N장"으로 장을 나눈다 (본문 속 앞 장 언급은 무시)', () => {
    const texts = ['머리말', '차례', '7장 진화 사상과 소진화\n본문', '본문 계속\n138', '139\n7장 진화 사상과 소진화\n3장에서 본 것처럼', '140\n본문', 'Chapter 8 대진화\n본문\n141', '142\n8장 대진화'];
    const info = textbookInfo(pagesOf(texts))!;
    expect(info['4']).toMatchObject({ printed: '138' });
    expect(info['3']).toMatchObject({ ch: '7', title: '진화 사상과 소진화' });
    expect(info['5']!.ch).toBe('7');
    expect(info['7']).toMatchObject({ ch: '8', printed: '141' });
    const m = mat('b', '교재.pdf', 'textbook', texts);
    const { processed } = siteRead(assignShorts(emptyProcessed(), [m]), [m], { b: pagesOf(texts) });
    expect(processed.materials.b?.pageOffset).toBe(-134);
    expect(Object.keys(processed.chapters)).toEqual(['7장', '8장']);
  });

  it('장 번호를 못 찾은 글자 교재는 AI 가공으로', () => {
    const texts = ['그냥 글 1', '그냥 글 2', '그냥 글 3'];
    const m = mat('b', '교재.pdf', 'textbook', texts.map((t) => t.repeat(20)));
    const { processed, toAi } = siteRead(assignShorts(emptyProcessed(), [m]), [m], { b: pagesOf(texts) });
    expect(toAi).toEqual(['b']);
    expect(needsAi(processed, m)).toBe(true);
    expect(nextTask({ materials: [m], wb: { processed, results: {}, runs: [], applied: {} }, lectures: [] })?.kind).toBe('가공');
  });

  it('스캔 교재는 교재 전체를 가공하지 않고 고른 장 쪽만', () => {
    const m: Material = { id: 'scan', subjectId: 's', name: '교재.pdf', kind: 'textbook', pageCount: 522, pageChars: Array(522).fill(0), createdAt: '2026-12-08T00:00:00Z' };
    const p = assignShorts(emptyProcessed(), [m]);
    expect(needsAi(p, m)).toBe(true);
    expect(scanBooksWaiting(p, [m])).toHaveLength(1);
    expect(nextTask({ materials: [m], wb: { processed: p, results: {}, runs: [], applied: {} }, lectures: [] })).toBeNull();
    const want = { ...p, wantPages: { scan: [{ from: 268, through: 295 }] } };
    const t = nextTask({ materials: [m], wb: { processed: want, results: {}, runs: [], applied: {} }, lectures: [] });
    expect(t?.kind === '가공' && t.asks[0]!.pdfPages).toEqual(Array.from({ length: 28 }, (_, i) => 268 + i));
    expect(scanBooksWaiting(want, [m])).toHaveLength(0);
  });
});
