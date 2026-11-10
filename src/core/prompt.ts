/**
 * 프롬프트 만들기: prompts/text-format.md 템플릿의 {{자리표시자}}를 채운다.
 * 자료 보관함(원초 자료·날짜별 기록)과 지금 목차·단원 내용을 긁어모아 프롬프트 하나로 만든다.
 * 답은 구분자 텍스트이고 src/core/textFormat.ts가 읽는다.
 */
import styleGuide from '../../prompts/_shared/style.md?raw';
import textTemplate from '../../prompts/text-format.md?raw';
import type { Id, SubjectSnapshot, TreeNode } from '../types/schema';
import { quizUnits } from './mastery';
import { buildTree, unitsInScope } from './tree';

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (m, name: string) => vars[name] ?? m);
}

function unitContent(snap: SubjectSnapshot, unitId: Id, kind: 'bridge' | 'concept'): string {
  const block = snap.blocks.find((b) => b.nodeId === unitId && b.kind === kind);
  return (block && snap.revisions[block.id]?.markdown) || '(없음)';
}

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

/** 구분자 텍스트 형식 프롬프트 (prompts/text-format.md). 답은 src/core/textFormat.ts가 읽는다 */
export function buildTextPrompt(input: TextPromptInput, snap: SubjectSnapshot): string {
  const tree = buildTree(snap.nodes);
  const units = unitsForTextPrompt(snap, input);
  const scopeLabel = input.scopeNodeIds?.length ? unitsInScope(tree, input.scopeNodeIds).map((u) => u.label).join(', ') : '과목 전체';
  const formats = input.quizFormats?.length ? input.quizFormats.join(', ') : '5지선다';
  const per = input.quizPerUnit ?? 2;
  const matText = materialText(input.materials);
  const unitBlock = (withBridge: boolean) =>
    units
      .map((u) => [
        `### ${u.label}${u.oneLineSummary ? `\n[SUMMARY] ${u.oneLineSummary}` : ''}`,
        withBridge ? `#### 브릿지\n${unitContent(snap, u.id, 'bridge')}` : '',
        `#### 개념\n${unitContent(snap, u.id, 'concept')}`,
      ].filter(Boolean).join('\n'))
      .join('\n\n');

  let task: string[];
  let context: string[];
  if (input.mode === 'auto') {
    // 📋 한 번에: 보관함의 대기 자료 + 대기 수업 기록 + 문제 없는 단원을 한 답으로
    const lectures = input.lectures ?? [];
    task = [
      '아래 자료를 보고 이 과목의 학습 노트를 한 번에 채운다. 해당하는 일만 한다.',
      matText ? `1) **원초 자료**로 위 목차에 이어지는 목차 트리(장 → 절 → 단원)와 단원마다 [SUMMARY]·[BRIDGE]·[CONCEPT]를 만든다.${input.attached ? ' 스캔본이라 사용자가 원본 PDF를 이 대화에 첨부했다 — 그것도 읽는다.' : ''} 원본 그림이 이해에 필요하면 [IMAGE_SLOT]에 쪽 번호와 함께 단다.` : '',
      lectures.length ? `${matText ? '2' : '1'}) **수업 기록**을 분석해 관련된 단원을 찾고, 교수님의 강조점과 예시를 반영해 그 단원의 [BRIDGE]·[CONCEPT]를 업그레이드한다(바꾸는 칸만, 목차 번호 그대로). 시험 언급은 ==형광펜==. 기존 ==형광펜==과 사용자 표현은 유지한다. 목차에 없는 내용이면 이어지는 번호로 새 단원을 만든다.` : '',
      '- 자료가 쪽 범위로 나뉘어 왔으면(예: 141~280쪽) 그 범위만 다루고, 위 목차에 이어지는 번호를 붙인다. 이미 있는 단원과 같은 내용이면 그 번호로 보강한다.',
      '- 교재·강의노트는 목차와 설명의 뼈대로, 기출은 출제 경향 참고로(자주 나온 개념은 개념 Box에 ==형광펜==), 기타 자료는 보충 설명으로 쓴다.',
      '- **문제([QUIZ])는 만들지 않는다.** 문제는 학습 화면에서 따로 만든다.',
      '- 바뀌지 않는 단원은 쓰지 않는다.',
    ].filter(Boolean);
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
      '- 원본의 그림·도표가 개념 이해에 필요하면 [IMAGE_SLOT]을 달고 설명에 쪽 번호를 꼭 적는다(사용자가 그 쪽을 캡처해 붙인다).',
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
      `범위(${scopeLabel})${mode === 'empty' ? ' 중 아직 문제가 없는 단원' : '의 단원'}마다 문제를 ${per}개씩 만든다. 형식: ${formats}.`,
      '- 단원마다 목차 번호 그대로 머리줄을 쓰고 [QUIZ]만 단다. [BRIDGE]·[CONCEPT]는 쓰지 않는다.',
      '- 단원 내용과 원초 자료를 근거로 핵심을 묻는다. 오답 선지도 그럴듯하게, 해설은 선지마다.',
      mode === 'append' ? '- 아래 기존 출제 문제들과 절대 중복되지 않는 새로운 개념 포인트나 변형 문제를 출제해라.' : '',
      mode === 'overwrite' ? '- 기존 문제는 모두 지우고 새로 낸다. 범위 전체를 고르게 다룬다.' : '',
    ].filter(Boolean);
    context = [
      `## 문제를 낼 단원 (요약·개념)\n${unitBlock(false) || '(없음 — 범위에 문제가 없는 단원이 없다)'}`,
      matText ? `\n## 참고 자료 (기출이 있으면 그 출제 경향·말투를 따른다)\n${materialText(input.materials, 30_000)}` : '',
      mode === 'append' && existing.length ? `\n## 기존 출제 문제 (겹치지 말 것)\n${existing.map((q) => `- ${q.question.replace(/\s+/g, ' ').slice(0, 120)}`).join('\n')}` : '',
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

