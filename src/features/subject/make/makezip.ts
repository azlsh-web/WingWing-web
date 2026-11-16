/**
 * 🪄 v3 만들기 zip (docs/MAGIC_V3.md 4절 ②) — 순수 함수: zip 안 글 파일만 만든다(그림 파일은 보내지 않는다 — 내용 글로 대신).
 * 장마다 개념 박스 → 세 쌤 보충 설명 → 문제, 새 전사본은 수업 블록. 무엇을 보낼지는 할 일(todo.ts)이 정했다.
 */
import type { Material } from '../../../types/schema';
import guideConcept from '../../../../tools/workflow/지시서/개념.md?raw';
import guideExplain from '../../../../tools/workflow/지시서/설명.md?raw';
import guideQuiz from '../../../../tools/workflow/지시서/문제.md?raw';
import guideLecture from '../../../../tools/workflow/지시서/수업.md?raw';
import { guideVersion } from './readzip';
import { SAMS, type Task } from './todo';
import type { Processed, Workbench } from './workbench';

const GUIDES = { 개념: guideConcept, 설명: guideExplain, 문제: guideQuiz, 수업: guideLecture } as const;
export const makeGuideVersions = () => Object.entries(GUIDES).map(([k, t]) => `${k} 판 ${guideVersion(t)}`).join(', ');

type MakeTask = Extract<Task, { kind: '만들기' }>;

/** 장 줄의 출처 범위 ({노트2 1-26} / {교재 138-155}) */
export const chapterSpan = (p: Processed, c: string) =>
  Object.entries(p.chapters[c]!.ranges).map(([s, r]) => `${s} ${r.from}${r.through !== r.from ? `-${r.through}` : ''}`).join(', ');

/** 장의 가공한 글: 쪽마다 "## <자료> <쪽>" 머리 (쪽 = 책에 찍힌 쪽, 슬라이드는 PDF 쪽) */
export function chapterText(p: Processed, c: string): string {
  const parts: string[] = [];
  for (const [short, r] of Object.entries(p.chapters[c]!.ranges)) {
    const pm = Object.values(p.materials).find((m) => m.short === short);
    if (!pm) continue;
    for (let b = r.from; b <= r.through; b++) {
      const t = p.pageText[pm.materialId]?.[String(b + (pm.pageOffset ?? 0))];
      if (t === undefined) continue;
      parts.push(`## ${short} ${b}\n\n${t.trim() || '(빈 쪽)'}\n`);
    }
  }
  return parts.join('\n');
}

