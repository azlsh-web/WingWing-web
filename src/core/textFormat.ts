/**
 * 구분자 텍스트(.txt) 형식 — 외부 AI가 JSON 대신 이 형식으로 답하고, 앱이 ApplyPlan으로 바꾼다.
 * JSON의 따옴표·이스케이프 오류를 없애려는 것. 규격은 prompts/text-format.md.
 *
 *   ===NODE: 1.1.1 | 인지질 이중층===
 *   [SUMMARY] 한 줄 요약
 *   [IMAGE_SLOT: fig_1 | 세포막 단면도 (강의노트 3p)]
 *   [BRIDGE]
 *   구어체 설명…
 *   [CONCEPT]
 *   - 개조식 요약…
 *   [QUIZ: 5지선다]
 *   Q: 지문
 *   IMAGE_REF: fig_1
 *   1) 선지 | 해설
 *   ANSWER: 2
 *
 * 노드는 번호로 찾는다: 목차에 같은 번호로 시작하는 노드가 있으면 그 노드를 고치고(새 리비전), 없으면 만든다.
 * 내용([BRIDGE]·[CONCEPT]·[QUIZ]·[IMAGE_SLOT])이 있는 노드가 단원(unit)이다.
 */
import type {
  ApplyPlan,
  BlockRevision,
  ContentBlock,
  Id,
  NodeKind,
  Quiz,
  QuizChoice,
  QuizFormat,
  RevisionSource,
  SubjectSnapshot,
  TreeNodeRow,
} from '../types/schema';
import { PROTOCOL } from '../types/schema';
import { quizHash } from './hash';
import { positionBetween } from './position';
import { comparePosition } from './tree';

export type TextIssue = { line: number; message: string };
export type TextPlanResult =
  | { ok: true; plan: ApplyPlan; summary: TextSummary; warnings: TextIssue[] }
  | { ok: false; errors: TextIssue[] };
export type TextSummary = { newNodes: number; newUnits: number; updatedUnits: number; quizzes: number; slots: number };
/** auto = 📋 한 번에(보관함의 대기 자료·기록 + 빈 단원 문제를 한 답으로) */
export type TextMode = 'auto' | 'material' | 'lecture' | 'quiz';

type RawQuiz = { line: number; format: QuizFormat; question: string[]; imageRef?: string; options: { line: number; text: string; explanation: string }[]; answer?: string; explanation?: string };
type RawNode = {
  line: number;
  num: string;
  title: string;
  summary?: string;
  slots: { line: number; key: string; caption: string }[];
  bridge?: string[];
  concept?: string[];
  speech?: string[];
  quizzes: RawQuiz[];
};

const HEADER = /^===\s*NODE\s*:\s*([0-9]+(?:\.[0-9]+)*)\.?\s*\|\s*(.*?)\s*===\s*$/i;
const SLOT = /^\[IMAGE_SLOT\s*:\s*([A-Za-z0-9_-]+)\s*(?:\|\s*(.*?))?\s*\]\s*$/i;
const QUIZ = /^\[QUIZ\s*:\s*(.+?)\s*\]\s*$/i;
const OPTION = /^([0-9]+)\s*[).]\s*(.*)$/;

const FORMATS: [RegExp, QuizFormat][] = [
  [/^(5지|5지선다|오지선다|mc5)/i, 'mc5'],
  [/^(3지|3지선다|삼지선다|mc3)/i, 'mc3'],
  [/^(ox|o\/x|o·x)/i, 'ox'],
  [/^(단답|단답형|short|주관식)/i, 'short'],
];
const CHOICE_COUNT: Record<QuizFormat, number> = { mc5: 5, mc3: 3, ox: 2, short: 0 };

