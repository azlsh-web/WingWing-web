/**
 * 🪄 v3 화면에 보일 요약 (순수 함수) — 사용자가 사이트를 믿지 않아도 확인할 수 있게(DECISIONS 2026-11-16):
 *   sendList:    zip 받기 전 "이번에 보내는 것" — 파일마다 몇 쪽, 장마다 어느 범위, 어느 수업
 *   readPreview: 가공 결과를 넣은 뒤 "받은 것" — 받은 쪽·그림, 장 나누기 결과, 빠진 쪽
 *   makePreview: 만들기 결과를 넣은 뒤 "받은 것" — 장마다 단원·개념·문제, 수업마다 블록·⭐
 */
import type { LectureSession, Material } from '../../../types/schema';
import type { MakeCheck } from './makeresult';
import { chapterSpan, makeGuideVersions } from './makezip';
import { NOT_CHAPTER, isPdf } from './process';
import { mergeRead, type ReadCheck } from './readresult';
import { READ_GUIDE } from './readzip';
import { SAMS, type Task } from './todo';
import { byChapter, type Processed } from './workbench';

export type Line = { what: string; detail: string };

const KIND: Record<Material['kind'], string> = { textbook: '교재', slides: '강의노트', 'past-exam': '기출', other: '기타' };
export const mmdd = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const span = (pages: number[]) => (pages.length === 1 ? `${pages[0]}쪽` : `${pages[0]}~${pages.at(-1)}쪽 (${pages.length}쪽)`);

export function sendList(task: Task, materials: Material[], p: Processed, lectures: LectureSession[]): { lines: Line[]; total: string } {
  if (task.kind === '가공') {
    const lines = task.asks.map((a) => {
      const m = materials.find((x) => x.id === a.materialId);
      return { what: `${KIND[m?.kind ?? 'other']} · ${m?.name ?? '?'}`, detail: a.pdfPages ? `${span(a.pdfPages)}${a.pdfPages.length < (m?.pageCount ?? 0) ? ` / 전체 ${m?.pageCount}쪽` : ''}` : '파일 하나' };
    });
    const pages = task.asks.reduce((n, a) => n + (a.pdfPages?.length ?? 0), 0);
    return { lines, total: `쪽 그림 ${pages}장${task.asks.some((a) => !a.pdfPages) ? ` · 파일 ${task.asks.filter((a) => !a.pdfPages).length}개` : ''} · 지시서 가공 판 ${READ_GUIDE.version}` };
  }
  const lines: Line[] = task.chapters.map((c) => {
    const figs = p.figures.filter((f) => f.chapter === c).length;
    return { what: `${c} ${p.chapters[c]?.title ?? ''} — ${(task.parts?.[c] ?? ['개념', '설명', '문제']).join('·')}`, detail: `${chapterSpan(p, c)}${figs ? ` · 그림 ${figs}개 · 그림목록과 확보된 원본` : ''}` };
  });
  for (const d of task.lectures) {
    const t = lectures.find((l) => l.date === d)?.transcriptText ?? '';
    lines.push({ what: `${mmdd(d)} 수업 전사본 — 수업 블록`, detail: `${t.length.toLocaleString()}자` });
  }
  if (task.made.length) lines.push({ what: '이미 만든 장의 개념 박스 — 수업 블록 붙일 자리', detail: task.made.join('·') });
  return { lines, total: `파일 ${task.files.length}개 · 지시서 ${makeGuideVersions()}` };
}

export type ReadPreview = {
  expected: number;
  pages: number;
  figures: number;
  problems: string[];
  /** 받은 것을 합친 뒤의 장 나누기 (이번에 받은 자료가 들어간 장만) */
  chapters: Line[];
  /** 장이 아닌 것으로 본 파일 (개요·소개) */
  notChapters: string[];
};

export function readPreview(got: ReadCheck, task: Extract<Task, { kind: '가공' }>, p: Processed, materials: Material[]): ReadPreview {
  const expected = task.asks.reduce((n, a) => n + (a.pdfPages?.length ?? 1), 0);
  const merged = mergeRead(p, got, materials).processed;
  const touched = new Set(got.pages.map((g) => merged.materials[g.materialId]?.short));
  const chapters = Object.keys(merged.chapters).sort(byChapter)
    .filter((c) => Object.keys(merged.chapters[c]!.ranges).some((s) => touched.has(s)))
    .map((c) => {
      const figs = merged.figures.filter((f) => f.chapter === c).length;
      return { what: `${c} ${merged.chapters[c]!.title}${p.chapters[c] ? '' : ' (새 장)'}`, detail: `${chapterSpan(merged, c)}${figs ? ` · 그림 ${figs}` : ''}` };
    });
  const notChapters = materials.filter((m) => got.pages.some((g) => g.materialId === m.id) && (merged.notChapters.includes(m.id) || NOT_CHAPTER.test(m.name)) && isPdf(m)).map((m) => m.name);
  return { expected, pages: got.pages.length, figures: got.figures.length, problems: got.problems, chapters, notChapters };
}

export type MakeRow = { what: string; ok: boolean; detail: string; errors: string[]; warnings: number };

export function makePreview(check: MakeCheck, p: Processed): MakeRow[] {
  const rows: MakeRow[] = check.chapters.map((r) => {
    const errors = [...r.missing.map((f) => `${f}이 안 왔어요`), ...(r.report?.errors ?? []).map((e) => `${e.file}${e.line ? `:${e.line}` : ''} ${e.message}`)];
    const s = r.report?.stats;
    return { what: `${r.chapter} ${p.chapters[r.chapter]?.title ?? ''}`, ok: !errors.length, detail: s ? `단원 ${s.units} · 개념 ${s.items} · 설명 쌤마다 ${Math.round(s.supplements / SAMS.length)} · 문제 ${s.quizzes}` : '', errors, warnings: r.report?.warnings.length ?? 0 };
  });
  for (const l of check.lectures) {
    const per = Math.round(l.blocks.length / SAMS.length);
    const stars = Math.round(l.blocks.filter((b) => b.star).length / SAMS.length);
    const where = [...new Set(l.blocks.map((b) => b.chapter))].sort(byChapter).join('·');
    rows.push({ what: `${mmdd(l.date)} 수업`, ok: !l.errors.length, detail: `개념 ${per}곳${stars ? ` · ⭐ ${stars}` : ''}${where ? ` · ${where}` : ''}`, errors: l.errors, warnings: 0 });
  }
  return rows;
}
