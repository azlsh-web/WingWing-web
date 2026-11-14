/**
 * 과목 만들기 워크플로의 결과 형식 (docs/WORKFLOW.md). AI가 쓰는 글 파일 셋을 읽는다.
 * JSON 대신 사람이 읽고 고칠 수 있는 줄 형식이다. 줄 번호를 남겨 검사기가 "몇째 줄"을 짚게 한다.
 *
 * 뼈대.md   # 장 {교재 138-155}  /  ## 절  /  ### …  (강의노트의 묶음 깊이만큼, 최대 6층)  /  ▸ 키 {교재 140}  + 본문
 * 펫쌤.md   ▸ 키 브릿지 [날짜] / ▸ 키 설명 [날짜] / ▸ 키 강조 날짜  + 본문 (날짜 = 그 수업 전사본으로 보정함)
 * 문제.md   Q ox|mc3|mc5 | 키 키  + 지문,  - [x] 선지 | 해설 | 다시 볼 키,  해설: 전체 해설
 */

export type WfSource = { material: string; from: number; through?: number };

export type WfItem = { key: string; sources: WfSource[]; markdown: string; line: number };

export type WfHeading = {
  /** 1 = 장. 깊이는 정해져 있지 않다 — 강의노트의 묶음을 그대로 따라 내려간다 */
  level: number;
  label: string;
  sources: WfSource[];
  items: WfItem[];
  children: WfHeading[];
  line: number;
};

/** bridge = 단원 브릿지(anchor 항목이 속한 단원의 맨 앞), explain = 항목 풀어 설명, emphasis = 수업 강조. lectureDate가 있으면 그 수업 전사본으로 보정한 것 */
export type WfSupplement = { anchor: string; style: 'bridge' | 'explain' | 'emphasis'; lectureDate?: string; voice?: 'hype'; markdown: string; line: number };

export type WfChoice = { text: string; explanation: string; review?: string; answer: boolean };

export type WfQuiz = {
  format: 'ox' | 'mc3' | 'mc5';
  keys: string[];
  question: string;
  choices: WfChoice[];
  explanation?: string;
  line: number;
};

export type WfProblem = { file: string; line: number; message: string };

const HEADING = /^(#{1,6})\s+(.+?)\s*(?:\{([^}]*)\})?\s*$/;
const ITEM = /^▸\s+(\S+)\s*(?:\{([^}]*)\})?\s*$/;

/** "교재 140-141, 교재 143" → 출처 목록 */
export function parseSources(text: string | undefined): { sources: WfSource[]; bad: string[] } {
  const sources: WfSource[] = [];
  const bad: string[] = [];
  for (const raw of (text ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\S+)\s+(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(raw);
    if (!m) {
      bad.push(raw);
      continue;
    }
    const from = Number(m[2]);
    const through = m[3] ? Number(m[3]) : undefined;
    sources.push(through && through !== from ? { material: m[1]!, from, through } : { material: m[1]!, from });
  }
  return { sources, bad };
}

const lines = (text: string) => text.replace(/\r/g, '').split('\n');
const body = (buf: string[]) => buf.join('\n').trim();

/** 뼈대.md → 장 목록 (보통 하나) */
export function parseSkeleton(text: string, file = '뼈대.md'): { chapters: WfHeading[]; problems: WfProblem[] } {
  const chapters: WfHeading[] = [];
  const problems: WfProblem[] = [];
  const stack: WfHeading[] = [];
  let item: WfItem | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (item) item.markdown = body(buf);
    else if (body(buf)) problems.push({ file, line: 0, message: `항목(▸) 밖의 글이 있어요: "${body(buf).slice(0, 30)}…"` });
    item = null;
    buf = [];
  };
  lines(text).forEach((raw, i) => {
    const line = i + 1;
    const h = HEADING.exec(raw);
    const it = ITEM.exec(raw);
    if (h) {
      flush();
      const level = h[1]!.length;
      const { sources, bad } = parseSources(h[3]);
      bad.forEach((b) => problems.push({ file, line, message: `출처를 못 읽었어요: ${b}` }));
      const node: WfHeading = { level, label: h[2]!, sources, items: [], children: [], line };
      while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
      const parent = stack[stack.length - 1];
      if (level === 1) chapters.push(node);
      else if (!parent) problems.push({ file, line, message: `"${node.label}" 위에 장(#)이 없어요` });
      else if (parent.level !== level - 1) problems.push({ file, line, message: `"${node.label}"의 단계가 건너뛰었어요` });
      else parent.children.push(node);
      stack.push(node);
    } else if (it) {
      flush();
      const head = stack[stack.length - 1];
      const { sources, bad } = parseSources(it[2]);
      bad.forEach((b) => problems.push({ file, line, message: `출처를 못 읽었어요: ${b}` }));
      item = { key: it[1]!, sources, markdown: '', line };
      if (!head) problems.push({ file, line, message: `항목 ${it[1]} 위에 제목이 없어요` });
      else head.items.push(item);
    } else {
      buf.push(raw);
    }
  });
  flush();
  return { chapters, problems };
}

const SUPP = /^▸\s+(\S+)\s+(브릿지|설명|강조)(?:\s+(\d{4}-\d{2}-\d{2}))?\s*$/;

