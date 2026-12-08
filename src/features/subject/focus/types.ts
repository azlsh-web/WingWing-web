/**
 * 집중모드 노드의 모양. 자동 변환(build.ts)과 전용 데이터 파일(data/*.ts · *.tsx)이 같은 모양을 쓴다.
 * 글은 모두 한 줄 마크다운 — 셀로판지를 켜면 **굵게** · ==형광== 이 가려지고, 표의 값 · 흐름 단계는 통째로 가려진다.
 */
import type { Item } from '../../../core';
import type { ReactNode } from 'react';
import type { Id } from '../../../types/schema';

/** 도형 하나. 색은 데이터의 hex 다섯 가지 — 그릴 때 테마 색으로 바꾼다 */
export type FocusShape =
  | { type: 'rect'; x: number; y: number; width: number; height: number; rx?: number; fill: string; stroke?: string; strokeWidth?: number }
  | { type: 'circle'; cx: number; cy: number; r: number; fill: string; stroke?: string; strokeWidth?: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string; stroke?: string; strokeWidth?: number }
  | { type: 'path'; d: string; fill: string; stroke?: string; strokeWidth?: number; strokeDasharray?: string }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string }
  | { type: 'polygon'; points: string; fill: string; stroke?: string; strokeWidth?: number }
  | { type: 'text'; x: number; y: number; text: string; fill: string; fontSize: number; textAnchor: 'start' | 'middle' | 'end' };

export type FocusDiagram =
  /** 도형 목록 — 글자마다 셀로판지로 가린다 */
  | { kind: 'shapes'; viewBox: string; label: string; shapes: readonly FocusShape[] }
  /** 과목에 올린 그림 (Asset.key) */
  | { kind: 'fig'; key: string; alt: string }
  /** SVG 글자. 이미지로만 그려 스크립트가 돌지 않는다. 흰 종이 위에 놓인다 */
  | { kind: 'svg'; svg: string; alt: string }
  /** .tsx 파일에서 직접 그린 SVG — 테마 색 변수와 SvgBlank를 쓸 수 있다 */
  | { kind: 'jsx'; node: ReactNode };

/** cue = text가 실마리(묶음 이름)라 가리지 않고 sub만 가린다 */
export type FocusItem = { text: string; sub?: string[]; cue?: true };
export type FocusRow = { label: string; values: string[] };

export type FocusBody =
  /** 왼쪽 도식 + 오른쪽 ①②③ */
  | { layout: 'hier-svg'; items: FocusItem[] }
  /** 교차표 (보통 2×2) */
  | { layout: 'matrix'; corner?: string; cols: string[]; rows: FocusRow[]; items?: FocusItem[] }
  /** 대조표: 대상(A · B …)마다 한 열 */
  | { layout: 'compare'; /** 줄 이름 칸의 이름 */ corner?: string; targets: string[]; rows: FocusRow[]; items?: FocusItem[] }
  /** 왼쪽 도식 + 단계 화살표. 흐름이 여럿일 수 있다 */
  | { layout: 'flow-svg'; flows: string[][]; items?: FocusItem[] };

type FocusCommon = {
  title: string;
  /** 제목 아래 한 줄 정의 */
  summary?: string;
  /** 개념들을 묶는 소주제 문장 */
  topic?: string;
  diagrams?: FocusDiagram[];
  /** 표 이름 */
  caption?: string;
  /** 시험 함정 */
  traps?: string[];
  /** 펫쌤 브릿지 (노드 위쪽 토글) */
  bridge?: string;
  /** 개념 비유 (노드 아래쪽 토글). 없으면 펫쌤 설명을 쓴다 */
  analogy?: string;
  /** 위 모양에 안 들어가는 나머지 글 (코드 · 수식 · 문단) */
  extra?: string;
};

export type FocusNode = FocusCommon & FocusBody & {
  id: string;
  /** 이 노드가 나타내는 개념 블록들 — 문제 N과 O · △ · X를 여기서 센다 */
  blockIds: Id[];
  /** 게시판에서 선택한 목소리의 수업 풀이와 원본 쪽을 항목 순서대로 읽는다. */
  readings?: Item[];
  /** 시험 제외 · 수업에서 생략 (⊘ 설명) */
  out?: string;
  /** 전용 데이터가 이 노드에 묶은 문제: 문제 id 또는 hash:<contentHash>. 다른 참조는 무시 */
  quizRefs?: readonly string[];
  /** 치탁: 스텝(①②③ → 함정)마다 설명 한 줄 마크다운 · 다음 노드로 잇는 말 */
  stepTalks?: readonly string[];
  next?: string;
};

/** 전용 데이터의 노드. concepts = 이 노드가 대신하는 개념 제목(굵은 첫 줄). 없으면 title과 같은 제목의 개념 */
export type FocusNodeData = FocusCommon & FocusBody & { concepts?: string[] };
/** 전용 데이터 파일 하나의 기본 내보내기: 단원 하나 또는 여럿 */
export type FocusUnitData = {
  /** 과목 이름 (사이트에 보이는 그대로) */
  subject: string;
  /** 단원 이름 전체 또는 번호("9.1.1") — 블록 id는 장을 다시 반영하면 바뀌어서 이름으로 찾는다 */
  unit: string;
  nodes: FocusNodeData[];
};
