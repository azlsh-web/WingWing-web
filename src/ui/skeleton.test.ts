/**
 * 스켈레톤 지킴이 (사용자 2026-11-28: 스켈레톤 로딩을 "앞으로도 계속") — 데이터를 기다리는 자리에
 * "불러오는 중…" 같은 글자를 다시 쓰면 여기서 걸린다. 기다리는 자리는 src/ui의 Loading · Skel을 쓴다.
 * "그림 올리는 중", "저장하는 중"처럼 하는 일을 알리는 글은 기다림이 아니라 괜찮다.
 */
import { describe, expect, it } from 'vitest';

// 앱 tsconfig엔 node 타입이 없어 fs 대신 Vite가 파일 글자를 모아 준다
const sources = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx', '!/src/ui/Skeleton.tsx'], { query: '?raw', import: 'default', eager: true });
const WAIT_WORDS = /불러오는 ?중|로딩 ?중|확인하는 ?중|Loading\.\.\./;

/** 주석은 빼고 코드 줄만 본다 — 왜 이렇게 했는지 적는 데엔 그 말을 써도 된다 */
const codeLines = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
  .split('\n').map((line, i) => ({ n: i + 1, line: line.replace(/\{\/\*.*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/, '$1') }));

describe('기다리는 자리는 스켈레톤', () => {
  it('화면 코드에 "불러오는 중" 글자를 쓰지 않는다 (src/ui/Skeleton.tsx의 숨긴 안내만)', () => {
    expect(Object.keys(sources).length, '화면 파일을 하나도 못 읽었다').toBeGreaterThan(20);
    const found = Object.entries(sources).flatMap(([path, text]) =>
      codeLines(text).filter((l) => WAIT_WORDS.test(l.line)).map((l) => `${path}:${l.n}  ${l.line.trim()}`));
    expect(found, '기다리는 자리는 <Loading what="…"><Skel …/></Loading>으로 바꾼다').toEqual([]);
  });
});
