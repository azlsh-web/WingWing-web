/**
 * 🪄 마술봉 작업대 — 과목마다 서버 magic_workbench.data 한 덩어리(로컬 도구의 과목/<과목>/Work/와 같은 역할).
 *   processed = 가공 데이터: 모든 과목이 같은 모양. ③ 생성 zip은 이것과 자료(materials)·수업 기록만 읽는다
 *   results   = 장마다 쓰기로 한 결과 파일(뼈대·펫쌤 세 쌤·강조·문제) — 반영한 그대로
 *   runs      = 맡긴 기록(무엇을 언제 어느 AI에, 결과는 어땠나) — 판끼리 견준다
 * 원본 파일은 materials, 자른 그림은 assets에 있다. 여기엔 id·키만 둔다.
 */
import type { Id, PetVoice } from '../../../types/schema';
import type { Task } from './todo';
import type { LearningPlan } from './generation';

/** 책 쪽 범위 (출처 {교재 140}와 같은 숫자 = 책에 찍힌 쪽. PDF 쪽 = 책 쪽 + pageOffset) */
export type PageRange = { from: number; through: number };

export type ProcMaterial = {
  materialId: Id;
  /** 결과 파일의 출처 이름 ({교재 140}). 과목 안에서 겹치지 않는다 */
  short: string;
  pageOffset?: number;
};

export type ProcChapter = {
  /** "7장" — 결과 폴더 이름이자 반영 요청 id(wf:7장:…)의 열쇠 */
  key: string;
  title: string;
  /** 자료 짧은 이름 → 이 장의 책 쪽 범위 */
  ranges: Record<string, PageRange>;
  /** 이 장의 강의노트(md·글자 PDF) — 뼈대의 목차 순서 */
  noteId?: Id;
  /** 뼈대로 옮기지 않는 노트 묶음 제목(연습문제 등) — 검사기가 빠짐으로 보지 않는다 */
  skip?: string[];
  /** 만들 장인가 (교재에 있어도 수업에서 안 다룬 장은 끈다) */
  make: boolean;
  /** 이 장을 다룬 수업 날짜 (결과에 붙은 날짜로 ④에서 잇는다) */
  lectures: string[];
  /** 이 장에 딸린 사진·기타 자료(② 쪽 읽기에서 ChatGPT가 이 장으로 정함) — 쪽 글을 강의노트 옆에 함께 보낸다 */
  extraIds?: Id[];
};

/** 쓸 수 있는 그림 하나 = fig:키. 슬라이드 쪽 그림은 반영할 때 쪽을 그려 올리고, 스캔 그림은 ② 결과를 받을 때 잘라 올린다 */
export type ProcFigure = {
  key: string;
  chapter: string;
  material: string;
  /** PDF 쪽 */
  pdfPage: number;
  /** 쪽 안 위치 0~1000 [왼, 위, 오른, 아래]. 없으면 쪽 전체 */
  box?: [number, number, number, number];
  caption: string;
  /** v3: 그림에 보이는 것을 글로 (만드는 AI는 그림 대신 이것을 읽는다) */
  content?: string;
  /** 올린 그림 (assets.id). 없으면 아직 안 올림 */
  assetId?: Id;
};

export type Processed = {
  /** 제한한 장만 수업을 보정했을 때 다른 장의 수업까지 완료 처리하지 않는다. */
  lectureScopes?: Record<string, string[]>;
  /** 자료 id → 짧은 이름·쪽 보정 */
  materials: Record<Id, ProcMaterial>;
  /** 장 키 → 장 (순서는 장 번호) */
  chapters: Record<string, ProcChapter>;
  /** 스캔 쪽 글: 자료 id → PDF 쪽 → 글 (글자 있는 PDF는 materials.pages를 그대로 쓴다) */
  pageText: Record<Id, Record<string, string>>;
  figures: ProcFigure[];
  /** 기출·장끝 문제 (장마다 연습문제.md로 문제 단계에 간다) */
  exercises: Record<string, string>;
  /** 장이 아닌 강의노트(강의 개요 등) */
  notChapters: Id[];
  /** ② 차례 읽기를 끝냈나 (교재가 있는 과목만 필요) */
  tocDone?: boolean;
  /** ② 쪽 읽기까지 끝낸 자료(스캔 PDF·사진·기출) */
  readIds: Id[];
  /** ③에 '새 수업'으로 보낸 뒤 결과를 받은 수업 날짜 — 어느 장도 안 다뤘어도 다시 보내지 않는다 */
  lecturesSeen?: string[];
  /** v3 가공을 끝낸 PDF 쪽: 자료 id → PDF 쪽들 (스캔은 쪽 글+그림, 글자 PDF는 그림만) */
  readPages?: Record<Id, number[]>;
  /** v3 가공에서 쪽마다 AI가 보이는 대로 적은 찍힌 쪽·장 (자료 id → PDF 쪽 → 값). 장·쪽 보정은 이것으로 늘 다시 계산 */
  pageInfo?: Record<Id, Record<string, { printed: string; ch: string; title: string }>>;
  /** 사이트가 직접 읽은 자료(글자 PDF·md·txt — AI 가공 없이, 2026-12-08 왕복 줄이기) */
  siteRead?: Id[];
  /** 글자는 있지만 사이트가 장을 못 찾아 AI 가공으로 보낼 자료 */
  aiRead?: Id[];
  /** 스캔 교재에서 이번에 만들 장의 PDF 쪽 범위 — 교재 전체를 미리 가공하지 않고 이 쪽만 가공한다 (자료 id → 범위들) */
  wantPages?: Record<Id, PageRange[]>;
};

