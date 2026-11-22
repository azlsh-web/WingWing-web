import { expect, it } from 'vitest';
import { learningFlags } from './learningFlags';

it('시험 제외의 날짜·범위와 수업 외 보충을 구분하고 설명을 남긴다', () => {
  const result = learningFlags('**[시험 제외 · 교수님 명시 · 2026-11-20]** 범위: git restore 실습\n**[수업 외 보충]** 이유: 시작 상태 준비\n목적과 입력, 출력의 의미를 설명한다.');
  expect(result.flags).toHaveLength(2);
  expect(result.flags[0]?.detail).toContain('2026-11-20');
  expect(result.flags[0]?.detail).toContain('git restore');
  expect(result.flags[1]?.label).toBe('수업 외 보충');
  expect(result.text).toBe('목적과 입력, 출력의 의미를 설명한다.');
});

it('코드 블록 안의 표시 예시는 변경하지 않는다', () => {
  const code = '```text\n**[선택 학습]** 예시\n```';
  expect(learningFlags(code)).toEqual({ flags: [], text: code });
});

it('생성 원고의 목록 안에 있는 제외 표시도 강조하고 후속 설명을 보존한다', () => {
  const result = learningFlags('- **[시험 제외 · 교수님 명시 · 2026-11-04]** 범위: 배열 / 근거: 전사본\n- 목적: 원소를 확인한다.\n```text\n- **[선택 학습]** 코드 예시\n```');
  expect(result.flags).toHaveLength(1);
  expect(result.flags[0]?.label).toBe('시험 제외');
  expect(result.text).toContain('- 목적: 원소를 확인한다.');
  expect(result.text).toContain('- **[선택 학습]** 코드 예시');
});
