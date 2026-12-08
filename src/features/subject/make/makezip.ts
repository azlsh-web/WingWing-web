/**
 * 🪄 v3 만들기 zip (docs/MAGIC_V3.md 4절 ②) — 순수 함수: zip 안 글 파일만 만든다(그림 파일은 보내지 않는다 — 내용 글로 대신).
 * 장마다 개념 박스 → 세 쌤 보충 설명 → 문제, 새 전사본은 수업 블록. 무엇을 보낼지는 할 일(todo.ts)이 정했다.
 */
import type { Material } from '../../../types/schema';
import guideConcept from '../../../../tools/workflow/지시서/개념.md?raw';
import guideExplain from '../../../../tools/workflow/지시서/설명.md?raw';
import guideQuiz from '../../../../tools/workflow/지시서/문제.md?raw';
import guideLecture from '../../../../tools/workflow/지시서/수업.md?raw';
import checker from '../../../../tools/workflow/점검.py?raw';
import { guideVersion } from './readzip';
import { SAMS, type PdfPageRef, type Task } from './todo';
import type { Processed, Workbench } from './workbench';
import { MAKE_PARTS, PART_FILES, resultFiles } from './generation';
import type { FixItem } from './ocrtext';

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
  for (const id of p.chapters[c]!.extraIds ?? []) {
    const pm = p.materials[id];
    for (const [page, text] of Object.entries(p.pageText[id] ?? {})) parts.push(`## ${pm?.short ?? id} ${page}\n\n${text}\n`);
  }
  return parts.join('\n');
}

/**
 * 교정목록.md (글자 0자 PDF — DECISIONS 2026-12-08): 글자 인식이 확신하지 못한 낱말·그림 속 잡음 줄만. AI는 같은 왕복에서 쪽 PDF를 보고
 * 고친 값만 교정.json으로 돌려준다 — 쪽 글 전체를 다시 쓰게 하면 처음부터 AI에게 다 시키는 것과 같다(사용자).
 */
export function fixGuide(c: string, items: FixItem[], p: Processed, pagePdf: PdfPageRef[]): string {
  const pdfN = new Map(pagePdf.map((x, i) => [`${x.materialId}:${x.pdfPage}`, i + 1]));
  const byPage = new Map<string, FixItem[]>();
  for (const x of items) { const k = `${x.materialId}:${x.pdfPage}`; byPage.set(k, [...(byPage.get(k) ?? []), x]); }
  const sections = [...byPage].map(([k, xs]) => {
    const pm = p.materials[xs[0]!.materialId];
    const n = pdfN.get(k);
    // 줄 칸은 여러 줄일 수 있다 — 한 줄에 ⏎로 이어 보인다 (목록 한 칸 = 한 줄)
    const rows = xs.map((x) => (x.kind === 'line' ? `- \`${x.id}\` 줄${x.text.includes('\n') ? ` ${x.text.split('\n').length}개` : ''} ⟦${x.text.split('\n').join(' ⏎ ')}⟧` : `- \`${x.id}\` …${x.before}⟦${x.text}⟧${x.after}…`));
    return `## ${pm?.short ?? ''} ${xs[0]!.pdfPage - (pm?.pageOffset ?? 0)}${n ? ` (${PAGE_PDF_LABEL} ${n}쪽)` : ''}\n\n${rows.join('\n')}\n`;
  });
  return `# ${c} 교정 목록 — 글자 인식이 확신하지 못한 곳 ${items.length}곳

이 장 \`자료.md\`는 사이트가 스캔 쪽을 글자 인식으로 읽은 글이다. **아래 곳만** ${PAGE_PDF_LABEL}의 그 쪽을 보고 바르게 고친다. 쪽 글 전체를 다시 쓰지 않는다.

- 결과: \`${c}/교정.json\` 하나 — \`{"번호": "고친 글", …}\`. 인식이 맞았으면 그 번호는 적지 않는다. 고칠 곳이 없으면 \`{}\`.
- 낱말(⟦ ⟧ 안): 고친 낱말만 적는다. 앞뒤 글은 자리 찾기용이라 바꾸지 않는다. 위첨자·기호는 그대로 쓴다(Na⁺ · Ca²⁺ · Cl⁻ · µm).
- 줄(의심 낱말이 여럿인 줄·그림 속 잡음, ⏎ = 줄 바꿈): 그 쪽의 그 자리를 보고 바른 글로 줄 전체를 다시 적는다(여러 줄이면 \`\\n\`으로 나눈다). 그림 안 글자·쪽 장식이면 \`""\`(지움). 맞는 글이면 번호를 적지 않는다.
- 만들기(개념·설명·문제)를 할 때도 ⟦ ⟧ 곳은 ${PAGE_PDF_LABEL}로 확인한 글로 쓴다.
- 다 못 하면 고친 데까지만 적는다 — 남은 번호는 다음에 다시 묻는다.

${sections.join('\n')}`;
}

