/**
 * 화면 props 계약. 소유: Lead.
 * 앱 셸(src/app)이 화면을 조립하고, feature끼리는 서로 import하지 않는다.
 */
import type { TextMode } from '../core';
import type { Id } from '../types/schema';

/** 문제 패널을 어떤 묶음으로 여는가 */
export type QuizFilter = 'auto' | 'unsolved' | 'wrong' | 'bookmarked' | 'all';

/** 과목 화면으로 가는 길. 홈의 단축 버튼·LIVE 배너가 이것을 만든다 */
export type SubjectTarget = {
  subjectId: Id;
  nodeId?: Id | null; // 목차에서 고를 노드 (그 아래 전체가 범위)
  quiz?: QuizFilter; // 있으면 문제 패널을 바로 연다
  ai?: TextMode; // 있으면 [AI 프롬프트 받기 / .txt 등록] 창을 이 할 일로 바로 연다
};

export type HomeView = 'queue' | 'manage' | 'stats';
export type HomeScreenProps = {
  view: HomeView;
  onView: (view: HomeView) => void;
  onOpen: (target: SubjectTarget) => void;
};

export type SubjectScreenProps = {
  target: SubjectTarget;
  onHome: () => void;
};
