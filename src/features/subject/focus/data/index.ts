/** 전용 데이터 파일을 모두 모은다 (파일만 넣으면 된다 — README.md) */
import type { FocusUnitData } from '../types';

const files = import.meta.glob<FocusUnitData | FocusUnitData[]>(['./*.ts', './*.tsx', '!./index.ts', '!./*.test.*'], { eager: true, import: 'default' });

export const focusData: FocusUnitData[] = Object.values(files).filter(Boolean).flat();