export function buildMakeZip(input: { subject: string; run: number; task: MakeTask; wb: Workbench; materials: Material[]; lectureTexts: Record<string, string> }): Record<string, string> {
  const { subject, run, task, wb, lectureTexts } = input;
  const p = wb.processed;
  const files: Record<string, string> = {};
  files['작업.json'] = JSON.stringify({ 작업: '만들기', 과목: subject, 번호: run }, null, 2) + '\n';
  if (task.chapters.length) { files['지시서/개념.md'] = GUIDES.개념; files['지시서/설명.md'] = GUIDES.설명; }
  files['지시서/문제.md'] = GUIDES.문제;
  if (task.lectures.length) files['지시서/수업.md'] = GUIDES.수업;
  // 쌤 말투 소개는 설명.md에 있다 — 수업 블록만 하는 일에도 넣는다
  if (task.lectures.length && !task.chapters.length) files['지시서/설명.md'] = GUIDES.설명;

  const returns: string[] = ['작업.json'];
  for (const c of task.chapters) {
    const figs = p.figures.filter((f) => f.chapter === c);
    files[`${c}/자료.md`] = `# ${subject} ${c} — 가공한 글\n\n${chapterText(p, c)}`;
    if (figs.length) files[`${c}/그림목록.md`] = `# ${c} 쓸 수 있는 그림\n\n그림을 볼 수 없어도 된다 — 아래 글이 그림에 보이는 것이다. 목록에 없는 키는 쓰지 않는다.\n\n${figs.map((f) => `- \`fig:${f.key}\` — ${f.caption}${f.content ? `: ${f.content}` : ''}`).join('\n')}\n`;
    if (p.exercises[c]) files[`${c}/기출.md`] = `# ${c} 기출·연습문제 (출제 경향 참고 — 베끼지 않는다)\n\n${p.exercises[c]}\n`;
    files[`${c}/README.md`] = `# ${c} — 할 일 (위에서부터 차례로)

1. \`개념.md\` — \`지시서/개념.md\`대로. 첫 줄(장 줄)은 이 모양: \`# ${c} <이 장 자료에 맞는 짧은 이름> {${chapterSpan(p, c)}}\`
   - 자료: \`자료.md\`${figs.length ? ' · 그림: `그림목록.md`' : ''}${p.exercises[c] ? ' · (기출은 문제 단계에서)' : ''}
2. \`설명_딱쌤.md\` · \`설명_다정쌤.md\` · \`설명_야야쌤.md\` — \`지시서/설명.md\`대로, 방금 만든 개념 박스의 항목 키로.
3. \`문제.md\` — \`지시서/문제.md\`대로${p.exercises[c] ? ', `기출.md`의 출제 경향을 따라' : ''}.${task.lectures.length ? ' 수업 블록(맨 위 `수업/`)을 다 쓴 뒤 ⭐ 항목 문제를 더한다.' : ''}
`;
    returns.push(`${c}/개념.md`, ...SAMS.map((s) => `${c}/설명_${s}.md`), `${c}/문제.md`);
  }
  if (task.lectures.length) {
    for (const d of task.lectures) files[`수업/전사본_${d}.txt`] = lectureTexts[d] ?? '';
    for (const c of task.made) files[`수업/${c}/개념.md`] = wb.results[c]?.['개념.md'] ?? wb.results[c]?.['뼈대.md'] ?? '';
    const where = [...task.chapters.map((c) => `\`${c}/개념.md\`(이번에 만든 것)`), ...task.made.map((c) => `\`수업/${c}/개념.md\``)];
    files['수업/README.md'] = `# 새 수업 ${task.lectures.length}개 — 수업 블록

장 폴더 일을 모두 끝낸 뒤에 한다. \`지시서/수업.md\`대로, 수업마다 교수님이 다룬 항목을 찾아 세 쌤의 수업 블록을 쓴다.
- 전사본: ${task.lectures.map((d) => `\`전사본_${d}.txt\``).join(' · ')}
- 항목을 찾을 개념 박스: ${where.join(' · ')}
${task.made.length ? `- 이미 만든 장에 ⭐가 새로 붙으면 그 문제를 \`수업/<장>/문제_추가.md\`에 쓴다.\n` : ''}`;
    for (const d of task.lectures) returns.push(...SAMS.map((s) => `수업/${d}/수업_${s}.md`));
    if (task.made.length) returns.push('수업/<장>/문제_추가.md (⭐가 새로 붙은 장만)');
  }

  const table = Object.keys(files).filter((f) => f !== '작업.json').sort().map((f) => `| \`${f}\` | ${describe(f)} |`);
  files['README.md'] = `# 이 zip을 받은 AI에게 — 이 파일이 지시의 전부입니다

사람은 아무 말도 하지 않습니다. 묻지 말고 이 파일대로 끝까지 하고, 결과를 \`결과.zip\` 하나로 돌려주세요.
코드는 파일 만들기·개수 세기·점검에만 씁니다. **글은 전부 직접 씁니다**(프로그램·템플릿으로 문장을 만들지 않습니다).

## 할 일
${subject} — ${[task.chapters.length ? `${task.chapters.join('·')} 만들기(개념 박스·세 쌤 보충 설명·문제)` : '', task.lectures.length ? `새 수업 ${task.lectures.length}개의 수업 블록` : ''].filter(Boolean).join(' + ')} — 맡김 ${run}번

## 순서
${task.chapters.map((c, i) => `${i + 1}. \`${c}/README.md\`대로 ${c}`).join('\n')}${task.lectures.length ? `\n${task.chapters.length + 1}. \`수업/README.md\`대로 수업 블록 (장을 다 만든 뒤)` : ''}

## 받은 파일
| 파일 | 무엇 |
|---|---|
| \`작업.json\` | 이 일의 이름표 — 결과 zip에 **그대로** 넣습니다 |
${table.join('\n')}

## 돌려줄 zip — \`결과.zip\` 하나, 이 이름·구조 그대로
${returns.map((r) => `- \`${r}\``).join('\n')}

## 끝내기 전 점검 (사이트가 똑같이 검사합니다 — 틀린 장만 다시 맡깁니다)
- 개념 박스의 모든 항목에 세 쌤 설명이 하나씩, 단원마다 브릿지가 하나씩 있다.
- 항목마다 OX·3지·5지가 있다. 머리줄의 키는 모두 개념 박스에 있다.
- 쌤끼리 같은 문장을 되풀이하지 않았다.
- 그림 키는 \`그림목록.md\`에 있는 것만 썼다.${task.lectures.length ? '\n- 수업 블록 머리줄의 장·키가 개념 박스에 있고, 세 쌤 파일의 머리줄이 같다.' : ''}
- 다 못 끝내면 **끝낸 장까지만** 위 구조로 돌려줍니다(반쯤 쓴 장은 넣지 않습니다). 남은 장은 사이트가 다음에 다시 보냅니다.
`;
  return files;
}

function describe(f: string): string {
  if (f.startsWith('지시서/')) return `지시서 (${f.slice(4, -3)} 판 ${guideVersion(GUIDES[f.slice(4, -3) as keyof typeof GUIDES])})`;
  if (f.endsWith('/README.md')) return '그 폴더의 할 일';
  if (f.endsWith('/자료.md')) return '그 장 자료를 쪽마다 옮긴 글';
  if (f.endsWith('/그림목록.md')) return '그 장 그림 키와 그림에 보이는 것';
  if (f.endsWith('/기출.md')) return '기출·연습문제';
  if (f.startsWith('수업/전사본_')) return '수업 녹음을 글로 바꾼 것';
  if (f.endsWith('/개념.md')) return '이미 만든 장의 개념 박스 (고치지 않는다)';
  return '';
}
