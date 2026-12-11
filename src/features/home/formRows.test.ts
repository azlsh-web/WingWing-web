import { describe, expect, it } from 'vitest';
import { examsReducer, newExam, newSlot, slotsReducer, type ExamDraft, type SlotDraft } from './formRows';

const exam = (patch: Partial<ExamDraft> = {}): ExamDraft => ({ ...newExam([]), ...patch });
const slot = (patch: Partial<SlotDraft> = {}): SlotDraft => ({ ...newSlot(), ...patch });

describe('examsReducer — 시험 줄', () => {
  it('더하면 아직 없는 쪽을 넣고 중간 → 기말 순서로 줄 세운다', () => {
    const onlyFinal = [exam({ name: '기말' })];
    const next = examsReducer(onlyFinal, { type: 'add' });
    expect(next.map((r) => r.name)).toEqual(['중간', '기말']);
    expect(next[1]).toBe(onlyFinal[0]); // 있던 줄은 그대로
  });
  it('지우면 그 줄만 빠진다', () => {
    const rows = [exam({ key: 'a' }), exam({ key: 'b', name: '기말' })];
    expect(examsReducer(rows, { type: 'remove', key: 'a' }).map((r) => r.key)).toEqual(['b']);
  });
  it('날짜를 바꿔도 시간은 그대로, 시간이 없었으면 09:00', () => {
    const rows = [exam({ key: 'a', date: '2026-12-21T13:30' }), exam({ key: 'b', name: '기말' })];
    expect(examsReducer(rows, { type: 'day', key: 'a', day: '2026-12-22' })[0]!.date).toBe('2026-12-22T13:30');
    expect(examsReducer(rows, { type: 'day', key: 'b', day: '2026-12-22' })[1]!.date).toBe('2026-12-22T09:00');
  });
  it('날짜를 비우면 일시 미정', () => {
    expect(examsReducer([exam({ key: 'a', date: '2026-12-21T13:30' })], { type: 'day', key: 'a', day: '' })[0]!.date).toBe('');
  });
  it('시작을 끝보다 뒤로 옮기면 끝을 비운다 (앞이면 끝은 그대로)', () => {
    const rows = [exam({ key: 'a', date: '2026-12-21T13:30', end: '14:30' })];
    expect(examsReducer(rows, { type: 'start', key: 'a', time: '15:00' })[0]).toMatchObject({ date: '2026-12-21T15:00', end: '' });
    expect(examsReducer(rows, { type: 'start', key: 'a', time: '14:00' })[0]).toMatchObject({ date: '2026-12-21T14:00', end: '14:30' });
  });
  it('다른 줄은 건드리지 않는다', () => {
    const rows = [exam({ key: 'a' }), exam({ key: 'b', name: '기말' })];
    const next = examsReducer(rows, { type: 'patch', key: 'a', patch: { tbd: true } });
    expect(next[0]!.tbd).toBe(true);
    expect(next[1]).toBe(rows[1]);
  });
});

describe('slotsReducer — 수업 줄', () => {
  it('요일은 누를 때마다 켜고 끈다', () => {
    const on = slotsReducer([slot({ key: 'a' })], { type: 'day', key: 'a', day: 2 });
    expect(on[0]!.days).toEqual([2]);
    expect(slotsReducer(on, { type: 'day', key: 'a', day: 2 })[0]!.days).toEqual([]);
  });
  it('시작을 옮기면 수업 길이를 지킨 채 끝도 따라간다', () => {
    const rows = [slot({ key: 'a', startTime: '09:00', endTime: '10:15' })];
    expect(slotsReducer(rows, { type: 'start', key: 'a', time: '13:30' })[0]).toMatchObject({ startTime: '13:30', endTime: '14:45' });
  });
  it('끝이 시작보다 앞서 있던 줄도 시작을 옮기면 적어도 15분 수업이 된다', () => {
    const rows = [slot({ key: 'a', startTime: '10:00', endTime: '09:00' })];
    expect(slotsReducer(rows, { type: 'start', key: 'a', time: '11:00' })[0]!.endTime).toBe('11:15');
  });
  it('끝은 하루를 넘기지 않는다', () => {
    const rows = [slot({ key: 'a', startTime: '09:00', endTime: '12:00' })];
    expect(slotsReducer(rows, { type: 'start', key: 'a', time: '23:00' })[0]!.endTime).toBe('23:45');
  });
  it('더하기 · 지우기 — 연달아 해도 앞 결과 위에 쌓인다', () => {
    const two = slotsReducer(slotsReducer([], { type: 'add' }), { type: 'add' });
    expect(two).toHaveLength(2);
    expect(slotsReducer(two, { type: 'remove', key: two[0]!.key })).toEqual([two[1]]);
  });
});