export function buildMakeZip(input: { subject: string; run: number; task: MakeTask; wb: Workbench; materials: Material[]; lectureTexts: Record<string, string>; fixes?: Record<string, FixItem[]> }): Record<string, string> {
  const { subject, run, task, wb, lectureTexts } = input;
  const p = wb.processed;
  const files: Record<string, string> = {};
  files['작업.json'] = JSON.stringify({ 작업: '만들기', 과목: subject, 번호: run, 범위: task.chapters, 종류: task.parts }, null, 2) + '\n';
  files['학습피드백.md'] = `# 계속 적용할 학습 피드백\n\n${task.feedback?.trim() || '수업 순서에 맞춰 처음 배우는 학생이 혼자 이해하고 따라갈 수 있게 설명한다.'}\n\n이번 작업 범위: ${task.chapters.join(' · ') || '선택한 수업 블록'}\n요청하지 않은 장·결과 파일은 만들거나 수정하지 않는다. 현재 원고의 항목 키는 그대로 쓴다(같은 항목 = 같은 키 — 학생들의 필기·문제가 그 키에 붙어 있다). 목차 계층·순서는 꼭 필요할 때만 바꾸고, 새 항목에만 새 키를 쓴다. 제목 문구는 올바른 학습 목표에 맞게 고칠 수 있다.\n교수님의 오입력·재시도·혼동은 학습 본문에서 모두 빼고 올바른 입력→입력의 의미→정상 출력→다음 단계로 잇는다.\n`;
  const reviews = [...wb.runs].reverse().find((r) => r.review?.length && r.chapters.some((c) => task.chapters.includes(c)))?.review;
  if (reviews?.length) files['검사피드백.md'] = `# 이전 결과에서 고칠 오류\n\n${reviews.map((e) => `- ${e}`).join('\n')}\n`;
  if (task.chapters.length) { files['지시서/개념.md'] = GUIDES.개념; files['지시서/설명.md'] = GUIDES.설명; }
  files['지시서/문제.md'] = GUIDES.문제;
  if (task.lectures.length) files['지시서/수업.md'] = GUIDES.수업;
  // 쌤 말투 소개는 설명.md에 있다 — 수업 블록만 하는 일에도 넣는다
  if (task.lectures.length && !task.chapters.length) files['지시서/설명.md'] = GUIDES.설명;

  const returns: string[] = ['작업.json'];
  for (const c of task.chapters) {
    const parts = task.parts?.[c] ?? [...MAKE_PARTS];
    const outputs = parts.flatMap((part) => PART_FILES[part]);
    const current = resultFiles(wb.results[c]);
    const rootLabel = /^#\s+([^\n{]+)/.exec(current['개념.md'] ?? '')?.[1]?.trim() ?? (p.chapters[c]!.title === c ? c : `${c} ${p.chapters[c]!.title}`);
    const figs = p.figures.filter((f) => f.chapter === c);
    const pdfPages = (task.pagePdf ?? []).map((x, i) => ({ ...x, n: i + 1 })).filter((x) => x.chapter === c);
    files[`${c}/자료.md`] = `# ${subject} ${c} — 가공한 글\n\n${chapterText(p, c)}`;
    if (figs.length || pdfPages.length) files[`${c}/그림목록.md`] = figureGuide(c, figs, pdfPages, p);
    if (pdfPages.length && parts.includes('개념')) returns.push(`${c}/그림.json`);
    if (p.exercises[c]) files[`${c}/기출.md`] = `# ${c} 기출·연습문제 (출제 경향 참고 — 베끼지 않는다)\n\n${p.exercises[c]}\n`;
    const fixes = input.fixes?.[c] ?? [];
    if (fixes.length) { files[`${c}/교정목록.md`] = fixGuide(c, fixes, p, task.pagePdf ?? []); returns.push(`${c}/교정.json`); }
    for (const [name, text] of Object.entries(current)) if (text.trim()) files[`${c}/현재/${name}`] = text;
    for (const date of p.chapters[c]!.lectures) if (lectureTexts[date]?.trim()) files[`${c}/수업전사본_${date}.txt`] = lectureTexts[date]!;
    returns.push(...outputs.map((f) => `${c}/${f}`));
    files[`${c}/README.md`] = `# ${c} — 이번에 할 일\n\n먼저 루트의 학습피드백.md와 이 폴더의 자료.md·수업전사본·현재/를 읽는다.\n\n${parts.map((part, i) => `${i + 1}. 지시서/${part}.md대로 ${PART_FILES[part].join(' · ')}를 ${current[PART_FILES[part][0]!] ? '수정' : '생성'}한다.`).join('\n')}${fixes.length ? `\n${parts.length + 1}. 교정목록.md대로 글자 인식이 확신하지 못한 ${fixes.length}곳을 ${PAGE_PDF_LABEL}로 확인해 교정.json에 고친 값만 쓴다.` : ''}\n\n- 장 첫 줄: \`# ${rootLabel} {${chapterSpan(p, c)}}\`\n- ${current['개념.md'] ? '현재/개념.md의 항목 키를 그대로 쓴다(같은 항목 = 같은 키). 목차 계층·순서는 꼭 필요할 때만 바꾸고 새 항목에만 새 키를 쓴다. 제목 문구는 올바른 학습 목표로 고칠 수 있다. 개념 수정이 요청되지 않았으면 이 원고로 설명·문제를 만든다.' : '자료의 수업 순서로 개념을 만들고 그 항목 키로 설명·문제를 잇는다.'}\n- 입력·출력·그 의미를 풀고 앞뒤 단계가 이어지게 쓴다. 지시서의 코드 실습 규칙을 확인한다.\n- 결과에는 **${[...outputs, ...(fixes.length ? ['교정.json'] : [])].join(' · ')}만** 넣는다. 현재/와 원본 자료를 결과에 복사하지 않는다.\n`;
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

  files['점검.py'] = checker;
  files['점검.json'] = JSON.stringify(makeCheckConfig(task, p, input.fixes), null, 1) + '\n';
  const table = Object.keys(files).filter((f) => f !== '작업.json').sort().map((f) => `| \`${f}\` | ${describe(f)} |`);
  if (task.pagePdf?.length) table.push(`| ${PAGE_PDF_LABEL} (zip과 **따로** 올라옴) | 장 자료의 쪽 그림 ${task.pagePdf.length}쪽 — 각 장 \`그림목록.md\`의 표대로 본다 |`);
  files['README.md'] = `# 이 zip을 받은 AI에게 — 이 파일이 지시의 전부입니다

사람은 아무 말도 하지 않습니다. 묻지 말고 이 파일대로 끝까지 하고, 결과를 \`결과.zip\` 하나로 돌려주세요.
코드는 파일 만들기·개수 세기·점검에만 씁니다. **글은 전부 직접 씁니다**(프로그램·템플릿으로 문장을 만들지 않습니다).

## 할 일
${subject} — ${[task.chapters.length ? `${task.chapters.join('·')} 만들기(개념 박스·세 쌤 보충 설명·문제)` : '', task.lectures.length ? `새 수업 ${task.lectures.length}개의 수업 블록` : ''].filter(Boolean).join(' + ')} — 맡김 ${run}번

먼저 \`학습피드백.md\`를 읽고 반영한다. 각 장 README의 요청 종류만 만든다. \`현재/\` 원고는 참고 자료이며 요청하지 않은 파일은 돌려주지 않는다. 다른 장의 기존 결과는 이번 작업에 포함되지 않는다.
\`검사피드백.md\`가 있으면 이전 결과의 오류를 빠짐없이 고친다.

## 순서
${task.chapters.map((c, i) => `${i + 1}. \`${c}/README.md\`대로 ${c}`).join('\n')}${task.lectures.length ? `\n${task.chapters.length + 1}. \`수업/README.md\`대로 수업 블록 (장을 다 만든 뒤)` : ''}

