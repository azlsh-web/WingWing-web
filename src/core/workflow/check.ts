/**
 * 검사기: 결과 파일 셋이 반영해도 되는지 본다. errors가 하나라도 있으면 반영하지 않는다.
 * 빠짐없이 규칙(단원마다 브릿지, 항목마다 풀어 설명, 항목마다 OX·3지·5지)은 오류다 — 생명과학 7·8장에서
 * 경고로 두었다가 빠진 채 반영돼 다시 만든 일이 있었다(docs/WORKFLOW.md "교훈").
 * warnings는 반영은 되지만 사람이 볼 것(출처 쪽 없음 등). 실행 기록에 그대로 남긴다.
 */
import { isDroppedUnit } from '../tree';
import { hasExamExclusion, isWholeItemExcluded } from '../learningFlags';
import { EMPHASIS_FILE, PET_FILES, allItems, sameLabel, type WfHeading, type WfOutline, type WfProblem, type WfQuiz, type WfSource, type WfSupplement } from './format';

export type WfConfig = {
  /** 이 장에서 쓸 수 있는 자료(짧은 이름)와 쪽 범위 */
  materials: Record<string, { from: number; through: number }>;
  /** 쓸 수 있는 그림 키 (fig:키) */
  figures: string[];
  /** 전사본이 있는 수업 날짜 */
  lectureDates: string[];
  /** 강의노트의 묶음 줄(noteOutline). 있으면 하나라도 뼈대에 없을 때 오류 — 노트의 맥락이 끊기지 않게 */
  outline?: WfOutline[];
  /** 슬라이드 PDF 자료 → 내용 있는(글자가 있는) 쪽. 어느 항목·제목의 출처에도 없는 쪽은 경고 — 2026-11-16 v2 1회차에서 슬라이드 한 장이 통째로 빠졌다 */
  slidePages?: Record<string, number[]>;
};

export type WfParsed = {
  chapters: WfHeading[];
  supplements: WfSupplement[];
  quizzes: WfQuiz[];
  problems: WfProblem[];
};

export type WfReport = {
  errors: WfProblem[];
  warnings: WfProblem[];
  stats: { units: number; items: number; supplements: number; lectureNotes: number; byVoice: Record<string, number>; quizzes: number; covered: number; byFormat: Record<string, number>; coveredByFormat: Record<string, number> };
};

const CHOICES: Record<WfQuiz['format'], number> = { ox: 2, mc3: 3, mc5: 5 };
const FIG = /\]\(fig:([^)\s]+)\)/g;
/** fig:가 아닌 그림 주소 (https:// · data: 등). 화면도 그리지 않지만, 받는 단계에서 알려 고치게 한다 */
const OUTSIDE_FIG = /!\[[^\]]*\]\((?!fig:)([^)\s]+)[^)]*\)/g;

