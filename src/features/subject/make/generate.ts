/**
 * ③ 생성 zip (Gemini 전용) — tools/workflow/make_zip.py의 "버튼 하나"(auto)를 옮긴 것. 가공 데이터만 읽는다.
 * 매번 가공 데이터·쓰기로 한 결과·반영 기록·수업 기록을 견줘 "새로 생긴 것 + 아직 없는 것"만 할 일로 정하고,
 * 지금까지 된 것(지금까지.md)을 같이 넣어 AI가 이미 된 것을 갈아엎지 않게 한다.
 * 순수 함수: 글·PDF 조각 요청만 만든다. 쪽 글 읽기·PDF 자르기·zip 묶기는 화면이 한다.
 */
import type { Id, LectureSession, Material } from '../../../types/schema';
import guideSkeleton from '../../../../tools/workflow/지시서/뼈대.md?raw';
import guidePets from '../../../../tools/workflow/지시서/펫쌤.md?raw';
import guideEmphasis from '../../../../tools/workflow/지시서/강조.md?raw';
import guideQuiz from '../../../../tools/workflow/지시서/문제.md?raw';
import { isScanned } from './process';
import { byChapter, type Processed, type ProcChapter, type Workbench } from './workbench';

export const GEN_AI = { name: 'Gemini', url: 'https://gemini.google.com/app' } as const;
export const PETS = ['펫쌤_딱쌤.md', '펫쌤_다정쌤.md', '펫쌤_야야쌤.md'];
export const GUIDES: Record<Step, string> = { 뼈대: guideSkeleton, 펫쌤: guidePets, 강조: guideEmphasis, 문제: guideQuiz };
export type Step = '뼈대' | '펫쌤' | '강조' | '문제';
export type Need = Step | '보정';

/** 지시서 둘째 줄의 "판 N" — 맡김 기록에 남겨 판끼리 견준다 */
export const guideVersion = (text: string) => /판\s*(\d+)/.exec(text.split('\n')[1] ?? '')?.[1] ?? '?';

const TASK_TEXT: Record<Need, string> = {
  뼈대: '**뼈대** — `../지시서/뼈대.md`대로 `뼈대.md`. 자료: {sources} (범위 {ranges}, 출처는 `{자료이름 쪽}`), 쪽별 글 `자료글.md`{notes}, 그림 키는 `그림목록.md`에 있는 것만.',
  펫쌤: '**펫쌤 세 쌤** — `../지시서/펫쌤.md`대로 `펫쌤_딱쌤.md`·`펫쌤_다정쌤.md`·`펫쌤_야야쌤.md`. 단원마다 브릿지 1개, 항목마다 설명 1개(빠짐없이). 세 쌤은 따로 처음부터 쓴다(말끝 바꾸기·스크립트 금지). 전사본에 나온 항목은 교수님 설명으로 보정하고 그 날짜를 단다.',
  강조: '**수업 강조** — `../지시서/강조.md`대로 `강조.md`. 전사본에서 교수님이 실제로 짚은 것만, 날짜를 붙여서. 이 장을 다룬 수업이 없으면 `강조.md`는 돌려주지 않는다.',
  문제: '**문제** — `../지시서/문제.md`대로 `문제.md`. 항목마다 OX 1 · 3지 1 · 5지 1.',
  보정: '**새 수업 반영** — 맨 위 `수업/`의 새 전사본이 이 장을 다뤘으면, `지금/`의 펫쌤 세 쌤·강조 파일에서 그 수업이 다룬 항목만 교수님 설명으로 보정하고 날짜를 달아(강조는 더해) **파일 전체**를 돌려준다. 다른 항목 글은 그대로 둔다. 이 장을 다루지 않았으면 이 장 파일은 돌려주지 않는다.',
};

export type GenInput = {
  subject: string;
  wb: Workbench;
  materials: Material[];
  lectures: LectureSession[];
  /** 자료 id → PDF 쪽 → 글 (글자 PDF·md는 materials.pages, 스캔은 가공 데이터의 pageText) */
  pageTexts: Record<Id, Record<number, string>>;
};

/** 화면이 잘라 넣을 PDF: 장 범위(PDF 쪽) — 글자 PDF 슬라이드만 (스캔 교재는 쪽 글로 보낸다) */
export type PdfRequest = { path: string; materialId: Id; from: number; through: number };

export type GenZip = {
  plan: Record<string, Need[]>;
  /** zip 안 경로 → 글 */
  files: Record<string, string>;
  pdfs: PdfRequest[];
  newLectures: string[];
  guides: string;
};

const hasLecture = (l: LectureSession) => !!l.transcriptText.trim();

