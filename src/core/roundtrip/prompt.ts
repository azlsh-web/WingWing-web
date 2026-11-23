/** 사이트 안 🪄·⚔️ AI 왕복(프롬프트 복사 → 답 붙여넣기 → 반영). 생명과학 만들기는 tools/workflow가 따로 맡고, 이 왕복은 나중 기능으로 남겨 둔다 */
/**
 * 프롬프트 만들기: prompts/text-format.md 템플릿의 {{자리표시자}}를 채운다.
 * 자료 보관함(원초 자료·날짜별 기록)과 지금 목차·단원 내용을 긁어모아 프롬프트 하나로 만든다.
 * 답은 구분자 텍스트이고 src/core/roundtrip/textFormat.ts가 읽는다.
 */
import styleGuide from '../../../prompts/_shared/style.md?raw';
import textTemplate from '../../../prompts/text-format.md?raw';
import type { Asset, Id, SubjectSnapshot, TreeNode } from '../../types/schema';
import { quizUnits } from '../mastery';
import { buildTree, unitsInScope } from '../tree';

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (m, name: string) => vars[name] ?? m);
}

function unitContent(snap: SubjectSnapshot, unitId: Id, kind: 'bridge' | 'concept'): string {
  const block = snap.blocks.find((b) => b.nodeId === unitId && b.kind === kind);
  return (block && snap.revisions[block.id]?.markdown) || '(없음)';
}

/** 단원 개념 Box에 붙은 그림 중 파일이 채워진 것 (프롬프트 목록 + 함께 내려받는 zip) */
function unitFigures(snap: SubjectSnapshot, unitId: Id): Asset[] {
  const block = snap.blocks.find((b) => b.nodeId === unitId && b.kind === 'concept');
  const keys = (block && snap.revisions[block.id]?.mediaKeys) ?? [];
  return keys.flatMap((k) => snap.assets.filter((a) => a.key === k && a.storagePath));
}

/** 프롬프트에 넣는 범위의 그림 전부. 화면은 이것을 zip으로 내려받게 해 AI에 함께 첨부한다 */
export function promptFigures(snap: SubjectSnapshot, input: Pick<TextPromptInput, 'mode' | 'scopeNodeIds' | 'quizMode'>): Asset[] {
  return unitsForTextPrompt(snap, input).flatMap((u) => unitFigures(snap, u.id));
}

/** 문제 쓰는 모양 (🪄 기본 문제·⚔️ 새 문제가 같이 쓴다) */
const QUIZ_SYNTAX = [
  '문제는 단원 머리줄 아래 맨 끝에 이 모양으로 쓴다:',
  '[QUIZ: 5지선다]',
  'Q: 지문',
  '1) 선지 | 이 선지의 해설 (2~3문장)',
  '2) 선지 | 이 선지의 해설 (2~3문장)',
  '(5지선다 5개, 3지선다 3개. OX는 선지 줄 없이 ANSWER: O 또는 X)',
  'ANSWER: 정답 번호 (OX는 O 또는 X)',
  'EXPLANATION: 전체 해설 (정답의 근거 + 선지를 가르는 기준, 2~3문장)',
];

// ───────────────────────────────────────────────────────────
// 구분자 텍스트(.txt) 형식 프롬프트 — 자료 보관함에서 자료를 긁어모아 하나로 합친다
// ───────────────────────────────────────────────────────────

export type QuizGenMode = 'empty' | 'append' | 'overwrite';

/** 구분자 텍스트 형식 프롬프트를 만들 때 화면이 넘기는 값 */
export type TextPromptInput = {
  /** material=🦴 목차·기본 개념 생성, lecture=🪄 마술봉, quiz=⚔️ 선택 범위 문제 생성 */
  mode: 'auto' | 'material' | 'lecture' | 'quiz';
  scopeNodeIds?: Id[]; // 없으면 과목 전체
  /** 보관함 원초 자료(쪽별 글자). attached=true면 글자가 부족해 원본 파일을 AI에 따로 첨부한다 */
  materials?: { name: string; kind?: string; pages: { page: number; text: string }[] }[];
  attached?: boolean;
  lecture?: { date: string; transcript: string; memo: string };
  /** auto: 반영 대기 중인 수업 기록 전부 */
  lectures?: { date: string; transcript: string; memo: string }[];
  quizMode?: QuizGenMode;
  quizFormats?: string[];
  quizPerUnit?: number;
};