export function checkResult(r: WfParsed, cfg: WfConfig): WfReport {
  const errors: WfProblem[] = [...r.problems];
  const warnings: WfProblem[] = [];
  const err = (file: string, line: number, message: string) => errors.push({ file, line, message });
  const warn = (file: string, line: number, message: string) => warnings.push({ file, line, message });

  const checkSources = (file: string, line: number, sources: WfSource[]) => {
    for (const s of sources) {
      const m = cfg.materials[s.material];
      if (!m) err(file, line, `모르는 자료 "${s.material}" (쓸 수 있는 것: ${Object.keys(cfg.materials).join(', ')})`);
      else if (s.from < m.from || (s.through ?? s.from) > m.through || (s.through ?? s.from) < s.from)
        err(file, line, `${s.material} ${s.from}${s.through ? '-' + s.through : ''}쪽은 범위(${m.from}-${m.through}) 밖이에요`);
    }
  };
  const checkFigures = (file: string, line: number, md: string) => {
    for (const m of md.matchAll(FIG)) if (!cfg.figures.includes(m[1]!)) err(file, line, `없는 그림 fig:${m[1]}`);
    for (const m of md.matchAll(OUTSIDE_FIG)) err(file, line, `바깥 그림 주소는 쓸 수 없어요 (fig:이름만): ${m[1]!.slice(0, 60)}`);
  };

  // 뼈대
  if (r.chapters.length === 0) err('뼈대.md', 1, '장(#)이 없어요');
  let units = 0;
  const walk = (h: WfHeading) => {
    checkSources('뼈대.md', h.line, h.sources);
    if (h.items.length && h.children.length) err('뼈대.md', h.line, `"${h.label}"에 항목과 하위 제목이 함께 있어요 — 항목은 맨 아래 제목에만`);
    if (!h.items.length && !h.children.length) err('뼈대.md', h.line, `"${h.label}"이 비었어요`);
    if (h.items.length) units++;
    h.children.forEach(walk);
  };
  r.chapters.forEach((c) => {
    if (!c.sources.length) warn('뼈대.md', c.line, `장 "${c.label}"에 원본 범위가 없어요`);
    walk(c);
  });

  const items = allItems(r.chapters);
  const excluded = new Set(items.filter(({ item }) => isWholeItemExcluded(item.markdown)).map(({ item }) => item.key));
  const markDropped = (heading: WfHeading, inherited: boolean) => {
    const dropped = inherited || isDroppedUnit(heading);
    if (dropped) heading.items.forEach(({ key }) => excluded.add(key));
    heading.children.forEach((child) => markDropped(child, dropped));
  };
  r.chapters.forEach((chapter) => markDropped(chapter, false));

  // 2026-11-14 교훈: 노트의 소주제 문장(> …)을 담을 자리가 없어 빠지거나 항목 첫 줄에 섞였다 → 묶음이 하나라도 빠지면 반영을 막는다
  if (cfg.outline?.length) {
    const headings: string[] = [];
    const collect = (h: WfHeading) => { headings.push(h.label); h.children.forEach(collect); };
    r.chapters.forEach((c) => c.children.forEach(collect));
    const groups = items.flatMap(({ item }) => (item.group ? [item.group] : []));
    for (const o of cfg.outline) {
      const found = (o.kind === 'heading' ? headings : groups).some((l) => sameLabel(l, o.label));
      if (!found) err('뼈대.md', 0, `강의노트 ${o.line}째 줄의 ${o.kind === 'heading' ? '제목' : '소주제(> 줄)'} "${o.label}"이 뼈대에 없어요 (일부러 뺀 거면 과목.json notes.skip에 적어요)`);
    }
  }
  const keys = new Set<string>();
  for (const { item } of items) {
    if (keys.has(item.key)) err('뼈대.md', item.line, `항목 키 ${item.key}가 겹쳐요`);
    keys.add(item.key);
    if (!item.markdown) err('뼈대.md', item.line, `항목 ${item.key}의 본문이 비었어요`);
    if (!item.sources.length) warn('뼈대.md', item.line, `항목 ${item.key}에 출처 쪽이 없어요`);
    checkSources('뼈대.md', item.line, item.sources);
    checkFigures('뼈대.md', item.line, item.markdown);
  }

  // 펫쌤 설명 = 듣기 설명: 단원마다 브릿지 하나, 항목마다 풀어 설명(AI 기본, 전사본이 있으면 날짜를 달고 보정), 강조는 수업 날짜 필수
  const unitOf = new Map(items.map(({ item, unit }) => [item.key, unit]));
  // 쌤(목소리)마다 따로: 단원마다 브릿지 하나, 항목마다 설명 하나. 수업 강조는 강조.md 하나로 세 쌤 공통
  const bridgedBy = new Map<string, Map<WfHeading, number>>();
  const explainedBy = new Map<string, Set<string>>();
  for (const s of r.supplements) {
    const file = s.file;
    if (!keys.has(s.anchor)) err(file, s.line, `없는 항목 ${s.anchor}에 붙였어요`);
    if (s.lectureDate && !cfg.lectureDates.includes(s.lectureDate)) err(file, s.line, `전사본이 없는 날짜 ${s.lectureDate}`);
    if (s.style === 'emphasis' && !s.lectureDate) err(file, s.line, '강조에는 수업 날짜가 있어야 해요');
    const unit = unitOf.get(s.anchor);
    const v = s.voice ?? '';
    if (s.voice && s.style === 'emphasis') err(file, s.line, `수업 강조는 ${EMPHASIS_FILE}에만 둬요`);
    if (file === EMPHASIS_FILE && s.style !== 'emphasis') err(file, s.line, `${EMPHASIS_FILE}에는 강조만 둬요 (브릿지·설명은 쌤마다 파일)`);
    if (!s.markdown) err(file, s.line, '본문이 비었어요');
    checkFigures(file, s.line, s.markdown);
    if (s.style === 'emphasis') continue;
    const bridged = bridgedBy.get(v) ?? new Map<WfHeading, number>();
    bridgedBy.set(v, bridged);
    if (s.style === 'bridge' && unit) {
      if (bridged.has(unit)) err(file, s.line, `"${unit.label}"에 브릿지가 둘이에요 (${bridged.get(unit)}째 줄)`);
      else bridged.set(unit, s.line);
    }
    if (s.style === 'explain') { const set = explainedBy.get(v) ?? new Set<string>(); set.add(s.anchor); explainedBy.set(v, set); }
  }

  // 문제
  const covered = new Set<string>();
  const coveredBy: Record<string, Set<string>> = { ox: new Set(), mc3: new Set(), mc5: new Set() };
  const byFormat: Record<string, number> = {};
  for (const q of r.quizzes) {
    if (hasExamExclusion(q.question) || q.keys.some((key) => excluded.has(key))) {
      err('문제.md', q.line, '시험 제외 범위를 묻는 문제는 빼 주세요.');
      continue;
    }
    byFormat[q.format] = (byFormat[q.format] ?? 0) + 1;
    if (!q.keys.length) err('문제.md', q.line, '묻는 항목 키가 없어요');
    q.keys.forEach((k) => (keys.has(k) ? (covered.add(k), coveredBy[q.format]!.add(k)) : err('문제.md', q.line, `없는 항목 ${k}`)));
    if (!q.question) err('문제.md', q.line, '지문이 비었어요');
    if (q.choices.length !== CHOICES[q.format]) err('문제.md', q.line, `${q.format}는 선지가 ${CHOICES[q.format]}개여야 해요 (지금 ${q.choices.length}개)`);
    if (q.choices.filter((c) => c.answer).length !== 1) err('문제.md', q.line, '정답 [x]가 정확히 하나여야 해요');
    if (q.format === 'ox' && q.choices.map((c) => c.text).join() !== 'O,X') err('문제.md', q.line, 'ox 선지는 O, X 순서여야 해요');
    q.choices.forEach((c, i) => {
      if (!c.explanation) err('문제.md', q.line, `${i + 1}번 선지의 해설이 비었어요`);
      // 한 마디 해설은 공부에 도움이 안 된다는 피드백(2026-11-23) — 막지는 않고 사람이 보게 한다
      else if (c.explanation.length < 25) warn('문제.md', q.line, `${i + 1}번 선지의 해설이 너무 짧아요 (${c.explanation.length}자) — 왜 그런지 근거를 적어 주세요`);
      // 오답 해설이 정답을 알려 주거나 "맞아요"로 시작하면 스포 — 9장 손질에서 나온 규칙(2026-11-23)
      if (!c.answer && /^맞아요|정답은|정답이에요|옳은 (설명|가정|말)이에요\.?$/.test(c.explanation.trim())) warn('문제.md', q.line, `${i + 1}번 오답 선지의 해설이 정답을 알려 주거나 한 마디예요 — 이 선지가 실제로 무엇인지를 써 주세요`);
      // 정답 해설이 "맞아요." 하나로 끝나면 왜 맞는지 모른다
      if (c.answer && /^맞아요\.?$/.test(c.explanation.trim())) warn('문제.md', q.line, `${i + 1}번 정답 선지의 해설이 "맞아요" 뿐이에요 — 왜 맞는지 근거를 써 주세요`);
      if (c.review && !keys.has(c.review)) err('문제.md', q.line, `${i + 1}번 선지의 다시 볼 항목 ${c.review}가 없어요`);
    });
    if (q.format === 'mc5' && !q.explanation) warn('문제.md', q.line, '5지에는 전체 해설(해설:)이 있어야 해요 — 정답 근거와 선지를 가르는 기준을 써 주세요');
    checkFigures('문제.md', q.line, q.question);
  }
  // 쌤이 하나라도 있으면 세 쌤 다 있어야 한다 — 누구를 골라도 모든 항목을 공부할 수 있게
  const voices = new Set<string>(r.supplements.filter((x) => x.style !== 'emphasis').map((x) => x.voice ?? ''));
  if ([...voices].some(Boolean)) for (const v of Object.keys(PET_FILES)) voices.add(v);
  for (const v of voices) {
    const file = v ? PET_FILES[v as keyof typeof PET_FILES] : '펫쌤.md';
    const bridged = bridgedBy.get(v) ?? new Map();
    const explained = explainedBy.get(v) ?? new Set<string>();
    for (const u of new Set(items.map((x) => x.unit))) if (!bridged.has(u)) err(file, u.line, `"${u.label}"에 브릿지가 없어요`);
    for (const { item } of items) if (!explained.has(item.key)) err(file, item.line, `항목 ${item.key}에 풀어 설명이 없어요`);
  }
  // 세 쌤은 따로 써야 한다 — 2026-11-14 교훈: 원고 하나를 말끝만 바꿔 찍어 내 다정쌤 문장의 90%가 딱쌤과 같았다
  // 말끝(예요↔야)만 바꾼 문장도 같게 본다: 띄어쓰기·문장부호를 빼고 앞 14글자로 견준다
  const sentences = (md: string) => md.split(/(?<=[.?!])\s+/).map((x) => x.replace(/[\s.?!,]/g, '')).filter((x) => x.length >= 18).map((x) => x.slice(0, 14));
  const byKey = (v: string) => new Map(r.supplements.filter((x) => x.voice === v && x.style !== 'emphasis').map((x) => [`${x.style}:${x.anchor}`, sentences(x.markdown)]));
  const petVoices = Object.keys(PET_FILES).filter((v) => voices.has(v));
  for (const [i, a] of petVoices.entries()) {
    for (const b of petVoices.slice(i + 1)) {
      const sa = byKey(a);
      const sb = byKey(b);
      let total = 0;
      let same = 0;
      for (const [k, list] of sa) { const other = new Set(sb.get(k) ?? []); total += list.length; same += list.filter((x) => other.has(x)).length; }
      const share = total ? same / total : 0;
      // 40%: 지시서 샘플처럼 첫 소개 문장 하나쯤 같은 건 괜찮다(샘플 딱·다정 33%), 원고 하나를 바꿔 쓴 것(90%)은 막는다
      if (share > 0.4) err(PET_FILES[b as keyof typeof PET_FILES], 0, `${PET_FILES[a as keyof typeof PET_FILES]}와 같은 문장이 ${Math.round(share * 100)}%예요 — 쌤마다 따로 처음부터 써야 해요`);
    }
  }
  if (cfg.slidePages) {
    const cited = new Map<string, Set<number>>();
    const cite = (src: WfSource[]) => src.forEach((x) => { const set = cited.get(x.material) ?? new Set<number>(); for (let p = x.from; p <= (x.through ?? x.from); p++) set.add(p); cited.set(x.material, set); });
    const walkSrc = (h: WfHeading) => { cite(h.sources); h.items.forEach((i) => cite(i.sources)); h.children.forEach(walkSrc); };
    // 장 제목의 출처는 장 전체 범위라 세지 않는다 — 그 아래 제목·항목만
    r.chapters.forEach((c) => { c.items.forEach((i) => cite(i.sources)); c.children.forEach(walkSrc); });
    for (const [m, pages] of Object.entries(cfg.slidePages)) {
      const left = pages.filter((p) => !cited.get(m)?.has(p));
      if (left.length) warn('뼈대.md', 0, `${m} ${left.join(', ')}쪽이 어느 항목의 출처에도 없어요 — 빠진 슬라이드가 아닌지 보세요`);
    }
  }

  for (const { item } of items) {
    if (excluded.has(item.key)) continue;
    const missing = (['ox', 'mc3', 'mc5'] as const).filter((f) => !coveredBy[f]!.has(item.key));
    // 2026-11-13 교훈: 유형이 빠지면 ⚔️ 유형 고르기에서 그 항목이 안 나온다 → 반영을 막는다
    if (missing.length && r.quizzes.length) err('문제.md', item.line, `항목 ${item.key}에 ${missing.join('·')} 문제가 없어요`);
  }

  return {
    errors,
    warnings,
    stats: { units, items: items.length, supplements: r.supplements.length, lectureNotes: r.supplements.filter((x) => x.lectureDate).length, byVoice: Object.fromEntries(Object.keys(PET_FILES).map((v) => [v, r.supplements.filter((x) => x.voice === v).length])), quizzes: r.quizzes.length, covered: covered.size, byFormat, coveredByFormat: Object.fromEntries(Object.entries(coveredBy).map(([f, set]) => [f, set.size])) },
  };
}
