import { describe, expect, it } from 'vitest';
import { FEATURES } from './features';

// 기말 발표판(P1 · MVP, 2026-12-13): 미완성 기능은 화면에서 숨긴다. 다시 켤 때는 이 테스트도 같이 고친다.
describe('발표판에서 숨긴 기능', () => {
  it('그룹 · 함께 만드는 사람 · 내 문제 만들기 · 🪄 마술봉은 꺼져 있다', () => {
    expect(FEATURES).toEqual({ groups: false, coMakers: false, myQuiz: false, myQuizChatGpt: false, magic: false, addSubject: false });
  });
});
