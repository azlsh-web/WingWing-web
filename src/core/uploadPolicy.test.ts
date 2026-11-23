import { describe, expect, test } from 'vitest';
import { acceptOf, checkUpload, UPLOAD_RULES } from './uploadPolicy';

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe('업로드 규칙 (브라우저)', () => {
  test('허용 형식은 그 형식 그대로', () => {
    expect(checkUpload(file('a.png', 'image/png'), 'image')).toBe('image/png');
    expect(checkUpload(file('교재.pdf', 'application/pdf'), 'material')).toBe('application/pdf');
  });
  test('브라우저가 형식을 모르는 .md는 확장자로 정한다', () => {
    expect(checkUpload(file('노트.md', ''), 'material')).toBe('text/markdown');
    expect(checkUpload(file('노트.md', 'text/x-markdown'), 'material')).toBe('text/markdown');
  });
  test('SVG·실행 파일·이름만 바꾼 파일은 막는다', () => {
    expect(() => checkUpload(file('a.svg', 'image/svg+xml'), 'image')).toThrow(/png/);
    expect(() => checkUpload(file('a.exe', 'application/x-msdownload'), 'material')).toThrow();
    expect(() => checkUpload(file('a.png', 'application/x-msdownload'), 'image')).toThrow(); // 형식이 따로 있으면 이름을 믿지 않는다
    expect(() => checkUpload(file('a.html', 'text/html'), 'material')).toThrow();
  });
  test('크기 상한', () => {
    expect(() => checkUpload(file('a.png', 'image/png', UPLOAD_RULES.image.maxBytes + 1), 'image')).toThrow(/10MB/);
  });
  test('accept 값에 SVG가 없다', () => {
    expect(acceptOf('image')).not.toContain('svg');
    expect(acceptOf('image')).toContain('.png');
  });
});
