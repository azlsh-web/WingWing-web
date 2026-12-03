/** 전용 데이터 파일을 모두 모은다 (파일만 넣으면 된다 — README.md) */
import { isChapter, type FocusChapterSet } from '../chapter';
import type { FocusUnitData } from '../types';
import { conceptTitles } from './conceptTitles';

const files = import.meta.glob<Record<string, unknown>>(['./*.ts', './*.tsx', '!./index.ts', '!./*.test.*'], { eager: true });
const modules = Object.values(files);

/** 단원 모양: 기본 내보내기 */
export const focusData: FocusUnitData[] = modules.flatMap((m) => (m.default ?? []) as FocusUnitData | FocusUnitData[]);
/** 장 모양: ch7 · ch8 · ch9 · ch12 · ch13 */
export const focusChapters: FocusChapterSet[] = modules.flatMap((m) => Object.values(m)).filter(isChapter)
  .map((chapter) => ({ subject: '생명과학', chapter, titles: conceptTitles[chapter.chapter] ?? {} }));