/** 프롬프트에 넣는 원초 자료 글자 상한 (무료 AI 입력 한도를 넘지 않게) */
export const MATERIAL_TEXT_LIMIT = 60_000;

/** 보관함 칸 이름 (MaterialKind) */
const KIND_LABEL: Record<string, string> = { textbook: '교재', slides: '강의노트', 'past-exam': '기출', other: '기타 자료' };

function materialText(materials: TextPromptInput['materials'], limit = MATERIAL_TEXT_LIMIT): string {
  let used = 0;
  const out: string[] = [];
  for (const m of materials ?? []) {
    out.push(`### ${KIND_LABEL[m.kind ?? ''] ?? '자료'}: ${m.name}`);
    for (const p of m.pages) {
      const t = p.text.trim();
      if (!t) continue;
      if (used + t.length > limit) { out.push(`(글자 수 한도로 ${p.page}쪽부터는 생략)`); return out.join('\n'); }
      out.push(`[${p.page}쪽]\n${t}`);
      used += t.length;
    }
  }
  return out.join('\n');
}

/** 번호가 보이는 목차 (id 없이). 텍스트 형식은 번호로 노드를 찾는다 */
function numberedOutline(tree: TreeNode[], depth = 0): string {
  return tree
    .map((n) => {
      const line = `${'  '.repeat(depth)}- ${n.label}${n.kind === 'unit' ? '' : ' (묶음)'}${n.oneLineSummary ? ` — ${n.oneLineSummary}` : ''}`;
      return n.children.length ? `${line}\n${numberedOutline(n.children, depth + 1)}` : line;
    })
    .join('\n');
}

/** 범위 안 단원을 프롬프트용으로. 문제 생성에서 "미생성 단원만"이면 문제 없는 단원만 */
export function unitsForTextPrompt(snap: SubjectSnapshot, input: Pick<TextPromptInput, 'mode' | 'scopeNodeIds' | 'quizMode'>): TreeNode[] {
  const tree = buildTree(snap.nodes);
  const units = unitsInScope(tree, input.mode === 'lecture' || input.mode === 'auto' ? undefined : input.scopeNodeIds);
  if (input.mode !== 'quiz' || input.quizMode !== 'empty') return units;
  const covered = new Set(snap.quizzes.filter((q) => !q.retired).flatMap(quizUnits));
  return units.filter((u) => !covered.has(u.id));
}

