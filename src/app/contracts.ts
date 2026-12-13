/**
 * 화면 props 계약. 소유: Lead.
 * 앱 셸(src/app)이 화면을 조립하고, feature끼리는 서로 import하지 않는다.
 */
import type { ReactNode } from 'react';
import type { Id, PetVoice } from '../types/schema';
import type { ThemeId } from '../ui/themes';

/** 문제 패널을 어떤 묶음으로 여는가 */
export type QuizFilter = 'auto' | 'unsolved' | 'wrong' | 'bookmarked' | 'all';

/** 과목 화면으로 가는 길. 홈의 단축 버튼·LIVE 배너가 이것을 만든다 */
export type SubjectTarget = {
  subjectId: Id;
  nodeId?: Id | null; // 목차에서 고를 노드 (그 아래 전체가 범위)
  view?: 'notes'; // 📒 오답노트 탭으로 연다
  quiz?: QuizFilter; // 오답노트를 이 묶음으로 연다 (틀린·안 푼…)
  challenge?: boolean; // ⚔️ 문제 도전을 바로 연다
};

/** 로그인을 받는 까닭 — 로그인 팝업의 제목 · 설명. 누른 자리마다 다르다(예: 과목 추가) */
export type LoginReason = { title: string; text: string };

export type HomeScreenProps = {
  onOpen: (target: SubjectTarget) => void;
  /** 🪄 만들기 화면으로 (새 과목을 만든 뒤 · 주인 판의 🪄) */
  onMagic: (subjectId: Id) => void;
  /** 만들기 권한 = 과목 추가 · ✎ 주인 판 — 내 과목(userId가 주인)에만. 열람자(또는 👁 친구 화면)는 보기만 */
  canEdit?: boolean;
  /** 로그인한 사람. 과목 주인(subject.ownerId)과 같아야 고친다. 없으면(로그인 없는 개발용) 모두 내 과목 */
  userId?: Id;
  // 설정 · 로그아웃은 앱 셸의 왼쪽 줄 ⚙에서 (어느 화면이든 1열, 2026-12-12 — 예전엔 과목 안 ⚙에서만)
  /** ⚙ ❔ 사용법 다시 보기를 누른 횟수 — 늘면 홈 사용법 안내를 다시 띄운다 (⚙는 앱 셸의 왼쪽 줄에 있다) */
  tourAgain?: number;
  /**
   * 로그인 전 둘러보기(샘플 과목)일 때만: ＋ 과목 추가를 누르면 과목 추가 판 대신 이것을 부른다.
   * 실제 과목은 학교 수업 내용이라, 거기로 가려는 그때 로그인을 받는다 (2026-12-11).
   * why = 로그인 팝업 제목 · 설명을 그 자리에 맞게 (없으면 팝업 기본 말, 2026-12-13)
   */
  onAskLogin?: (why?: LoginReason) => void;
  /** 로그인 전 둘러보기일 때만: 학기 줄 아래에 얹는 안내 한 줄 (앱 셸이 그린다) */
  notice?: ReactNode;
};
/** 보기 설정: 어느 펫쌤 · 펫쌤 설명 켜짐 · 출처 쪽 보이기 (서버 profiles.prefs와 같은 모양) */
/** 📒 문제집 필터에서 고른 값 (문제집 → 유형 → 상태) — 과목마다 */
export type WorkbookPickPref = { books: string[]; formats: string[]; results: string[] };
export type ViewPrefs = { voice?: PetVoice; showNotes?: boolean; showSources?: boolean; theme?: ThemeId; workbook?: Record<Id, WorkbookPickPref> };

export type SubjectScreenProps = {
  target: SubjectTarget;
  onHome: () => void;
  /** 만들기 권한 — 이 과목 주인일 때만 주인 일(🪄 · 과목 관리). 열람자는 읽기·풀이·펜·내 포스트잇만 (서버도 403) */
  canEdit?: boolean;
  /** 로그인한 사람. 없으면(로그인 없는 개발용) 주인으로 본다 */
  userId?: Id;
  /** 빈 과목에서 🪄 만들기 화면으로 간다 (주인만) */
  onMagic?: (subjectId: Id) => void;
  /** ⚙ '과목 관리' — 홈 ✎와 같은 주인 판을 그린다(앱 셸이 넘김, feature끼리 import하지 않으려고). 주인일 때만 쓴다 */
  renderManage?: (subjectId: Id, onClose: () => void) => ReactNode;
  /** 계정에 저장된 보기 설정. 없으면(mock·로그인 전) 이 브라우저에 기억한 값 */
  prefs?: ViewPrefs;
  /** 설정을 바꾸면 계정에 저장 (바꾼 키만) */
  onPrefs?: (patch: ViewPrefs) => void;
  /** ⚙️ 설정 메뉴 아래에 붙는 계정 칸(닉네임·로그아웃) — 앱 셸이 넘긴다 */
  account?: ReactNode;
};
