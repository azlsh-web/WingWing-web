/**
 * 화면 props 계약. 소유: Lead.
 * 앱 셸(src/app)이 화면을 조립하고, feature끼리는 서로 import하지 않는다.
 * 예외: 모든 feature는 `src/features/ai-roundtrip`의 `AIRoundTrip`만 가져다 쓸 수 있다.
 */
import type { ReactNode } from 'react';
import type { AIApplyJob, ApplyPlan, Id, PromptInput } from '../types/schema';

/** 과목 화면의 렌즈: 공부하기 ↔ 자료 만들기 */
export type Lens = 'study' | 'prep';
/** 문제 패널을 어떤 묶음으로 여는가 */
export type QuizFilter = 'auto' | 'unsolved' | 'wrong' | 'bookmarked' | 'all';

/** 과목 화면으로 가는 길. 홈의 단축 버튼·LIVE 배너가 이것을 만든다 */
export type SubjectTarget = {
  subjectId: Id;
  lens?: Lens;
  nodeId?: Id | null; // 목차에서 고를 노드 (그 아래 전체가 범위)
  quiz?: QuizFilter; // 있으면 문제 패널을 바로 연다
  lectureDate?: string; // 자료 준비 모드에서 이 날짜 수업 기록을 펼친다 (없으면 만든다)
};

export type HomeView = 'queue' | 'manage' | 'stats';
export type HomeScreenProps = {
  view: HomeView;
  onView: (view: HomeView) => void;
  onOpen: (target: SubjectTarget) => void;
};

/**
 * "원본 자료(강의노트) 추가" 버튼. PDF 고르기·그림 자르기(pdf feature)가 얽혀 있어 앱 셸이 조립한다.
 */
export type RenderSkeletonAction = (opts: { label: string; variant: 'primary' | 'default'; hint?: string }) => ReactNode;

export type SubjectScreenProps = {
  target: SubjectTarget;
  onHome: () => void;
  renderSkeletonAction: RenderSkeletonAction;
};

/** ai-roundtrip: 프롬프트 복사 → 붙여넣기(즉시 검증) → ✨ 생성하기 → 되돌리기 */
export type AIRoundTripProps = {
  input: PromptInput;
  label: string;
  /** 버튼 옆 한 줄 설명 */
  hint?: string;
  /** 프롬프트를 만들기 직전에 값을 더 받을 때 (예: PDF 고르기). null이면 취소 */
  prepare?: () => Promise<PromptInput | null>;
  /** 반영 직전 단계 (예: 그림 영역 확인·업로드). false면 반영하지 않는다 */
  beforeApply?: (plan: ApplyPlan) => Promise<boolean>;
  onApplied?: (job: AIApplyJob) => void;
  disabled?: boolean;
  variant?: 'primary' | 'default';
  size?: 'normal' | 'small';
};
