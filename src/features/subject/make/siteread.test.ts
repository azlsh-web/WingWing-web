import { describe, expect, it } from 'vitest';
import type { Material, MaterialPage } from '../../../types/schema';
import { isOcr, needsAi, ocrMode, refineOcr, siteRead, sitePending, textbookInfo } from './siteread';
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

  it('글자 0자 교재: 쪽 띠로 장·쪽을 정하고, 장을 못 찾으면 AI가 고른 장 쪽만 가공', () => {
    const m: Material = { id: 'scan', subjectId: 's', name: '교재.pdf', kind: 'textbook', pageCount: 522, pageChars: Array(522).fill(0), createdAt: '2026-12-08T00:00:00Z' };
    const p = assignShorts(emptyProcessed(), [m]);
    // 처음엔 사이트가 글자 인식으로 읽는다
    expect(needsAi(p, m)).toBe(false);
    expect(isOcr(p, m)).toBe(true);
    expect(ocrMode(m)).toBe('strip');
    expect(sitePending(p, [m]).map((x) => x.id)).toEqual(['scan']);
    // 띠에서 장 번호를 못 찾으면 AI 가공 — 교재 전체가 아니라 고른 장 쪽만
    const blank = Array.from({ length: 522 }, (_, i) => ({ page: i + 1, text: '', ocr: 'strip' as const }));
    const { processed } = siteRead(p, [m], { scan: blank });
    expect(needsAi(processed, m)).toBe(true);
    expect(scanBooksWaiting(processed, [m])).toHaveLength(1);
    expect(nextTask({ materials: [m], wb: { processed, results: {}, runs: [], applied: {} }, lectures: [] })).toBeNull();
    const want = { ...processed, wantPages: { scan: [{ from: 268, through: 295 }] } };
    const t = nextTask({ materials: [m], wb: { processed: want, results: {}, runs: [], applied: {} }, lectures: [] });
    expect(t?.kind === '가공' && t.asks[0]!.pdfPages).toEqual(Array.from({ length: 28 }, (_, i) => 268 + i));
    expect(scanBooksWaiting(want, [m])).toHaveLength(0);
  });

  it('예전에 AI로 가공하던 스캔 교재는 하던 대로 AI', () => {
    const m: Material = { id: 'scan', subjectId: 's', name: '교재.pdf', kind: 'textbook', pageCount: 30, pageChars: Array(30).fill(0), createdAt: '2026-12-08T00:00:00Z' };
    const p = { ...assignShorts(emptyProcessed(), [m]), readPages: { scan: [1, 2, 3] } };
    expect(needsAi(p, m)).toBe(true);
    expect(isOcr(p, m)).toBe(false);
  });

  it('글자 인식 교재: 띠(머리 "12장 … 263" · 꼬리 쪽 번호)로 장을 찾고, 장 첫 쪽은 전체를 읽어 본문 절 번호로 붙인다', () => {
    // 생명과학 12장 첫 쪽들(측정 28쪽): 표지 쪽은 머리가 없고 꼬리에 쪽 번호만, 오른쪽 쪽 머리에 "12장 …"
    const strips = [
      '11장 생식 257', '258 단원 5', '11장 생식 259', '260', '', '262 단원 5 동물의 구조와 기능', '12장 신경계, 감각계, 근육계 263', '264 단원 5 동물의 구조와 기능', '12장 신경계, 감각계, 근육계 265',
    ].map((text, i) => ({ page: i + 1, text, ocr: 'strip' as const }));
    const m: Material = { id: 'bio', subjectId: 's', name: '교재.pdf', kind: 'textbook', pageCount: 9, pageChars: Array(9).fill(0), createdAt: '2026-12-08T00:00:00Z' };
    const p0 = assignShorts(emptyProcessed(), [m]);
    const { processed } = siteRead(p0, [m], { bio: strips });
    expect(processed.materials.bio?.pageOffset).toBe(-256);
    expect(processed.chapters['12장']).toMatchObject({ title: '신경계, 감각계, 근육계', ranges: { 교재: { from: 263, through: 265 } } });
    expect(processed.chapters['11장']!.ranges['교재']).toEqual({ from: 257, through: 262 });
    // 만들 장 앞 3쪽을 전체로 읽으면: 표지(학습 개요의 12.1 …)부터 12장
    const full: MaterialPage[] = [...strips];
    full[3] = { page: 4, text: 'CHAP TT ER\n12.1 징보의 흐름과 뉴런\n12.1.2 뉴런에 의한 신호 전도\n12.2.2 중추신경계와 기능\n260', ocr: 'full' };
    full[4] = { page: 5, text: '왜 중요한가\n곤충을 잡아먹고 사는 박쥐가', ocr: 'full' };
    full[5] = { page: 6, text: '262 단원 5 동물의 구조와 기능\n[12.1] 정보의 흐름과 뉴런\n그림 12.2 뉴런의 구조', ocr: 'full' };
    const r = refineOcr(processed, [m], m, full);
    expect(r.chapters['12장']!.ranges['교재']).toEqual({ from: 260, through: 265 });
    expect(r.chapters['11장']!.ranges['교재']).toEqual({ from: 257, through: 259 });
  });
});
