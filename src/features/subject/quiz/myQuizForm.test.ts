import { describe, expect, it } from 'vitest';
import { handFieldNames, itemLabel, missingHandFields } from './myQuizForm';

describe('묻는 항목 이름', () => {
  it('맨 앞 목록 표시(- · ▸)와 굵게 · 형광 표시를 떼고 = 는 남긴다', () => {
    expect(itemLabel('- **리눅스** = ==커널==\n- **오픈소스**: 소스 공개')).toBe('리눅스 = 커널');
    expect(itemLabel('▸ **Apache 2.0**: 퍼미시브 + 특허 사용 허락을 명시')).toBe('Apache 2.0: 퍼미시브 + 특허 사용 허락을 명시');
  });

  it('첫 줄만 쓰고 다음 항목을 붙이지 않는다', () => {
    expect(itemLabel('- `pwd` 현재 위치 출력\n- `ls -l` 자세히')).toBe('pwd 현재 위치 출력');
  });

  it('그림만 있는 줄 · 표 구분 줄은 건너뛰고 표는 칸을 · 로 잇는다', () => {
    expect(itemLabel('![그림](a.png)\n\n| 경로 | 뜻 |\n|---|---|\n| `/` | 루트 |')).toBe('경로 · 뜻');
    expect(itemLabel('|---|---|\n| `/` | 루트 |')).toBe('/ · 루트');
  });

  it('길면 줄임표', () => {
    const label = itemLabel(`- ${'가'.repeat(60)}`);
    expect(label).toHaveLength(40);
    expect(label.endsWith('…')).toBe(true);
  });
});

describe('직접 쓰기 빈 칸', () => {
  const choices = [{ text: '가', explanation: '맞아요' }, { text: '', explanation: '' }, { text: '다', explanation: '' }];

  it('비어 있는 칸을 화면 순서대로 알려 준다', () => {
    const missing = missingHandFields({ item: 'b1', question: ' ', choices, ox: false });
    expect(missing).toEqual(['question', 'c1', 'x1', 'x2']);
    expect(handFieldNames(missing)).toBe('지문 · 2번 선지 · 2번 해설 · 3번 해설');
  });

  it('OX는 선지 글을 묻지 않고 해설만 본다', () => {
    expect(missingHandFields({ item: '', question: '지문', choices: [{ text: 'O', explanation: '' }, { text: 'X', explanation: '왜' }], ox: true })).toEqual(['item', 'x0']);
  });

  it('다 채우면 빈 칸이 없다', () => {
    expect(missingHandFields({ item: 'b1', question: '지문', choices: [{ text: '가', explanation: '왜' }], ox: false })).toEqual([]);
  });
});