/** 펫쌤.md → 펫쌤 설명 목록 */
export function parseSupplements(text: string, file = '펫쌤.md'): { supplements: WfSupplement[]; problems: WfProblem[] } {
  const supplements: WfSupplement[] = [];
  const problems: WfProblem[] = [];
  let cur: WfSupplement | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (cur) cur.markdown = body(buf);
    cur = null;
    buf = [];
  };
  lines(text).forEach((raw, i) => {
    const m = SUPP.exec(raw);
    if (m) {
      flush();
      cur = { anchor: m[1]!, style: m[2] === '강조' ? 'emphasis' : m[2] === '브릿지' ? 'bridge' : 'explain', ...(m[3] ? { lectureDate: m[3] } : {}), markdown: '', line: i + 1 };
      supplements.push(cur);
    } else if (raw.startsWith('▸')) {
      problems.push({ file, line: i + 1, message: '"▸ 키 브릿지|설명|강조 [날짜]" 모양이 아니에요' });
    } else if (cur) {
      buf.push(raw);
    } else if (raw.trim() && !raw.startsWith('#')) {
      problems.push({ file, line: i + 1, message: '첫 ▸ 앞에 글이 있어요' });
    }
  });
  flush();
  return { supplements, problems };
}

const QHEAD = /^Q\s+(ox|mc3|mc5)\s*\|\s*(.+)$/;
const CHOICE = /^-\s+\[( |x)\]\s+(.+)$/;
const KEY = /^[\w.-]+$/;

/** 문제.md → 문제 목록 */
export function parseQuizzes(text: string, file = '문제.md'): { quizzes: WfQuiz[]; problems: WfProblem[] } {
  const quizzes: WfQuiz[] = [];
  const problems: WfProblem[] = [];
  let cur: WfQuiz | null = null;
  let qbuf: string[] = [];
  let ebuf: string[] | null = null;
  const flush = () => {
    if (cur) {
      if (!cur.question) cur.question = body(qbuf);
      if (ebuf) cur.explanation = body(ebuf);
    }
    cur = null;
    qbuf = [];
    ebuf = null;
  };
  lines(text).forEach((raw, i) => {
    const line = i + 1;
    const q = QHEAD.exec(raw);
    const c = CHOICE.exec(raw);
    if (raw.startsWith('# ')) return; // 메모 줄 (무시)
    if (q) {
      flush();
      cur = { format: q[1] as WfQuiz['format'], keys: q[2]!.split(/[\s,]+/).filter(Boolean), question: '', choices: [], line };
      quizzes.push(cur);
    } else if (!cur) {
      if (raw.trim() && !raw.startsWith('#')) problems.push({ file, line, message: '첫 Q 앞에 글이 있어요' });
    } else if (c) {
      if (!cur.question) cur.question = body(qbuf);
      const parts = c[2]!.split(/\s+\|\s+/);
      const last = parts.length >= 3 ? parts[parts.length - 1]! : '';
      const review = KEY.test(last) ? last : undefined;
      const rest = review ? parts.slice(0, -1) : parts;
      if (rest.length < 2) problems.push({ file, line, message: '선지는 "- [ ] 선지 | 해설" 모양이어야 해요' });
      cur.choices.push({ text: rest[0]!.trim(), explanation: rest.slice(1).join(' | ').trim(), review, answer: c[1] === 'x' });
    } else if (/^해설:/.test(raw)) {
      ebuf = [raw.replace(/^해설:\s*/, '')];
    } else if (ebuf) {
      ebuf.push(raw);
    } else if (cur.choices.length) {
      if (raw.trim()) problems.push({ file, line, message: '선지 뒤의 글은 "해설:"로 시작해야 해요' });
    } else {
      qbuf.push(raw);
    }
  });
  flush();
  return { quizzes, problems };
}

/**
 * 강의노트의 묶음 줄 — 제목(#…)과 소주제 문장(> …). 뼈대는 이것을 하나도 빠뜨리지 않고 목차로 옮겨야 한다.
 * 맨 첫 제목은 장 제목이라 뺀다(노트마다 "#7 …"처럼 모양이 달라서). 빈 인용 줄(">")은 묶음이 아니다.
 */
export function noteOutline(text: string, skip: string[] = []): { label: string; line: number }[] {
  const out: { label: string; line: number }[] = [];
  let first = true;
  lines(text).forEach((raw, i) => {
    const m = /^(?:#{1,6}|>)\s*(.*?)\s*$/.exec(raw);
    if (!m || !m[1]) return;
    if (raw.startsWith('#') && first) { first = false; return; }
    if (skip.some((s) => sameLabel(s, m[1]!))) return;
    out.push({ label: m[1], line: i + 1 });
  });
  return out;
}

/** 제목 비교: 띄어쓰기·굵게·취소선 표시와 "(수업에서 뺌)"은 보지 않는다 */
export function sameLabel(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\(수업에서 뺌\)/g, '').replace(/[\s*~_`]/g, '');
  return norm(a) === norm(b);
}

/** 뼈대에서 항목을 목차 순서대로 */
export function allItems(chapters: WfHeading[]): { item: WfItem; unit: WfHeading }[] {
  const out: { item: WfItem; unit: WfHeading }[] = [];
  const walk = (h: WfHeading) => {
    h.items.forEach((item) => out.push({ item, unit: h }));
    h.children.forEach(walk);
  };
  chapters.forEach(walk);
  return out;
}
