import { describe, expect, it } from 'vitest';
import { judge, lectureDate } from './judge';

describe('① 파일 판정', () => {
  it('글자 PDF·md는 바로, 스캔 PDF·사진은 ②로', () => {
    expect(judge('01_linux.pdf', 'slides', false).kind).toBe('ready');
    expect(judge('교재.pdf', 'textbook', true).kind).toBe('process');
    expect(judge('7장.md', 'slides').kind).toBe('ready');
    expect(judge('퀴즈캡쳐.JPG', 'past-exam').kind).toBe('process');
  });
  it('PPT·노션 html·녹음·한글은 사람 할 일 카드, zip은 풀기', () => {
    const ppt = judge('3장.pptx', 'slides');
    expect(ppt.kind === 'todo' && ppt.card.title).toContain('PDF');
    const rec = judge('생명1029목.m4a', 'lecture');
    expect(rec.kind === 'todo' && rec.card.links[0]!.href).toContain('clovanote');
    expect(judge('1030금.mp4', 'other').kind).toBe('todo');
    expect(judge('과제.hwp', 'other').kind).toBe('todo');
    expect(judge('Export-abc.zip', 'slides').kind).toBe('unzip');
  });
  it('전사본 칸의 txt는 수업 기록, 이름에서 날짜', () => {
    expect(judge('생명1029목.txt', 'lecture')).toEqual({ kind: 'lecture', date: `${new Date().getFullYear()}-10-29` });
    expect(lectureDate('1104수.txt', 2026)).toBe('2026-11-04');
    expect(lectureDate('2026-11-12 수업.txt', 2026)).toBe('2026-11-12');
    expect(lectureDate('11월 5일 녹음.txt', 2026)).toBe('2026-11-05');
    expect(lectureDate('전사본.txt', 2026)).toBeNull();
    expect(lectureDate('1332.txt', 2026)).toBeNull();
  });
});