/** 어느 장에도 안 붙고 아직 보내지 않은 수업 */
export function newLectures(p: Processed, lectures: LectureSession[]): string[] {
  const known = new Set([...Object.values(p.chapters).flatMap((c) => c.lectures), ...(p.lecturesSeen ?? [])]);
  return [...new Set(lectures.filter(hasLecture).map((l) => l.date))].filter((d) => !known.has(d)).sort();
}

/** 장마다 할 일 (make_zip auto와 같은 규칙: 뼈대·문제는 이미 있으면 다시 만들지 않는다 — 친구 기록이 항목 키에 붙어 있다) */
export function genPlan(wb: Workbench, lectures: LectureSession[]): Record<string, Need[]> {
  const fresh = newLectures(wb.processed, lectures);
  const plan: Record<string, Need[]> = {};
  for (const [c, ch] of Object.entries(wb.processed.chapters)) {
    if (!ch.make) continue;
    const r = wb.results[c] ?? {};
    const need: Need[] = [];
    if (!r['뼈대.md']) need.push('뼈대');
    if (!PETS.every((f) => r[f])) need.push('펫쌤');
    if (!r['강조.md'] && (ch.lectures.length || fresh.length)) need.push('강조');
    if (!r['문제.md']) need.push('문제');
    if (fresh.length && !need.includes('펫쌤') && r['뼈대.md']) need.push('보정');
    if (need.length) plan[c] = need;
  }
  return plan;
}

const lectureText = (lectures: LectureSession[], date: string) =>
  lectures.filter((l) => l.date === date && hasLecture(l)).map((l) => l.transcriptText.trim()).join('\n\n');

/** 장이 쓰는 자료(짧은 이름 → 자료) */
const chapterMats = (p: Processed, ch: ProcChapter, materials: Material[]) =>
  Object.keys(ch.ranges).map((short) => {
    const pm = Object.values(p.materials).find((m) => m.short === short);
    return { short, m: materials.find((x) => x.id === pm?.materialId), offset: pm?.pageOffset ?? 0 };
  });

/** 이 장에서 쓸 수 있는 그림 키: 스캔 교재는 잘라 둔 그림, 글자 PDF 슬라이드는 쪽 전체 (c2-p17) */
export function chapterFigures(p: Processed, chapter: string, materials: Material[]): { key: string; label: string }[] {
  const ch = p.chapters[chapter]!;
  const out: { key: string; label: string }[] = p.figures.filter((f) => f.chapter === chapter).map((f) => ({ key: f.key, label: f.caption }));
  for (const { short, m } of chapterMats(p, ch, materials)) {
    if (!m || m.kind === 'textbook' || isScanned(m) || !/\.pdf$/i.test(m.name)) continue;
    const r = ch.ranges[short]!;
    for (let pg = r.from; pg <= r.through; pg++) out.push({ key: slideKey(chapter, pg), label: `${short} ${pg}쪽 전체` });
  }
  return out;
}
export const slideKey = (chapter: string, page: number) => `c${/^(\d+)/.exec(chapter)?.[1] ?? '0'}-p${String(page).padStart(2, '0')}`;

/** 지금까지 된 것 — 장마다 목차·항목 키·있는 결과·반영 여부, 수업 날짜 → 장 */
export function statusMd(subject: string, wb: Workbench, lectures: LectureSession[]): string {
  const lines = [`# ${subject} — 지금까지 된 것`, '', '이미 된 것은 다시 만들지 않는다. 항목 키는 바꾸지 않는다(사이트의 펜·포스트잇·풀이 기록이 키에 붙어 있다).', ''];
  for (const c of Object.keys(wb.processed.chapters).filter((k) => wb.processed.chapters[k]!.make).sort(byChapter)) {
    const r = wb.results[c] ?? {};
    const has = (['뼈대', '펫쌤', '강조', '문제'] as const).filter((s) => (s === '펫쌤' ? PETS.every((f) => r[f]) : r[`${s}.md`]));
    lines.push(`## ${c} — ${wb.applied[c] ? '사이트에 반영됨 (뼈대·문제는 고치지 않는다)' : '아직 반영 안 됨'}`);
    lines.push(`- 있는 결과: ${has.join(', ') || '없음'}`);
    lines.push(`- 이 장을 다룬 수업: ${[...wb.processed.chapters[c]!.lectures].sort().join(', ') || '아직 없음'}`);
    for (const line of (r['뼈대.md'] ?? '').split('\n')) {
      if (line.startsWith('#')) lines.push(`  ${line}`);
      else if (line.startsWith('▸ ')) lines[lines.length - 1] += ` · ${line.split(/\s+/)[1]}`;
    }
    lines.push('');
  }
  lines.push(`## 새 수업 (아직 어느 장에도 안 붙음): ${newLectures(wb.processed, lectures).join(', ') || '없음'}`);
  return lines.join('\n') + '\n';
}

