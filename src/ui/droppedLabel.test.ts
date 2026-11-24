import { describe, expect, test } from 'vitest';
import { splitDropped } from './droppedLabel';

describe('수업에서 뺀 단원 제목', () => {
  test('끝의 (수업에서 뺌)을 떼고 표시만 남긴다', () => {
    expect(splitDropped('7.2.4 유전자형과 표현형 변이의 유지 (수업에서 뺌)')).toEqual({ text: '7.2.4 유전자형과 표현형 변이의 유지', dropped: true });
  });
  test('보통 제목은 그대로', () => {
    expect(splitDropped('8.2.2 대진화')).toEqual({ text: '8.2.2 대진화', dropped: false });
  });
});