/** 구분자 텍스트 형식 프롬프트 (prompts/text-format.md). 답은 src/core/roundtrip/textFormat.ts가 읽는다 */
export function buildTextPrompt(input: TextPromptInput, snap: SubjectSnapshot): string {
  const tree = buildTree(snap.nodes);
  const units = unitsForTextPrompt(snap, input);
  const scopeLabel = input.scopeNodeIds?.length ? unitsInScope(tree, input.scopeNodeIds).map((u) => u.label).join(', ') : '과목 전체';
  const formats = input.quizFormats?.length ? input.quizFormats.join(', ') : '5지선다';
  const per = input.quizPerUnit ?? 2;
  const matText = materialText(input.materials);
  // 그림 목록·zip 첨부는 ⚔️ 문제 만들기에서만 (그림을 보고 푸는 문제)
  const figures = input.mode === 'quiz' ? units.flatMap((u) => unitFigures(snap, u.id)) : [];
  const figureList = (unitId: Id) => {
    const list = input.mode === 'quiz' ? unitFigures(snap, unitId) : [];
    return list.length ? `#### 그림 (첨부한 zip 안의 파일)\n${list.map((a) => `- ${a.key} — ${a.caption ?? '그림'}`).join('\n')}` : '';
  };
  const unitBlock = (withBridge: boolean) =>
    units
      .map((u) => [
        `### ${u.label}${u.oneLineSummary ? `\n[SUMMARY] ${u.oneLineSummary}` : ''}`,
        withBridge ? `#### 브릿지\n${unitContent(snap, u.id, 'bridge')}` : '',
        `#### 개념\n${unitContent(snap, u.id, 'concept')}`,
        figureList(u.id),
      ].filter(Boolean).join('\n'))
      .join('\n\n');

  let task: string[];
  let context: string[];
  if (input.mode === 'auto') {
    // 📋 한 번에: 보관함의 대기 자료 + 대기 수업 기록 + 문제 없는 단원을 한 답으로
    const lectures = input.lectures ?? [];
    task = [
      matText
        ? `아래 원초 자료${input.attached ? '와 이 대화에 첨부한 원본 PDF' : ''}를 읽고, 원본의 목차대로 장 → 절 → 단원 노드를 만들어 단원마다 [SUMMARY]·[BRIDGE]·[CONCEPT]·[SPEECH]를 쓴다.`
        : '',
      matText ? '- 교재·강의노트는 목차와 내용의 뼈대로, 기출은 자주 나온 개념에 ==형광펜==을 칠하는 데, 기타 자료는 보충 설명에 쓴다.' : '',
      matText ? '- 자료가 쪽 범위로 나뉘어 왔으면(예: 141~280쪽) 그 범위의 목차를 만든다.' : '',
      matText ? '- 원본의 그림·도표·표 중 단원 이해에 필요한 것마다 그 단원에 [IMAGE_SLOT]을 단다. 그리고 그 그림을 원본에서 잘라 fig_번호.png(예: fig_1.png) 이름으로 저장해, 답 글과 함께 zip 파일 하나로 준다.' : '',
      lectures.length
        ? `${matText ? '그다음 ' : ''}아래 수업 기록에서 교수님이 설명·강조한 내용을 찾아, 관련 단원을 같은 번호로 다시 써서 보강한다. 바꾸는 칸([BRIDGE]·[CONCEPT]·[SPEECH])만 전체를 다시 쓰고, 시험 언급은 ==형광펜==으로 칠한다. 지금 내용의 ==형광펜==과 표현은 그대로 살린다. 목차에 없는 새 내용은 이어지는 번호로 새 단원을 만든다.`
        : '',
      '- 답에는 새로 만들거나 바꾼 노드만 쓴다.',
      // 🪄에서 기본 문제까지 한 번에: 새 단원은 개념 항목마다 하나씩 (더 필요하면 ⚔️에서 새로)
      matText ? '- 새로 만든 단원마다 기본 문제를 단다: [CONCEPT]의 항목 하나에 OX·3지선다·5지선다를 하나씩(항목당 세 문제), 모든 개념을 빠짐없이 묻는다. 기출이 있으면 그 출제 경향과 말투를 따른다.' : '',
      ...(matText ? ['', ...QUIZ_SYNTAX] : []),
    ].filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== ''));
    context = [
      matText ? `## 원초 자료\n${matText}` : '',
      lectures.length
        ? `## 수업 기록\n${lectures.map((l) => `### ${l.date}\n#### 녹음 전사본\n${l.transcript.trim() || '(없음)'}\n#### 라이브 메모\n${l.memo.trim() || '(없음)'}`).join('\n\n')}`
        : '',
      lectures.length && units.length ? `## 단원별 지금 내용 (요약·개념)\n${unitBlock(false)}` : '',
    ].filter(Boolean);
  } else if (input.mode === 'material') {
    task = [
      input.attached
        ? '사용자가 **이 대화에 첨부한 원본 강의노트(PDF)**와 아래 원초 자료 글자를 읽고, 위 목차에 이어지는 목차 트리와 기본 개념을 만든다.'
        : '아래 **원초 자료**(강의노트에서 쪽마다 뽑은 글자)를 읽고, 위 목차에 이어지는 목차 트리와 기본 개념을 만든다.',
      '- 목차 구조(장 → 절 → 단원)를 원본 순서대로 세우고, 단원마다 [SUMMARY]·[BRIDGE]·[CONCEPT]를 쓴다.',
      '- 원본의 그림·도표가 개념 이해에 필요하면 [IMAGE_SLOT]을 달고, 그 그림을 잘라 fig_번호.png 이름으로 저장해 답 글과 함께 zip 파일 하나로 준다.',
      per > 0 ? `- 단원마다 문제를 ${per}개씩 [QUIZ]로 단다(${formats}).` : '- 이번에는 문제를 만들지 않는다.',
    ];
    context = [matText ? `## 원초 자료\n${matText}` : '(원초 자료 글자가 없다 — 첨부한 원본을 읽는다)'];
  } else if (input.mode === 'lecture') {
    const l = input.lecture;
    task = [
      '위 수업 녹음 내용을 분석하여 관련된 끝단 목차(===NODE===)들을 찾아내고, 교수님의 강조점과 예시를 반영해 [BRIDGE](구어체 설명)와 [CONCEPT]를 업그레이드한 구분자 포맷 텍스트를 출력해라.',
      '- 고칠 단원만 목차 번호 그대로 머리줄을 쓰고, 바꾸는 칸([BRIDGE]·[CONCEPT])은 전체를 다시 쓴다. 안 바꾸는 단원·칸은 쓰지 않는다.',
      '- 기존 글의 ==형광펜==과 사용자가 쓴 표현은 유지한다. 시험 언급은 ==형광펜==으로 강조한다.',
      '- 수업에서 다뤘는데 목차에 없는 내용은 이어지는 번호로 새 단원을 만든다.',
      '- 수업에서 강조된 내용으로 문제를 1~2개 [QUIZ]로 더해도 된다.',
    ];
    context = [
      `## ${l?.date ?? ''} 수업 기록`,
      `### 녹음 전사본\n${l?.transcript.trim() || '(없음)'}`,
      `### 라이브 메모\n${l?.memo.trim() || '(없음)'}`,
      '',
      `## 단원별 지금 내용 (요약·개념)\n${unitBlock(false) || '(없음)'}`,
    ];
  } else {
    const mode = input.quizMode ?? 'empty';
    const unitIds = new Set(units.map((u) => u.id));
    const existing = snap.quizzes.filter((q) => !q.retired && quizUnits(q).some((id) => unitIds.has(id)));
    task = [
      `범위(${scopeLabel})의 단원마다, [CONCEPT]의 항목 하나에 문제 하나씩 만들어 모든 개념을 빠짐없이 묻는다. 형식: ${formats}.`,
      '- 단원마다 목차 번호 그대로 머리줄을 쓰고 그 아래에 [QUIZ]를 단다.',
      '- 오답 선지는 그럴듯하게 만들고, 해설은 선지마다 2~3문장으로 쓴다.',
      '- 오답 선지 해설: 이 선지가 실제로는 어떤 개념·상황의 설명인지, 정답과 헷갈리는 이유를 쓴다. 정답이 무엇인지는 직접 말하지 않는다.',
      '- 정답 선지 해설: 개념 박스의 근거로 왜 맞는지, 가장 헷갈리는 오답과 무엇이 다른지를 쓴다. "틀려요" 같은 한 마디 해설은 쓰지 않는다.',
      '- 오답 해설에 "맞아요", "정답은", "옳은 설명이에요"를 쓰지 않는다. 해설만 읽고 정답을 알게 되면 안 된다. 근거는 개념 박스 안의 내용만 쓰고, 선지마다 그 선지의 내용을 넣는다(문장 틀 복사 금지).',
      '- 5지선다는 EXPLANATION(전체 해설)을 반드시 쓴다.',
      matText ? '- 기출이 있으면 그 출제 경향과 말투를 따른다.' : '',
      mode === 'append' && existing.length ? '- 아래 기존 문제와 다른 개념 포인트나 다른 각도로 묻는다.' : '',
      '',
      ...QUIZ_SYNTAX,
      figures.length ? `그림을 보고 푸는 문제는 Q: 다음 줄에 IMAGE_REF: 단원 "그림" 목록의 이름 (예: IMAGE_REF: ${figures[0]!.key}).` : '',
      figures.length ? '- 첨부한 그림 zip의 그림도 보고, 그림을 해석하는 문제도 함께 낸다.' : '',
    ].filter((x, i) => x !== '' || i === 5);
    context = [
      `## 문제를 낼 단원 (요약·개념)\n${unitBlock(false) || '(없음 — 범위에 문제가 없는 단원이 없다)'}`,
      matText ? `\n## 참고 자료 (기출이 있으면 그 출제 경향·말투를 따른다)\n${materialText(input.materials, 30_000)}` : '',
      mode === 'append' && existing.length ? `\n## 기존 문제\n${existing.map((q) => `- ${q.question.replace(/\s+/g, ' ').slice(0, 120)}`).join('\n')}` : '',
    ].filter(Boolean);
  }

  return fill(textTemplate, {
    SUBJECT_NAME: snap.subject.name,
    TASK: task.join('\n'),
    TREE_OUTLINE: tree.length ? numberedOutline(tree) : '(아직 목차가 없다. 교재의 장·절 번호를 그대로 쓴다)',
    CONTEXT: context.join('\n'),
    STYLE_GUIDE: styleGuide,
  });
}

