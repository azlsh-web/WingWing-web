/**
 * 홈 과목 카드 윗띠 그림 (사용자 2026-12-13: "생 오 생은 왜 뜨는 거야. 차라리 과목 전용 배경화면을 만들어서 넣던가")
 * 큰 첫 글자 대신 과목 이름으로 고른 주제 그림 몇 개를 흐리게 깐다 — 생명과학은 잎 · DNA · 현미경, 오픈소스는 코드 · 터미널 · 브랜치.
 * 같은 주제라도 과목 id로 그림 순서와 자리가 달라 '생명과학'과 '생명과학 NEW'가 다르게 보인다(바탕색도 id로 다르다).
 * 그림은 꾸밈이라 화면 읽기에는 숨긴다(aria-hidden) — 과목 이름은 카드 아래 칸에 그대로 있다.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Atom, BookOpen, Braces, Brain, Calculator, CodeXml, Cpu, Dna, FlaskConical, GitBranch, Landmark,
  Languages, Leaf, Lightbulb, Microscope, Music, Palette, PenLine, Scale, Sigma, Sprout, Terminal,
} from 'lucide-react';

const THEMES: readonly { test: RegExp; icons: readonly LucideIcon[] }[] = [
  { test: /생명|생물|바이오|유전|세포|의학|간호|약학|bio/i, icons: [Leaf, Dna, Microscope, Sprout] },
  { test: /오픈소스|소프트웨어|SW|프로그래밍|코딩|컴퓨터|자료구조|알고리즘|웹|software|code|git/i, icons: [CodeXml, Terminal, GitBranch, Braces, Cpu] },
  { test: /화학|chem/i, icons: [FlaskConical, Atom, Microscope] },
  { test: /물리|phys/i, icons: [Atom, Sigma, Lightbulb] },
  { test: /수학|미적분|통계|대수|math/i, icons: [Sigma, Calculator, PenLine] },
  { test: /영어|언어|문학|글쓰기|일본어|중국어|english/i, icons: [Languages, PenLine, BookOpen] },
  { test: /경제|경영|회계|법/i, icons: [Scale, Landmark, Calculator] },
  { test: /음악|미술|디자인/i, icons: [Music, Palette, PenLine] },
];
const OTHER: readonly LucideIcon[] = [BookOpen, PenLine, Lightbulb, Brain];

/** 그림 자리: 왼쪽 아래 큰 그림(예전 첫 글자 자리) + 가운데에 작은 그림 셋. 오른쪽 위는 ✎, 오른쪽 아래는 과목 코드 · 교수라 비워 둔다 */
type Slot = { left: string; top: number; size: number; turn: number; dim: number };
const LAYOUTS: readonly (readonly Slot[])[] = [
  [
    { left: '7%', top: 26, size: 30, turn: -8, dim: 0.6 },
    { left: '30%', top: 10, size: 18, turn: 12, dim: 0.32 },
    { left: '44%', top: 34, size: 20, turn: -14, dim: 0.3 },
    { left: '60%', top: 14, size: 15, turn: 8, dim: 0.26 },
  ],
  [
    { left: '7%', top: 26, size: 30, turn: 6, dim: 0.6 },
    { left: '28%', top: 34, size: 19, turn: -10, dim: 0.32 },
    { left: '42%', top: 8, size: 17, turn: 16, dim: 0.3 },
    { left: '58%', top: 30, size: 16, turn: -6, dim: 0.26 },
  ],
];

function hashOf(id: string): number {
  let h = 7;
  for (const ch of id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function themeIcons(name: string): readonly LucideIcon[] {
  return THEMES.find((t) => t.test.test(name))?.icons ?? OTHER;
}

export function SubjectArt({ id, name }: { id: string; name: string }) {
  const icons = themeIcons(name);
  const h = hashOf(id);
  const layout = LAYOUTS[(h >>> 4) % LAYOUTS.length]!;
  return (
    <span className="hs-art" aria-hidden>
      {layout.map((slot, i) => {
        const Icon = icons[(i + h) % icons.length]!;
        return (
          <Icon key={i} size={slot.size} strokeWidth={1.7}
            style={{ left: slot.left, top: slot.top, opacity: slot.dim, transform: `rotate(${slot.turn}deg)` }} />
        );
      })}
    </span>
  );
}