/** 텍스트 → 노드 목록. 형식 오류는 줄 번호와 함께 모은다 */
export function parseText(text: string): { nodes: RawNode[]; errors: TextIssue[] } {
  const lines = text.replace(/\r/g, '').split('\n');
  const nodes: RawNode[] = [];
  const errors: TextIssue[] = [];
  let node: RawNode | null = null;
  let mode: 'none' | 'bridge' | 'concept' | 'speech' | 'quiz' = 'none';
  let quiz: RawQuiz | null = null;
  let quizPart: 'question' | 'rest' = 'question';

  lines.forEach((rawLine, i) => {
    const n = i + 1;
    // AI가 붙이는 출처 표시([cite: 1], [cite_start] 등)는 지운다
    const line = rawLine.replace(/\[cite_start\]/gi, '').replace(/\s*\[cite(?:_end)?(?::[^\]]*)?\]/gi, '').trimEnd();
    const t = line.trim();
    if (/^```/.test(t)) return; // AI가 코드 블록으로 감싸도 된다

    const h = HEADER.exec(t);
    if (h) {
      node = { line: n, num: h[1]!, title: h[2]!.trim(), slots: [], quizzes: [] };
      nodes.push(node);
      mode = 'none';
      quiz = null;
      return;
    }
    if (!node) return; // 첫 NODE 앞의 인사말 같은 것은 무시
    const cur: RawNode = node;

    if (/^\[SUMMARY\]/i.test(t)) { cur.summary = t.replace(/^\[SUMMARY\]\s*/i, ''); mode = 'none'; return; }
    const s = SLOT.exec(t);
    if (s) { cur.slots.push({ line: n, key: s[1]!, caption: (s[2] ?? '').trim() }); return; }
    if (/^\[BRIDGE\]\s*$/i.test(t)) { cur.bridge = []; mode = 'bridge'; return; }
    if (/^\[CONCEPT\]\s*$/i.test(t)) { cur.concept = []; mode = 'concept'; return; }
    if (/^\[SPEECH\]\s*$/i.test(t)) { cur.speech = []; mode = 'speech'; return; }
    const q = QUIZ.exec(t);
    if (q) {
      const format = FORMATS.find(([re]) => re.test(q[1]!.replace(/\s/g, '')))?.[1];
      if (!format) { errors.push({ line: n, message: `문제 형식 "${q[1]}"을 모르겠어요. OX, 3지선다, 5지선다, 단답 중 하나로 써 주세요.` }); }
      quiz = { line: n, format: format ?? 'mc5', question: [], options: [] };
      cur.quizzes.push(quiz);
      quizPart = 'question';
      mode = 'quiz';
      return;
    }
    if (/^\[[A-Z_]+[:\]]/.test(t)) { errors.push({ line: n, message: `모르는 표시예요: ${t.slice(0, 30)}` }); return; }

    if (mode === 'bridge') cur.bridge!.push(line);
    else if (mode === 'concept') cur.concept!.push(line);
    else if (mode === 'speech') cur.speech!.push(line);
    else if (mode === 'quiz' && quiz) {
      const qz: RawQuiz = quiz;
      if (!t) return;
      if (/^Q\s*[:：]/i.test(t)) { qz.question.push(t.replace(/^Q\s*[:：]\s*/i, '')); quizPart = 'question'; return; }
      if (/^IMAGE_REF\s*[:：]/i.test(t)) { qz.imageRef = t.replace(/^IMAGE_REF\s*[:：]\s*/i, '').trim(); quizPart = 'rest'; return; }
      if (/^ANSWER\s*[:：]/i.test(t) || /^정답\s*[:：]/.test(t)) { qz.answer = t.replace(/^(ANSWER|정답)\s*[:：]\s*/i, '').trim(); quizPart = 'rest'; return; }
      if (/^(EXPLANATION|해설)\s*[:：]/i.test(t)) { qz.explanation = t.replace(/^(EXPLANATION|해설)\s*[:：]\s*/i, '').trim(); quizPart = 'rest'; return; }
      const o = OPTION.exec(t);
      if (o && qz.format !== 'short') {
        // "선지 | 해설" — 첫 번째 | 로만 나눈다
        const body = o[2]!;
        const bar = body.indexOf('|');
        qz.options.push({ line: n, text: (bar >= 0 ? body.slice(0, bar) : body).trim(), explanation: bar >= 0 ? body.slice(bar + 1).trim() : '' });
        quizPart = 'rest';
        return;
      }
      if (quizPart === 'question') qz.question.push(t);
      else if (qz.explanation !== undefined) qz.explanation += `\n${t}`;
    } else if (t) {
      errors.push({ line: n, message: '[BRIDGE]·[CONCEPT]·[QUIZ] 표시 없이 글이 나왔어요.' });
    }
  });

  if (!nodes.length) errors.unshift({ line: 1, message: '===NODE: 번호 | 제목=== 줄을 찾지 못했어요. AI 답 전체를 붙여 넣었는지 확인해 주세요.' });
  return { nodes, errors };
}

const trimBlock = (lines: string[] | undefined) => (lines ? lines.join('\n').replace(/^\s*\n|\n\s*$/g, '').trim() : undefined);

/** 노드 라벨의 번호: "1.1.1 인지질" → "1.1.1", "1장 리눅스" → "1" */
export function labelNumber(label: string): string | null {
  const m = /^\s*([0-9]+(?:\.[0-9]+)*)\.?(?:장|절)?(?=\s|$|장|절)/.exec(label);
  return m ? m[1]! : null;
}

const kindByDepth = (depth: number): NodeKind => (depth <= 1 ? 'chapter' : depth === 2 ? 'section' : 'subsection');

export type TextDeps = { uuid: () => Id; now: () => string; tag: () => string };
const defaultDeps: TextDeps = {
  uuid: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
  tag: () => Math.random().toString(36).slice(2, 6),
};

/**
 * 파싱한 노드를 이 과목에 넣을 ApplyPlan으로. 기존 내용은 지우지 않고 새 리비전으로 올린다(되돌리기 가능).
 * mode: material=강의노트(새 단원 위주), lecture=수업 반영, quiz=문제만.
 */
export type TextPlanOptions = {
  /** 🪄 마술봉: 이 날짜 기록을 반영 완료로 표시한다 */
  lectureSessionId?: Id;
  /** 📋 한 번에: 이 답에 담긴 강의노트·수업 기록을 반영 완료로 */
  materialIds?: Id[];
  lectureSessionIds?: Id[];
  /** 큰 교재: 이번에 담은 쪽 범위 */
  materialProgress?: { id: Id; from: number; through: number; done: boolean }[];
  /** 문제 덮어쓰기: 이 단원들의 기존 문제를 은퇴시키고 새 문제로 바꾼다 */
  replaceQuizzesIn?: Id[];
};

export function planFromText(text: string, snap: SubjectSnapshot, mode: TextMode, deps: TextDeps = defaultDeps, opts: TextPlanOptions = {}): TextPlanResult {
  const parsed = parseText(text);
  const errors = [...parsed.errors];
  const warnings: TextIssue[] = [];
  const now = deps.now();
  const tag = deps.tag();
  const subjectId = snap.subject.id;
  const lectureIds = [...new Set([...(opts.lectureSessionIds ?? []), ...(opts.lectureSessionId ? [opts.lectureSessionId] : [])])];
  const materialIds = opts.materialIds ?? [];
  // 새 단원은 뼈대, 기존 단원을 고치면 수업 기록이 있을 때 "수업 보충"으로 남긴다
  const source = (isNew: boolean): RevisionSource => (mode === 'lecture' || (!isNew && lectureIds.length) ? 'lecture' : 'skeleton');
  const requestId = `tx_${tag}`;

  const plan: ApplyPlan = {
    job: {
      id: deps.uuid(),
      subjectId,
      requestId,
      action: 'APPLY_TEXT',
      payload: { protocol: PROTOCOL, requestId, action: 'APPLY_TEXT', mode, text, ...(opts.lectureSessionId ? { lectureSessionId: opts.lectureSessionId } : {}), ...(materialIds.length ? { materialIds } : {}), ...(lectureIds.length ? { lectureSessionIds: lectureIds } : {}), ...(opts.materialProgress?.length ? { materialProgress: opts.materialProgress } : {}) },
      createdIds: { nodes: [], blocks: [], revisions: [], quizzes: [], assets: [] },
      appliedAt: now,
    },
    nodes: [],
    summaryUpdates: [],
    blocks: [],
    revisions: [],
    blockPointers: [],
    quizzes: [],
    slots: [],
    ...(opts.lectureSessionId ? { lectureAppliedId: opts.lectureSessionId } : {}),
    ...(materialIds.length ? { appliedMaterialIds: materialIds } : {}),
    ...(lectureIds.length ? { appliedLectureIds: lectureIds } : {}),
    ...(opts.materialProgress?.length ? { materialProgress: opts.materialProgress } : {}),
  };
  const ids = plan.job.createdIds;
  const replaced = new Set(opts.replaceQuizzesIn ?? []);
  if (replaced.size) plan.retireQuizIds = snap.quizzes.filter((q) => !q.retired && replaced.has(q.nodeId)).map((q) => q.id);
  const retiring = new Set(plan.retireQuizIds ?? []);

  // 번호 → 노드 (기존 + 이번에 만든 것)
  const byNum = new Map<string, TreeNodeRow>();
  for (const n of [...snap.nodes].sort(comparePosition)) {
    const num = labelNumber(n.label);
    if (num && !byNum.has(num)) byNum.set(num, n);
  }
  const allRows = (): TreeNodeRow[] => [...snap.nodes, ...plan.nodes];
  // 번호 순서대로 끼워 넣는다: 7장을 먼저 넣고 나중에 3장을 넣어도 3장이 7장 앞에 온다
  const numKey = (label: string) => (labelNumber(label) ?? '').split('.').map(Number);
  const before = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if ((a[i] ?? -1) !== (b[i] ?? -1)) return (a[i] ?? -1) < (b[i] ?? -1);
    }
    return false;
  };
  const slotFor = (parentId: Id | null, num: string) => {
    const siblings = allRows().filter((r) => r.parentId === parentId).sort(comparePosition);
    const key = num.split('.').map(Number);
    const next = siblings.findIndex((r) => labelNumber(r.label) !== null && before(key, numKey(r.label)));
    if (next < 0) return positionBetween(siblings.at(-1)?.position ?? null, null);
    return positionBetween(siblings[next - 1]?.position ?? null, siblings[next]!.position);
  };

  function createNode(num: string, title: string, kind: NodeKind, summary?: string): TreeNodeRow {
    const parts = num.split('.');
    const parentNum = parts.slice(0, -1).join('.');
    let parentId: Id | null = null;
    if (parentNum) {
      let parent = byNum.get(parentNum);
      if (!parent) {
        parent = createNode(parentNum, '', kindByDepth(parts.length - 1));
        warnings.push({ line: 0, message: `상위 목차 ${parentNum}이 없어 번호만으로 만들었어요. 나중에 제목을 바꿔 주세요.` });
      }
      if (parent.kind === 'unit') throw new TextPlanError(`${parent.label}은 내용이 있는 단원이라 그 아래에 ${num}을 붙일 수 없어요.`);
      parentId = parent.id;
    }
    const row: TreeNodeRow = {
      id: deps.uuid(),
      subjectId,
      parentId,
      position: slotFor(parentId, num),
      kind,
      label: title ? `${num} ${title}` : num,
      ...(summary ? { oneLineSummary: summary } : {}),
    };
    plan.nodes.push(row);
    ids.nodes.push(row.id);
    byNum.set(num, row);
    return row;
  }

  const blockOf = (nodeId: Id, kind: 'bridge' | 'concept' | 'speech'): ContentBlock | undefined =>
    snap.blocks.find((b) => b.nodeId === nodeId && b.kind === kind) ?? plan.blocks.find((b) => b.nodeId === nodeId && b.kind === kind);
  const currentRev = (b: ContentBlock | undefined) => (b ? snap.revisions[b.id] ?? plan.revisions.find((r) => r.id === b.currentRevisionId) : undefined);

  function writeContent(nodeId: Id, kind: 'bridge' | 'concept' | 'speech', markdown: string, mediaKeys: string[], isNew = false) {
    const existing = blockOf(nodeId, kind);
    const rev: BlockRevision = {
      id: deps.uuid(),
      blockId: existing?.id ?? deps.uuid(),
      markdown,
      mediaKeys,
      source: source(isNew),
      baseRevisionId: existing?.currentRevisionId,
      applyJobId: plan.job.id,
      createdAt: now,
    };
    if (existing) plan.blockPointers.push({ blockId: existing.id, currentRevisionId: rev.id });
    else {
      plan.blocks.push({ id: rev.blockId, nodeId, kind, position: kind === 'bridge' ? 'a0' : kind === 'concept' ? 'a1' : 'a2', currentRevisionId: rev.id });
      ids.blocks.push(rev.blockId);
    }
    plan.revisions.push(rev);
    ids.revisions.push(rev.id);
  }

  // 그림 자리: 응답 안의 fig_1을 과목 안에서 겹치지 않는 키로
  const usedKeys = new Set(snap.assets.map((a) => a.key));
  const slotKey = new Map<string, string>();
  for (const raw of parsed.nodes) {
    for (const s of raw.slots) {
      if (slotKey.has(s.key)) { warnings.push({ line: s.line, message: `그림 자리 ${s.key}가 두 번 나와 첫 번째만 써요.` }); continue; }
      let key = `${tag}_${s.key}`;
      for (let k = 2; usedKeys.has(key); k++) key = `${tag}_${s.key}_${k}`;
      usedKeys.add(key);
      slotKey.set(s.key, key);
      plan.slots!.push({ id: deps.uuid(), key, caption: s.caption || s.key, source: s.key });
    }
  }

  // 덮어쓸 문제와 같은 문제는 다시 넣어도 된다
  const existingHashes = new Set(snap.quizzes.filter((q) => !q.retired && !retiring.has(q.id)).map((q) => q.contentHash));
  const summary: TextSummary = { newNodes: 0, newUnits: 0, updatedUnits: 0, quizzes: 0, slots: plan.slots!.length };

  try {
    const seen = new Set<string>();
    for (const raw of parsed.nodes) {
      if (seen.has(raw.num)) { errors.push({ line: raw.line, message: `${raw.num}번이 두 번 나왔어요.` }); continue; }
      seen.add(raw.num);
      const bridge = trimBlock(raw.bridge);
      const concept = trimBlock(raw.concept);
      const speech = trimBlock(raw.speech);
      const hasContent = bridge !== undefined || concept !== undefined || speech !== undefined || raw.quizzes.length > 0 || raw.slots.length > 0;
      let node = byNum.get(raw.num);
      const isNew = !node;

      if (node) {
        if (hasContent && node.kind !== 'unit') {
          errors.push({ line: raw.line, message: `${node.label}은 아래에 목차가 있는 묶음이라 내용을 달 수 없어요. 단원 번호(예: ${raw.num}.1)로 써 주세요.` });
          continue;
        }
        if (raw.summary && raw.summary !== node.oneLineSummary) plan.summaryUpdates.push({ nodeId: node.id, oneLineSummary: raw.summary });
      } else {
        if (mode === 'quiz' && hasContent && bridge === undefined && concept === undefined) {
          errors.push({ line: raw.line, message: `${raw.num}번 단원이 목차에 없어요. 문제는 이미 있는 단원 번호에만 달 수 있어요.` });
          continue;
        }
        node = createNode(raw.num, raw.title, hasContent ? 'unit' : kindByDepth(raw.num.split('.').length), raw.summary);
        summary.newNodes++;
      }
      if (node.kind !== 'unit') continue;

      // 본문: 새 단원은 둘 다 만들고, 기존 단원은 온 것만 새 리비전으로. 그림 자리는 개념 Box 위에 붙인다
      const slotKeys = raw.slots.map((s) => slotKey.get(s.key)!).filter(Boolean);
      const oldConcept = currentRev(blockOf(node.id, 'concept'));
      const conceptMedia = [...new Set([...(oldConcept?.mediaKeys ?? []), ...slotKeys])];
      if (isNew) {
        writeContent(node.id, 'bridge', bridge ?? '', [], true);
        writeContent(node.id, 'concept', concept ?? '', slotKeys, true);
        if (speech !== undefined) writeContent(node.id, 'speech', speech, [], true);
        summary.newUnits++;
      } else {
        let touched = false;
        if (bridge !== undefined) { writeContent(node.id, 'bridge', bridge, currentRev(blockOf(node.id, 'bridge'))?.mediaKeys ?? []); touched = true; }
        if (speech !== undefined) { writeContent(node.id, 'speech', speech, []); touched = true; }
        if (concept !== undefined || slotKeys.length) { writeContent(node.id, 'concept', concept ?? oldConcept?.markdown ?? '', conceptMedia); touched = true; }
        if (touched) summary.updatedUnits++;
      }

      for (const rq of raw.quizzes) {
        const built = buildQuiz(rq, errors);
        if (!built) continue;
        const assetKey = rq.imageRef ? slotKey.get(rq.imageRef) ?? (usedKeysHas(snap, rq.imageRef) ? rq.imageRef : undefined) : undefined;
        if (rq.imageRef && !assetKey) warnings.push({ line: rq.line, message: `IMAGE_REF ${rq.imageRef}에 맞는 그림 자리가 없어 그림 없이 넣어요.` });
        const hash = quizHash(built);
        if (existingHashes.has(hash)) { warnings.push({ line: rq.line, message: '이미 있는 문제와 같아 뺐어요.' }); continue; }
        existingHashes.add(hash);
        const quiz: Quiz = {
          id: deps.uuid(),
          subjectId,
          nodeId: node.id,
          coveredNodeIds: [node.id],
          format: built.format,
          source: 'ai',
          question: built.question,
          ...(assetKey ? { assetKey } : {}),
          choices: built.choices,
          answerIndex: built.answerIndex,
          ...(built.acceptedAnswers ? { acceptedAnswers: built.acceptedAnswers } : {}),
          ...(built.explanation ? { explanation: built.explanation } : {}),
          contentHash: hash,
          retired: false,
          createdAt: now,
        };
        plan.quizzes.push(quiz);
        ids.quizzes.push(quiz.id);
        summary.quizzes++;
      }
    }
  } catch (e) {
    if (e instanceof TextPlanError) errors.push({ line: 0, message: e.message });
    else throw e;
  }

  if (errors.length) return { ok: false, errors };
  if (!plan.nodes.length && !plan.revisions.length && !plan.quizzes.length && !plan.summaryUpdates.length && !lectureIds.length && !materialIds.length && !opts.materialProgress?.length) {
    return { ok: false, errors: [{ line: 0, message: '바뀌는 내용이 없어요.' }] };
  }
  // 문제에 쓰이지 않고 개념에도 안 붙은 그림 자리는 만들지 않는다
  const usedSlotKeys = new Set([...plan.revisions.flatMap((r) => r.mediaKeys), ...plan.quizzes.flatMap((q) => (q.assetKey ? [q.assetKey] : []))]);
  plan.slots = plan.slots!.filter((s) => usedSlotKeys.has(s.key));
  summary.slots = plan.slots.length;
  return { ok: true, plan, summary, warnings };
}

class TextPlanError extends Error {}
const usedKeysHas = (snap: SubjectSnapshot, key: string) => snap.assets.some((a) => a.key === key);

function buildQuiz(rq: RawQuiz, errors: TextIssue[]): { format: QuizFormat; question: string; choices: QuizChoice[]; answerIndex: number | null; acceptedAnswers?: string[]; explanation?: string } | null {
  const question = rq.question.join('\n').trim();
  if (!question) { errors.push({ line: rq.line, message: '문제에 Q: 지문이 없어요.' }); return null; }
  const explanation = rq.explanation?.trim() || undefined;
  if (rq.format === 'short') {
    const accepted = (rq.answer ?? '').split('|').map((a) => a.trim()).filter(Boolean);
    if (!accepted.length) { errors.push({ line: rq.line, message: '단답 문제에 ANSWER: 정답이 없어요.' }); return null; }
    return { format: 'short', question, choices: [], answerIndex: null, acceptedAnswers: accepted, explanation };
  }
  let options = rq.options;
  if (rq.format === 'ox' && options.length === 0) options = [{ line: rq.line, text: 'O', explanation: '' }, { line: rq.line, text: 'X', explanation: '' }];
  const need = CHOICE_COUNT[rq.format];
  if (options.length !== need) { errors.push({ line: rq.line, message: `${rq.format === 'mc5' ? '5지선다' : rq.format === 'mc3' ? '3지선다' : 'OX'}인데 선지가 ${options.length}개예요 (${need}개 필요).` }); return null; }
  const a = (rq.answer ?? '').trim();
  let index = /^[0-9]+$/.test(a) ? Number(a) - 1 : -1;
  if (index < 0 && rq.format === 'ox') index = /^o$/i.test(a) ? 0 : /^x$/i.test(a) ? 1 : -1;
  if (index < 0) index = options.findIndex((o) => o.text === a);
  if (index < 0 || index >= options.length) { errors.push({ line: rq.line, message: `ANSWER: ${a || '(없음)'} — 1부터 ${options.length} 사이 번호로 써 주세요.` }); return null; }
  return { format: rq.format, question, choices: options.map((o) => ({ text: o.text, explanation: o.explanation })), answerIndex: index, explanation };
}