/**
 * v3: 지금 AI에 맡겨 둔 zip (결과를 반영하면 지운다). 화면은 이것으로 "zip을 받았어요"를 보이고,
 * 결과는 다시 계산한 할 일이 아니라 **보낸 그대로의 일(task)**과 견준다 — 그 사이 파일을 더 넣어도 섞이지 않게.
 */
/** batch = 가공 zip이 여러 개일 때 몇 번째/모두 몇 개 (화면에 1/2로 보인다) */
export type Sent = { n: number; at: string; kind: '가공' | '만들기'; task: Task; batch?: { k: number; of: number } };

export type Run = {
  review?: string[];
  n: number;
  at: string;
  /** 가공-차례 · 가공-쪽 · 생성 */
  kind: '가공-차례' | '가공-쪽' | '생성' | '가공' | '만들기';
  ai: 'ChatGPT' | 'Gemini';
  chapters: string[];
  /** 지시서 판 ("뼈대 판 2, 펫쌤 판 3") */
  guides: string;
  /** 무엇을 시켰나 (장: 뼈대·펫쌤…) */
  plan: string;
  /** 받은 결과 — 검사 통과·오류 수·반영 여부 */
  result?: string;
  /** 생성: 장마다 시킨 일 · 새 수업으로 보낸 날짜 (결과를 받을 때 견준다) */
  expect?: Record<string, string[]>;
  lectures?: string[];
};

/** keys = 개념 박스 항목 키 → 반영한 블록 id (수업 블록을 그 항목 아래에 붙일 때 쓴다) */
export type Applied = { jobId: Id; at: string; keys?: Record<string, Id> };

/** v3 수업 블록 하나 (만들기 결과 수업/<날짜>/수업_<쌤>.md의 ▸ 블록). 원본은 작업대에 보관 — 장을 다시 반영하면 이것으로 다시 붙인다 */
export type LectureNote = { chapter: string; key: string; star: boolean; voice: PetVoice; markdown: string };

export type Workbench = {
  learning?: LearningPlan;
  processed: Processed;
  results: Record<string, Record<string, string>>;
  runs: Run[];
  applied: Record<string, Applied>;
  sent?: Sent;
  /** v3 수업 블록: 수업 날짜 → 받은 블록 (세 쌤 모두) */
  lectureNotes?: Record<string, LectureNote[]>;
};

export const emptyProcessed = (): Processed => ({ materials: {}, chapters: {}, pageText: {}, figures: [], exercises: {}, notChapters: [], readIds: [] });

