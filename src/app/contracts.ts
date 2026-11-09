/**
 * feature 화면이 받는 props 계약. 소유: Lead.
 * 앱 셸(src/app)이 feature들을 조립하고, feature끼리는 서로 import하지 않는다.
 * 예외: 모든 feature는 `src/features/ai-roundtrip`의 `AIRoundTrip`만 가져다 쓸 수 있다(계약 컴포넌트).
 */
import type { ReactNode } from 'react';
import type { AIApplyJob, ApplyPlan, Id, PromptInput } from '../types/schema';

/** 과목 안의 화면 공통 */
export type SubjectViewProps = {
  subjectId: Id;
  /** 선택한 목차 노드 (그 아래 전체가 범위). null = 과목 전체 */
  selectedNodeId: Id | null;
  onSelectNode: (id: Id | null) => void;
};

/** home: 과목 목록·생성 */
export type HomePageProps = { onOpenSubject: (id: Id) => void };

/**
 * "강의노트로 뼈대 만들기" 버튼을 그려 준다. PDF 고르기·그림 자르기(pdf feature)가 얽혀 있어
 * 앱 셸(src/app/SkeletonAction)이 조립하고, learn은 자리만 정한다.
 */
export type RenderSkeletonAction = (opts: { label: string; variant: 'primary' | 'default' }) => ReactNode;

/** learn: 1열 목차 */
export type TocPanelProps = SubjectViewProps & { renderSkeletonAction: RenderSkeletonAction };
/** learn: 2열 학습(브릿지 ↔ 개념 Box) */
export type LearnColumnProps = SubjectViewProps & { renderSkeletonAction: RenderSkeletonAction };

/** quiz: 문제 탭은 2열+3열 영역 전체를 받는다. 오픈북이면 conceptSlot(2열 개념)을 옆에 둔다 */
export type QuizWorkspaceProps = SubjectViewProps & { conceptSlot: ReactNode };

/** ai-roundtrip: 프롬프트 복사 → 붙여넣기 → 검증 → 생성 → 되돌리기 */
export type AIRoundTripProps = {
  input: PromptInput;
  /** 처음 버튼 문구. 예: "📄 첫 강의노트/교재로 뼈대 만들기" */
  label: string;
  /** 프롬프트를 만들기 직전에 값을 더 받을 때 (예: PDF 고르기). null을 돌려주면 취소 */
  prepare?: () => Promise<PromptInput | null>;
  /** 반영 직전 단계 (예: 그림 영역 확인·업로드). false면 반영하지 않고 ready 상태로 남는다 */
  beforeApply?: (plan: ApplyPlan) => Promise<boolean>;
  onApplied?: (job: AIApplyJob) => void;
  disabled?: boolean;
  variant?: 'primary' | 'default';
};
