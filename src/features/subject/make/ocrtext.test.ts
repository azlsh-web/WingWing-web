import { describe, expect, it } from 'vitest';
import { applyFixes, findGutter, pageFixes, pageFromOcr, parseFixId, stripPage, type OcrLine, type OcrWord } from './ocrtext';

/** 낱말 상자 줄 만들기: [글, 왼쪽 x, 확신] — 글자 폭 20px, 줄 높이 30px */
const line = (y: number, words: [string, number, number?][], text?: string): OcrLine => {
  const ws: OcrWord[] = words.map(([t, x, c = 95]) => ({ t, b: [x, y, x + t.length * 20, y + 30], c }));
  return { text: text ?? ws.map((w) => w.t).join(' '), words: ws };
};

describe('글자 인식 쪽 글 (ocrtext)', () => {
  it('두 단이 한 줄로 붙은 것을 왼쪽 단 → 오른쪽 단 순서로, 쪽 머리는 한 줄로', () => {
    const lines = [
      line(10, [['12장', 1200], ['신경계', 1300], ['263', 1800]]),
      line(200, [['왼1', 100], ['오1', 1100]]),
      line(240, [['왼2', 100], ['오2', 1100]]),
      line(280, [['왼3', 100], ['오3', 1100]]),
      line(900, [['그림', 700], ['가로지르는', 760], ['줄', 880]]),
      line(1000, [['왼4', 100], ['오4', 1100]]),
    ];
    expect(findGutter(lines.slice(1).map((l) => l.words.map((w) => ({ t: w.t, low: false, b: w.b }))), 2000)).toBeGreaterThan(160);
    const pg = pageFromOcr(5, lines, 2000, 2400);
    expect(pg.text.split('\n')).toEqual(['12장 신경계 263', '왼1', '왼2', '왼3', '오1', '오2', '오3', '그림 가로지르는 줄', '왼4', '오4']);
    expect(pg.ocr).toBe('full');
  });

  it('한 단 쪽은 줄 순서 그대로, 줄 글의 띄어쓰기를 따른다 (한글은 글자마다 상자)', () => {
    const l = line(100, [['신', 100], ['경', 120], ['계는', 140], ['뉴런', 200]], '신경계는 뉴런');
    const pg = pageFromOcr(1, [l, line(140, [['둘째', 100], ['줄', 200]])], 2000, 2400);
    expect(pg.text).toBe('신경계는 뉴런\n둘째 줄');
  });

  it('확신 50 미만 낱말과 이상한 모양(Na\' · 한글영어 섞임 · 괄호 숫자)을 교정 목록에, 절반 넘게 의심인 줄은 잡음 줄로', () => {
    const lines = [
      line(100, [['막전위는', 100], ['Na\'', 300], ['이온과', 400], ['시냄스', 600, 21]]),
      line(140, [['니코틴(0100806)도', 100], ['아세틸콜린', 500], ['Hefol=Be', 700], ['먹거나', 900], ['같은', 1100]]),
      line(180, [['Ee', 100, 10], ['i', 200, 5], ['iid', 300, 30]]),
    ];
    const pg = pageFromOcr(7, lines, 2000, 2400);
    expect(pg.low).toEqual([[0, 5, "Na'"], [0, 13, '시냄스'], [1, 0, '니코틴(0100806)도'], [1, 20, 'Hefol=Be']]);
    expect(pg.noise).toEqual([2]);
    // 줄 0·1은 의심 낱말이 둘씩, 줄 2는 잡음 → 붙어 있는 세 줄이 한 칸
    expect(pageFixes('교재', 'm', pg)).toMatchObject([{ id: '교재-7-1', kind: 'line', text: "막전위는 Na' 이온과 시냄스\n니코틴(0100806)도 아세틸콜린 Hefol=Be 먹거나 같은\nEe i iid" }]);
  });

  /** 교정 칸 묶기를 보는 쪽: 낱말 하나 줄 · 보통 줄 · 의심 둘 줄 + 잡음 줄 · 보통 줄 · 기호만 의심인 줄 */
  const page7 = () => ({
    page: 7, ocr: 'full' as const,
    text: "가 시냄스 나\n평범한 줄\nNa' 와 Cl'\nEe i iid\n보통 줄\n| 기호",
    low: [[0, 2, '시냄스'], [2, 0, "Na'"], [2, 7, "Cl'"], [5, 0, '|']] as [number, number, string][],
    noise: [3],
  });

  it('교정 칸: 낱말 하나 줄은 낱말 칸, 의심 둘 이상 줄·잡음 줄은 붙은 것끼리 줄 칸, 기호만 있는 낱말은 묻지 않는다', () => {
    const items = pageFixes('교재', 'm', page7());
    expect(items.map((x) => [x.id, x.kind, x.text])).toEqual([['교재-7-1', 'word', '시냄스'], ['교재-7-2', 'line', "Na' 와 Cl'\nEe i iid"]]);
    expect(items[0]).toMatchObject({ before: '가 ', after: ' 나' });
  });

  it('받은 교정을 넣는다: 낱말은 그 자리만, 줄 칸은 고친 줄로 바꾸고 남은 칸의 줄 번호를 맞춘다', () => {
    const { page, applied } = applyFixes('교재', page7(), { '교재-7-1': '시냅스', '교재-7-2': 'Na⁺ 와 Cl⁻', '교재-9-1': '엉뚱한 쪽' });
    expect(applied).toBe(2);
    expect(page.text).toBe('가 시냅스 나\n평범한 줄\nNa⁺ 와 Cl⁻\n보통 줄\n| 기호');
    expect(page.low).toEqual([[4, 0, '|']]);
    expect(page.noise).toBeUndefined();
    expect(pageFixes('교재', 'm', page)).toEqual([]);
  });

  it('줄 칸을 빈 값으로 받으면 그 줄들을 지우고, 안 고친 칸은 다음 목록에 남는다', () => {
    const { page, applied } = applyFixes('교재', page7(), { '교재-7-2': '' });
    expect(applied).toBe(1);
    expect(page.text).toBe('가 시냄스 나\n평범한 줄\n보통 줄\n| 기호');
    expect(page.low).toEqual([[0, 2, '시냄스'], [3, 0, '|']]);
    expect(pageFixes('교재', 'm', page).map((x) => [x.id, x.text])).toEqual([['교재-7-1', '시냄스']]);
  });

  it('쪽 글이 그새 바뀌어 자리가 안 맞는 칸은 고치지 않는다', () => {
    const pg = { page: 3, text: '바뀐 글', ocr: 'full' as const, low: [[0, 0, '시냄스']] as [number, number, string][] };
    const { page, applied } = applyFixes('교재', pg, { '교재-3-1': '시냅스' });
    expect(applied).toBe(0);
    expect(page.text).toBe('바뀐 글');
  });

  it('쪽 띠: 머리 줄 다음 꼬리 줄 · 번호 읽기', () => {
    expect(stripPage(4, '12장 신경계, 감각계, 근육계  263\n', '\n')).toEqual({ page: 4, text: '12장 신경계, 감각계, 근육계 263', ocr: 'strip' });
    expect(parseFixId('노트-1-268-3')).toEqual({ short: '노트-1', pdfPage: 268 });
    expect(parseFixId('엉뚱')).toBeNull();
  });
});