/** 서버에서 받은 JSON(모양을 믿지 않는다) → 작업대. 모르는 칸은 버리지 않고 빈 값으로 채운다 */
export function readWorkbench(data: Record<string, unknown>): Workbench {
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const p = obj(data.processed);
  const base = emptyProcessed();
  return {
    processed: {
      materials: obj(p.materials) as Processed['materials'],
      chapters: obj(p.chapters) as Processed['chapters'],
      pageText: obj(p.pageText) as Processed['pageText'],
      figures: Array.isArray(p.figures) ? (p.figures as ProcFigure[]) : base.figures,
      exercises: obj(p.exercises) as Processed['exercises'],
      notChapters: Array.isArray(p.notChapters) ? (p.notChapters as Id[]) : [],
      readIds: Array.isArray(p.readIds) ? (p.readIds as Id[]) : [],
      ...(Array.isArray(p.lecturesSeen) ? { lecturesSeen: p.lecturesSeen as string[] } : {}),
      ...(Object.keys(obj(p.lectureScopes)).length ? { lectureScopes: obj(p.lectureScopes) as Record<string, string[]> } : {}),
      ...(p.tocDone === true ? { tocDone: true } : {}),
      ...(Object.keys(obj(p.readPages)).length ? { readPages: obj(p.readPages) as Record<Id, number[]> } : {}),
      ...(Object.keys(obj(p.pageInfo)).length ? { pageInfo: obj(p.pageInfo) as NonNullable<Processed['pageInfo']> } : {}),
      ...(Array.isArray(p.siteRead) ? { siteRead: p.siteRead as Id[] } : {}),
      ...(Array.isArray(p.aiRead) ? { aiRead: p.aiRead as Id[] } : {}),
      ...(Object.keys(obj(p.wantPages)).length ? { wantPages: obj(p.wantPages) as Record<Id, PageRange[]> } : {}),
    },
    results: obj(data.results) as Workbench['results'],
    runs: Array.isArray(data.runs) ? (data.runs as Run[]) : [],
    applied: obj(data.applied) as Workbench['applied'],
    ...(data.learning && typeof data.learning === 'object' ? { learning: {
      ...(Array.isArray(obj(data.learning).chapters) ? { chapters: (obj(data.learning).chapters as unknown[]).filter((c): c is string => typeof c === 'string') } : {}),
      includeLectures: obj(data.learning).includeLectures === true,
      feedback: typeof obj(data.learning).feedback === 'string' ? obj(data.learning).feedback as string : '',
      pending: Object.fromEntries(Object.entries(obj(obj(data.learning).pending)).map(([c, parts]) => [c, Array.isArray(parts) ? parts.filter((p): p is '개념' | '설명' | '문제' => p === '개념' || p === '설명' || p === '문제') : []])),
    } } : {}),
    // 옛 모양(일 없이 번호만)의 맡김은 버린다 — 그 결과는 견줄 기준이 없다
    ...(data.sent && typeof data.sent === 'object' && 'task' in data.sent ? { sent: data.sent as Sent } : {}),
    ...(Object.keys(obj(data.lectureNotes)).length ? { lectureNotes: obj(data.lectureNotes) as Workbench['lectureNotes'] } : {}),
  };
}

/** "12장" → 12 (장 순서) */
export const chapterNum = (key: string) => Number(/^(\d+)/.exec(key)?.[1] ?? Number.NaN);
export const byChapter = (a: string, b: string) => (chapterNum(a) || 999) - (chapterNum(b) || 999) || a.localeCompare(b);

/** 같은 장의 반영 요청 id 머리 (서버 CLI npm run workflow -- apply와 같다 — 앞 반영을 찾아 되돌린다) */
export const requestPrefix = (chapter: string) => `wf:${chapter}:`;

/** 다음 맡김 번호 */
export const nextRun = (wb: Workbench) => Math.max(0, ...wb.runs.map((r) => r.n)) + 1;

/**
 * 자료 하나를 지웠을 때 작업대에서 그 자료를 뺀다 — 남겨 두면 다음 zip이 없는 자료의 쪽을 찾다 멈춘다.
 * 이미 반영한 내용·올린 그림은 그대로 두고, 아직 안 올린 그 자료의 그림 자리만 뺀다.
 */
export function dropMaterial(wb: Workbench, materialId: Id): Workbench {
  const p = wb.processed;
  const short = p.materials[materialId]?.short;
  const omit = <T,>(rec: Record<string, T> | undefined) => rec && Object.fromEntries(Object.entries(rec).filter(([k]) => k !== materialId));
  const chapters = Object.fromEntries(Object.entries(p.chapters).map(([k, c]) => {
    const { noteId, ...rest } = c;
    const ranges = Object.fromEntries(Object.entries(c.ranges).filter(([s]) => s !== short));
    const extraIds = c.extraIds?.filter((x) => x !== materialId);
    return [k, { ...rest, ranges, ...(noteId && noteId !== materialId ? { noteId } : {}), ...(extraIds ? { extraIds } : {}) }];
  }));
  const readPages = omit(p.readPages);
  const pageInfo = omit(p.pageInfo);
  const wantPages = omit(p.wantPages);
  return {
    ...wb,
    processed: {
      ...p,
      materials: omit(p.materials)!,
      pageText: omit(p.pageText)!,
      chapters,
      figures: p.figures.filter((f) => f.assetId || f.material !== short),
      notChapters: p.notChapters.filter((x) => x !== materialId),
      readIds: p.readIds.filter((x) => x !== materialId),
      ...(readPages ? { readPages } : {}),
      ...(pageInfo ? { pageInfo } : {}),
      ...(wantPages ? { wantPages } : {}),
      ...(p.siteRead ? { siteRead: p.siteRead.filter((x) => x !== materialId) } : {}),
      ...(p.aiRead ? { aiRead: p.aiRead.filter((x) => x !== materialId) } : {}),
    },
  };
}