export function buildGenZip(input: GenInput): GenZip | null {
  const { subject, wb, materials, lectures, pageTexts } = input;
  const p = wb.processed;
  const plan = genPlan(wb, lectures);
  const chapters = Object.keys(plan).sort(byChapter);
  if (!chapters.length) return null;
  const fresh = newLectures(p, lectures);
  const files: Record<string, string> = { '지금까지.md': statusMd(subject, wb, lectures) };
  const pdfs: PdfRequest[] = [];
  const guides = new Set<Step>();
  for (const need of Object.values(plan)) for (const s of need) if (s === '보정') { guides.add('펫쌤'); guides.add('강조'); } else guides.add(s);
  for (const g of [...guides].sort()) files[`지시서/${g}.md`] = GUIDES[g];
  for (const d of fresh) files[`수업/전사본_${d}.txt`] = lectureText(lectures, d);

  const table: string[] = [];
  for (const c of chapters) {
    const need = plan[c]!;
    const ch = p.chapters[c]!;
    const r = wb.results[c] ?? {};
    const outs: string[] = [];
    const body = [`# ${subject} ${c} — 할 일 (위에서부터 차례로)`, ''];
    const num = () => body.filter((b) => /^\d/.test(b)).length + 1;
    if (need.includes('뼈대')) {
      const mats = chapterMats(p, ch, materials);
      const text: string[] = [];
      for (const { short, m, offset } of mats) {
        const rng = ch.ranges[short]!;
        for (let b = rng.from; b <= rng.through; b++) {
          const t = m ? (pageTexts[m.id]?.[b + offset] ?? '').trim() : '';
          text.push(`## ${short} ${b}\n\n${t || '(글자 없음 — 그림만 있는 쪽)'}\n`);
        }
        // 글자 PDF 슬라이드는 원본 쪽도 함께 (그림·표·코드 화면은 PDF 쪽을 직접 본다)
        if (m && m.kind !== 'textbook' && /\.pdf$/i.test(m.name) && !isScanned(m)) pdfs.push({ path: `${c}/${short}.pdf`, materialId: m.id, from: rng.from, through: rng.through });
      }
      files[`${c}/자료글.md`] = `# ${subject} ${c} 자료 쪽별 글\n\n${text.join('\n')}`;
      const figs = chapterFigures(p, c, materials);
      files[`${c}/그림목록.md`] = `# 쓸 수 있는 그림\n\n그 그림·표·코드 화면이 개념 이해에 필요할 때만 항목 끝에 \`![설명](fig:키)\`로 넣는다. 여기 없는 키는 쓰지 않는다.\n\n${figs.map((f) => `- \`fig:${f.key}\` — ${f.label}`).join('\n') || '(없음)'}\n`;
      // 강의노트(md·글자 PDF가 아닌 노트)·사진 글: 목차의 뼈대
      const note = ch.noteId ? materials.find((m) => m.id === ch.noteId) : undefined;
      const noteText = note && !mats.some((x) => x.m?.id === note.id) ? Object.entries(pageTexts[note.id] ?? {}).sort(([a], [b]) => Number(a) - Number(b)).map(([, t]) => t).join('\n\n').trim() : '';
      if (noteText) files[`${c}/강의노트.md`] = noteText + '\n';
      const extras = (ch.extraIds ?? []).map((id) => {
        const m = materials.find((x) => x.id === id);
        const t = Object.values(p.pageText[id] ?? {}).join('\n\n').trim();
        return t ? `## ${m?.name ?? id}\n\n${t}\n` : '';
      }).filter(Boolean);
      if (extras.length) files[`${c}/사진글.md`] = `# ${c} 슬라이드·필기 사진에서 읽은 글\n\n${extras.join('\n')}`;
      const ranges = Object.entries(ch.ranges).map(([s, x]) => `${s} ${x.from}-${x.through}`).join(', ');
      body.push(`${num()}. ` + TASK_TEXT.뼈대
        .replace('{sources}', mats.map((x) => `\`${x.short}\``).join(', '))
        .replace('{ranges}', ranges)
        .replace('{notes}', `${noteText ? ', 강의노트 `강의노트.md`(목차 순서는 이것)' : ''}${extras.length ? ', 사진 글 `사진글.md`' : ''}${pdfs.some((x) => x.path.startsWith(`${c}/`)) ? ', 원본 PDF(그림·코드 화면은 직접 본다)' : ''}`));
      if (ch.skip?.length) body.push(`   - 강의노트의 이 묶음은 뼈대로 옮기지 않는다: ${ch.skip.map((s) => `"${s}"`).join(', ')}`);
      outs.push('뼈대.md');
    } else {
      files[`${c}/뼈대.md`] = r['뼈대.md']!;
      body.push('- `뼈대.md`는 이미 있다. **고치지 않는다.** 아래 결과의 항목 키는 이 뼈대에 있는 것만 쓴다.');
    }
    for (const s of ['펫쌤', '강조', '문제', '보정'] as const) {
      if (!need.includes(s)) continue;
      body.push(`${num()}. ${TASK_TEXT[s]}`);
      outs.push(...({ 펫쌤: PETS, 강조: ['강조.md'], 문제: ['문제.md'], 보정: ['(바뀐 경우만) 펫쌤 세 쌤·강조.md'] } as const)[s]);
    }
    if (need.includes('뼈대') && need.length > 1) body.push('- 뼈대를 먼저 끝내고, 이어지는 결과는 **방금 만든 뼈대**의 항목 키로 만든다.');
    for (const d of [...ch.lectures].sort()) files[`${c}/전사본_${d}.txt`] = lectureText(lectures, d);
    if (ch.lectures.length || fresh.length) body.push(`- 수업 전사본: 이 폴더의 \`전사본_*.txt\`${fresh.length ? ' + 맨 위 `수업/`의 새 수업(이 장을 다뤘는지 먼저 판단)' : ''}. 다른 장 수업이 섞여 있을 수 있다.`);
    else body.push('- 이 장은 수업 녹음이 아직 없다. 펫쌤 설명은 자료로 쓰고 날짜를 달지 않는다. 강조는 만들지 않는다.');
    if (need.includes('보정')) for (const f of [...PETS, '강조.md']) if (r[f]) files[`${c}/지금/${f}`] = r[f]!;
    if (need.includes('문제') && p.exercises[c]) files[`${c}/연습문제.md`] = `# ${c} 기출·연습문제 (출제 경향 참고)\n\n${p.exercises[c]}\n`;
    files[`${c}/README.md`] = body.join('\n') + '\n';
    table.push(`| ${c} | ${outs.join(', ')} |`);
  }
  const firstOut = table[0]!.split('|')[2]!.trim().split(',')[0]!.trim();
  files['README.md'] = `# 이 zip을 받은 AI(${GEN_AI.name})에게 — 이 파일이 지시의 전부입니다

사람은 이 zip만 올리고 아무 말도 하지 않습니다. 묻거나 요약하지 말고, 이 파일대로 바로 끝까지 만들어 주세요.

## 무엇을: ${subject} — 지금 필요한 것만
1. \`지금까지.md\`를 먼저 읽습니다. 이미 된 것은 다시 만들지 않고, 있는 항목 키를 바꾸지 않습니다.
2. 아래 표의 장 폴더를 앞 장부터 열고, 그 폴더의 \`README.md\`에 적힌 할 일을 위에서부터 차례로 합니다. 지시서는 \`지시서/\`에 있습니다.
3. 장끼리 자료를 섞지 않습니다. 새 수업 전사본(\`수업/\`)은 여러 장에 걸칠 수 있습니다.

| 장 | 돌려줄 파일 |
|---|---|
${table.join('\n')}

## 돌려주는 방법 — 반드시 zip 파일 하나
- 결과는 **\`받은것.zip\` 파일 하나**로 돌려줍니다. 사람은 이 zip을 내려받아 그대로 넣습니다.
- zip 안 구조: \`받은것/<장>/<파일>\` (예: \`받은것/${chapters[0]}/${firstOut}\`). 파일 이름·구조를 바꾸지 않습니다.
- 채팅에 결과 본문을 쓰지 않습니다. 직접 zip을 만들 수 없으면 코드 실행 기능으로 파일을 쓰고 zip으로 묶습니다. 길어서 한 번에 못 끝내면 끝낸 장까지 zip으로 주고 남은 장을 말합니다.
- 마지막 답은 zip 다운로드 링크와 장마다 무엇을 몇 개 만들었는지 한두 줄뿐입니다.
`;
  return { plan, files, pdfs, newLectures: fresh, guides: [...guides].sort().map((g) => `${g} 판 ${guideVersion(GUIDES[g])}`).join(', ') };
}

/** zip 안 파일 순서: README → 지금까지 → 장 폴더(그 안에서 README 먼저) (make_zip과 같다 — AI가 열면 README가 먼저 보이게) */
export function zipOrder(a: string, b: string): number {
  const key = (n: string) => [n !== 'README.md', n !== '지금까지.md', n.split('/')[0]!, !n.endsWith('/README.md'), n] as const;
  const ka = key(a);
  const kb = key(b);
  for (let i = 0; i < ka.length; i++) {
    if (ka[i] === kb[i]) continue;
    return typeof ka[i] === 'boolean' ? (ka[i] ? 1 : -1) : String(ka[i]).localeCompare(String(kb[i]));
  }
  return 0;
}