## 받은 파일
| 파일 | 무엇 |
|---|---|
| \`작업.json\` | 이 일의 이름표 — 결과 zip에 **그대로** 넣습니다 |
${table.join('\n')}

## 돌려줄 zip — \`결과.zip\` 하나, 이 이름·구조 그대로
${returns.map((r) => `- \`${r}\``).join('\n')}

## 끝내기 전 점검 — \`점검.py\` (사이트가 똑같이 검사합니다 — 틀린 장만 다시 맡깁니다)
결과 파일을 다 쓴 뒤 \`python 점검.py <결과 폴더>\`를 돌려 **오류 0**이 될 때까지 고치고 나서 zip으로 묶습니다. 코드를 돌릴 수 없으면 아래 목록을 직접 확인합니다.
- 개념 박스의 모든 항목에 세 쌤 설명이 하나씩, 단원마다 브릿지가 하나씩 있다.
- 항목마다 OX·3지·5지가 있다. 머리줄의 키는 모두 개념 박스에 있다.
- 쌤끼리 같은 문장을 되풀이하지 않았다.
- 그림 키는 \`그림목록.md\`에 있는 것${task.pagePdf?.length ? ' + 내가 쓴 `그림.json`의 이름' : ''}만 썼다.${task.lectures.length ? '\n- 수업 블록 머리줄의 장·키가 개념 박스에 있고, 세 쌤 파일의 머리줄이 같다.' : ''}
- 다 못 끝내면 **끝낸 장까지만** 위 구조로 돌려줍니다(반쯤 쓴 장은 넣지 않습니다). 남은 장은 사이트가 다음에 다시 보냅니다.
`;
  return files;
}

