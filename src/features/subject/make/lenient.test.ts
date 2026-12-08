import { describe, expect, it } from 'vitest';
import type { Material } from '../../../types/schema';
import { fillSources, tidyBox, tidyFixJson, tidyJson, tidyResult } from './lenient';
import { readFigureJson, readFixJson } from './makeresult';
import { SCAN_MAX_PAGES, toPdfRange, type PdfPageRef } from './todo';

const JOB = '{"과목":"생명과학","번호":3,"작업":"만들기"}';

describe('너그러운 수신 — 흔한 형식 실수를 고쳐 받는다', () => {
  it('만들기: 감싼 폴더 · 작업.json 빠짐 · ch12 · 옛 파일 이름 · CRLF · 맥 쓰레기 파일', () => {
    const texts = {
      '결과/ch12/뼈대.md': '# 12장\r\n### 뉴런 {교재 279, 281}\r\n',
      '결과/ch12/펫쌤_딱쌤.md': '딱',
      '결과/ch12/다정쌤.md': '다정',
      '결과/ch12/설명-야야쌤.txt': '야야',
      '결과/ch12/문제.markdown': '문제',
      '__MACOSX/결과/._뼈대.md': '',
    };
    const r = tidyResult(texts, {}, { kind: '만들기', job: JOB, chapters: ['12장'] });
    expect(Object.keys(r.texts).sort()).toEqual(['12장/개념.md', '12장/문제.md', '12장/설명_다정쌤.md', '12장/설명_딱쌤.md', '12장/설명_야야쌤.md', '작업.json'].sort());
    expect(r.texts['작업.json']).toBe(JOB);
    expect(r.texts['12장/개념.md']).toBe('# 12장\n### 뉴런 {교재 279, 교재 281}\n');
    expect(r.fixes).toEqual(expect.arrayContaining(['줄바꿈(CRLF)', '작업.json이 빠져 맡긴 것으로 채움', '장 폴더 이름 ch12 → 12장', '출처 쪽 앞에 자료 이름']));
  });

  it('고칠 것이 없으면 그대로, fixes 없음', () => {
    const texts = { '작업.json': JOB, '12장/개념.md': '# 12장\n- 뉴런 {교재 279}\n' };
    const r = tidyResult(texts, {}, { kind: '만들기', job: JOB, chapters: ['12장'] });
    expect(r.texts).toEqual(texts);
    expect(r.fixes).toEqual([]);
  });

  it('가공: p146.md → p0146.md, 그림은 그림/ 아래로', () => {
    const r = tidyResult({ '작업.json': '{}', '쪽/교재/p146.md': '글' }, { 'p0146a.png': 1 }, { kind: '가공', job: '{}' });
    expect(Object.keys(r.texts)).toContain('쪽/교재/p0146.md');
    expect(Object.keys(r.images)).toEqual(['그림/p0146a.png']);
  });

  it('출처 쪽 앞 자료 이름 채우기', () => {
    expect(fillSources('교재 279, 281-283')).toBe('교재 279, 교재 281-283');
    expect(fillSources('교재 279, 노트2 3')).toBe('교재 279, 노트2 3');
  });

  it('JSON: ``` 감싸기 · 끝 쉼표 · 영어 키 · 자리 글·비율 · 키 대문자', () => {
    const r = tidyJson('```json\n[{"name":"C12-03.PNG","page":2,"bbox":"0.1, 0.2, 0.9, 0.8","content":"뉴런"},]\n```');
    expect(JSON.parse(r.text)).toEqual([{ 이름: 'c12-03', 쪽: 2, 자리: [100, 200, 900, 800], 내용: '뉴런' }]);
    expect(r.fixes.length).toBeGreaterThanOrEqual(4);
    expect(tidyBox({ left: 1, top: 2, right: 3, bottom: 4 })).toEqual([1, 2, 3, 4]);
    expect(tidyBox('a,b')).toBeNull();
  });

  it('BOM 붙은 글: JSON은 읽히고 md는 BOM을 뗀다', () => {
    expect(JSON.parse(tidyJson('\uFEFF{"name":"c1-01"}').text)).toEqual([{ 이름: 'c1-01' }]);
    const r = tidyResult({ '작업.json': JOB, '12장/개념.md': '\uFEFF# 12장' }, {}, { kind: '만들기', job: JOB, chapters: ['12장'] });
    expect(r.texts['12장/개념.md']).toBe('# 12장');
  });
});

