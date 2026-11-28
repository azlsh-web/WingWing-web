/**
 * 내가 만드는 문제 — 사이트에서 AI zip 왕복으로 받은 문제.md를 저장할 모양으로.
 * 형식은 관리자 워크플로의 문제.md와 같다(지시서 ④). 항목 키는 블록 id 앞 8자리라서 범위를 다시 골라도 같은 키가 나온다.
 */
import type { ContentBlock, Id, MyQuizInput } from '../../types/schema';
import { quizHash } from '../hash';
import { hasExamExclusion } from '../learningFlags';
import { parseQuizzes, type WfProblem } from './format';

const CHOICES = { ox: 2, mc3: 3, mc5: 5 } as const;

/** 항목(concept 블록) → zip·문제.md에서 쓰는 짧은 키 */
export const itemKey = (blockId: Id) => blockId.replace(/-/g, '').slice(0, 8);

/** 범위 단원의 뼈대를 AI에게 줄 글로: ### 단원 / > 소주제 / ▸ 키 + 본문 (그림 줄은 뺀다) */
export function skeletonText(units: { label: string; items: { id: Id; markdown: string; group?: string }[] }[]): string {
  return units
    .filter((u) => u.items.length)
    .map((u) => [`### ${u.label}`, ...u.items.map((i) => `${i.group ? `> ${i.group}
` : ''}▸ ${itemKey(i.id)}\n${i.markdown.replace(/!\[[^\]]*\]\([^)]*\)\n?/g, '').trim()}`)].join('\n'))
    .join('\n\n');
}

/** 문제.md → 저장할 문제들. 키는 범위 안 항목이어야 하고, 선지 수·정답 하나·해설을 검사한다 */
export function myQuizzesFromText(text: string, items: Pick<ContentBlock, 'id'>[]): { quizzes: MyQuizInput[]; errors: WfProblem[] } {
  const byKey = new Map(items.map((b) => [itemKey(b.id), b.id]));
  const { quizzes, problems } = parseQuizzes(text);
  const errors: WfProblem[] = [...problems];
  const err = (line: number, message: string) => errors.push({ file: '문제.md', line, message });
  const out: MyQuizInput[] = [];
  if (!quizzes.length && !problems.length) err(1, '문제가 없어요. "Q ox | 키" 줄로 시작해야 해요');
  for (const q of quizzes) {
    if (hasExamExclusion(q.question)) { err(q.line, '시험 제외 범위를 묻는 문제는 빼 주세요.'); continue; }
    const bad = q.keys.filter((k) => !byKey.has(k));
    if (!q.keys.length || bad.length) { err(q.line, bad.length ? `범위에 없는 항목 ${bad.join(', ')}` : '묻는 항목 키가 없어요'); continue; }
    if (q.choices.length !== CHOICES[q.format]) { err(q.line, `${q.format}는 선지가 ${CHOICES[q.format]}개여야 해요`); continue; }
    if (q.choices.filter((c) => c.answer).length !== 1) { err(q.line, '정답 [x]가 정확히 하나여야 해요'); continue; }
    if (q.format === 'ox' && q.choices.map((c) => c.text).join() !== 'O,X') { err(q.line, 'ox 선지는 O, X 순서여야 해요'); continue; }
    if (!q.question.trim()) { err(q.line, '지문이 비었어요'); continue; }
    const blockIds = q.keys.map((k) => byKey.get(k)!);
    const choices = q.choices.map((c) => {
      const review = c.review && byKey.get(c.review);
      const fallback = c.answer ? undefined : blockIds[0];
      return { text: c.text, explanation: c.explanation, ...((review ?? fallback) ? { reviewBlockId: (review ?? fallback)! } : {}) };
    });
    const answerIndex = q.choices.findIndex((c) => c.answer);
    out.push({ format: q.format, question: q.question, choices, answerIndex, ...(q.explanation ? { explanation: q.explanation } : {}), blockIds, contentHash: quizHash({ question: q.question, choices, answerIndex }) });
  }
  return { quizzes: out, errors };
}