/** 쪽 PDF를 README에서 부르는 이름 (내려받는 파일 이름은 화면이 정한다: <과목>_반영_<번호>_쪽.pdf) */
export const PAGE_PDF_LABEL = '쪽 PDF';
const chapterNumOf = (c: string) => /^(\d+)/.exec(c)?.[1] ?? c.replace(/\s/g, '');

/** 그림목록.md: 쪽 PDF에서 고를 쪽 표(사이트가 읽은 글자 PDF) + 이미 있는 그림(스캔 가공에서 받은 것) */
function figureGuide(c: string, figs: Processed['figures'], pdfPages: (PdfPageRef & { n: number })[], p: Processed): string {
  const out = [`# ${c} 쓸 수 있는 그림\n`];
  if (pdfPages.length) {
    const k = chapterNumOf(c);
    const rows = pdfPages.map((x) => `| ${x.n} | ## ${x.short} ${x.pdfPage - (p.materials[x.materialId]?.pageOffset ?? 0)} |`).join('\n');
    out.push(`## 쪽 PDF에서 그림 고르기 — ${PAGE_PDF_LABEL} ${pdfPages[0]!.n}~${pdfPages.at(-1)!.n}쪽

이 장 \`자료.md\`는 사이트가 PDF에서 뽑은 글이라 **그림·표·화면 캡처가 빠져 있다.** zip과 함께 올라온 ${PAGE_PDF_LABEL}의 쪽을 직접 보고, 개념 이해에 필요한 그림을 고른다.

| ${PAGE_PDF_LABEL} 쪽 | 자료.md 머리 |
|---|---|
${rows}

- 고른 그림마다 \`${c}/그림.json\`에 한 줄: \`{"이름": "c${k}-03", "쪽": ${pdfPages[0]!.n}, "자리": [120, 300, 880, 720], "내용": "그림에 보이는 것을 자세히"}\`
  - \`쪽\` = ${PAGE_PDF_LABEL}의 쪽 번호(위 표 왼쪽 칸). \`자리\` = 그 쪽 안 위치 0~1000 [왼, 위, 오른, 아래] (왼쪽 위 0,0 · 오른쪽 아래 1000,1000). 쪽 전체면 \`자리\`를 뺀다.
  - \`이름\`: 그림 번호가 있으면 \`c${k}-<번호 두 자리>\`(그림 ${k}.3 → c${k}-03), 없으면 \`c${k}-p<쪽>a\`. 같은 이름을 두 번 쓰지 않는다.
  - \`내용\`은 그림을 못 보는 사람이 다시 그릴 수 있을 만큼(축·이름표·화살표·화면 글자까지).
  - **그림 파일은 만들지 않는다** — 사이트가 그 쪽·자리로 잘라 넣는다.
- 결과 글에는 \`![짧은 제목](fig:이름)\`으로 넣는다.
- ${PAGE_PDF_LABEL}가 안 보이면 그림 없이 만들고 \`그림.json\`은 \`[]\`로 둔다(그림 때문에 멈추거나 장을 빼지 않는다).
`);
  }
  if (figs.length) out.push(`${pdfPages.length ? '## 이미 있는 그림\n\n' : ''}그림을 볼 수 없어도 된다 — 아래 글이 그림에 보이는 것이다. 목록에 없는 키는 쓰지 않는다.\n\n${figs.map((f) => `- \`fig:${f.key}\` — ${f.caption}${f.content ? `: ${f.content}` : ''}`).join('\n')}\n`);
  return out.join('\n');
}

/** 점검.py가 읽는 이번 일의 설정: 장마다 종류·자료 범위·이미 있는 그림 키·쪽 PDF 쪽, 수업 날짜 */
export function makeCheckConfig(task: MakeTask, p: Processed, fixes?: Record<string, FixItem[]>) {
  return {
    작업: '만들기',
    장: Object.fromEntries(task.chapters.map((c) => [c, {
      종류: task.parts?.[c] ?? [...MAKE_PARTS],
      자료: Object.fromEntries(Object.entries(p.chapters[c]?.ranges ?? {}).map(([s, r]) => [s, [r.from, r.through]])),
      그림: p.figures.filter((f) => f.chapter === c).map((f) => f.key),
      쪽pdf: (task.pagePdf ?? []).flatMap((x, i) => (x.chapter === c ? [i + 1] : [])),
      ...(fixes?.[c]?.length ? { 교정: fixes[c]!.map((x) => x.id) } : {}),
    }])),
    수업: task.lectures,
    이미만든장: task.made,
  };
}

function describe(f: string): string {
  if (f === '점검.py') return '결과 점검 스크립트 — 돌려주기 전에 돌린다';
  if (f === '점검.json') return '점검.py가 읽는 이번 일의 설정 (고치지 않는다)';
  if (f === '학습피드백.md') return '이 과목에 계속 적용할 학습 피드백';
  if (f === '검사피드백.md') return '이전 결과에서 고칠 오류';
  if (f.startsWith('지시서/')) return `지시서 (${f.slice(4, -3)} 판 ${guideVersion(GUIDES[f.slice(4, -3) as keyof typeof GUIDES])})`;
  if (f.endsWith('/README.md')) return '그 폴더의 할 일';
  if (f.endsWith('/자료.md')) return '그 장 자료를 쪽마다 옮긴 글';
  if (f.endsWith('/그림목록.md')) return '그 장 그림 키와 그림에 보이는 것';
  if (f.endsWith('/기출.md')) return '기출·연습문제';
  if (f.endsWith('/교정목록.md')) return '글자 인식이 확신하지 못한 곳 — 쪽 PDF로 고쳐 교정.json에';
  if (f.startsWith('수업/전사본_')) return '수업 녹음을 글로 바꾼 것';
  if (f.endsWith('/개념.md')) return '이미 만든 장의 개념 박스 (고치지 않는다)';
  return '';
}