describe('그림.json — 쪽 PDF의 쪽·자리', () => {
  const pdf: PdfPageRef[] = [
    { chapter: '1장', materialId: 'm', short: '노트2', pdfPage: 1 },
    { chapter: '1장', materialId: 'm', short: '노트2', pdfPage: 5 },
    { chapter: '2장', materialId: 'n', short: '노트3', pdfPage: 1 },
  ];
  it('쪽 PDF 쪽 → 자료 PDF 쪽, 자리 없으면 쪽 전체', () => {
    const r = readFigureJson('1장', JSON.stringify([{ 이름: 'c1-p5a', 쪽: 2, 자리: [10, 20, 900, 800], 내용: '커널 구조' }, { 이름: 'c1-01', 쪽: 1 }]), pdf, new Set());
    expect(r.errors).toEqual([]);
    expect(r.figures).toEqual([
      expect.objectContaining({ key: 'c1-p5a', chapter: '1장', material: '노트2', pdfPage: 5, box: [10, 20, 900, 800], content: '커널 구조' }),
      expect.objectContaining({ key: 'c1-01', pdfPage: 1 }),
    ]);
    expect(r.figures[1]).not.toHaveProperty('box');
  });
  it('다른 장 쪽 · 겹친 이름 · 틀린 자리는 오류', () => {
    const r = readFigureJson('1장', JSON.stringify([{ 이름: 'c1-01', 쪽: 3 }, { 이름: 'c1-02', 쪽: 1, 자리: [900, 0, 100, 10] }, { 이름: 'c2-01', 쪽: 1 }]), pdf, new Set(['c2-01']));
    expect(r.errors.map((e) => e.line)).toEqual([1, 2, 3]);
    expect(readFigureJson('1장', '{', pdf, new Set()).errors[0]!.message).toContain('JSON');
    expect(readFigureJson('1장', undefined, pdf, new Set())).toEqual({ figures: [], errors: [] });
  });
});

describe('스캔 교재 장 쪽 넣기', () => {
  const m = { id: 'b', subjectId: 's', name: '교재.pdf', kind: 'textbook', pageCount: 522, createdAt: '' } as Material;
  it('찍힌 쪽 차이를 모르면 PDF 쪽, 알면 교재 쪽을 PDF 쪽으로', () => {
    expect(toPdfRange({ m, chosen: [] }, 268, 295)).toEqual({ from: 268, through: 295 });
    expect(toPdfRange({ m, chosen: [], offset: 8 }, 260, 287)).toEqual({ from: 268, through: 295 });
  });
  it('뒤집힌 쪽 · 범위 밖 · 너무 많은 쪽은 이유', () => {
    expect(typeof toPdfRange({ m, chosen: [] }, 30, 20)).toBe('string');
    expect(typeof toPdfRange({ m, chosen: [] }, 500, 530)).toBe('string');
    expect(typeof toPdfRange({ m, chosen: [] }, 1, SCAN_MAX_PAGES + 1)).toBe('string');
  });
});

describe('교정.json (글자 0자 PDF) — 받기·검사', () => {
  it('``` 감싸기 · 끝 쉼표 · 목록 모양 · 한 겹 감싼 것을 {번호: 고친 글}로', () => {
    expect(JSON.parse(tidyFixJson('```json\n{"교재-268-1": "Na⁺",}\n```').text)).toEqual({ '교재-268-1': 'Na⁺' });
    expect(JSON.parse(tidyFixJson('[{"번호": "교재-268-1", "고친 글": "시냅스"}, {"id": "교재-268-2", "value": ""}]').text)).toEqual({ '교재-268-1': '시냅스', '교재-268-2': '' });
    expect(JSON.parse(tidyFixJson('{"교정": {"교재-268-1": "Ca²⁺"}}').text)).toEqual({ '교재-268-1': 'Ca²⁺' });
    expect(tidyFixJson('{"교재-268-1": "x"}').fixes).toEqual([]);
  });

  it('번호 모양이 아니거나 글이 아닌 칸만 빼고 나머지는 받는다', () => {
    const r = readFixJson('12장', '{"교재-268-1": "Na⁺", "엉뚱": "x", "교재-268-2": 3, "노트-1-270-4": ""}');
    expect(r.fixes).toEqual({ '교재-268-1': 'Na⁺', '노트-1-270-4': '' });
    expect(r.errors).toHaveLength(2);
    expect(readFixJson('12장', undefined)).toEqual({ fixes: {}, errors: [] });
    expect(readFixJson('12장', '[1]').errors).toHaveLength(1);
  });
});
