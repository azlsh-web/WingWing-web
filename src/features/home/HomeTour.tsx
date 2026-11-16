/** 홈 화면 사용법 안내 — 처음 한 번, ❔로 다시 (부품은 src/ui/Tour) */
import { Tour, type TourStep } from '../../ui/Tour';

export const HOME_TOUR_KEY = 'wingwing:home-tour-v1';

const steps = (canEdit: boolean): TourStep[] => canEdit ? [
  { target: '.term-select', title: '학기', body: '보고 싶은 학기를 골라요. 지금 학기가 먼저 열려요.' },
  { target: '.home-side', title: '내 과목', body: '볼 수 있는 과목 목록이에요. 누르면 가운데 그 과목 카드로 가요.' },
  { target: '.mg-head', title: '과목 카드', body: '과목 이름, 수업 요일, 다가오는 시험 D-day가 보여요.' },
  { target: '.mg-head .icon-btn.primary', title: '▶ 학습 시작', body: '누르면 학습 화면으로 들어가요. 지난번에 보던 단원부터 이어서 열려요.' },
  { target: '.cal', title: '달력', body: '테두리 = 앞으로 있을 수업, 초록 = 녹음본이 들어온 수업, 노랑 = 끝났는데 녹음본이 아직 없는 수업, 빨강 = 시험, 취소선 = 휴강이에요.' },
  { target: '[data-tour="settings"]', title: '⚙️ 설정', body: '이 안내는 ⚙️ 설정 안의 ❔ 사용법으로 언제든 다시 볼 수 있어요. 학습 화면에도 따로 안내가 있어요.' },
] : [
  { target: '.term-select', title: '학기', body: '보고 싶은 학기를 골라요. 지금 학기가 먼저 열려요.' },
  { target: '.home-side', title: '내 과목', body: '과목에 마우스를 올리면 수업 시간과 ▶ 학습 시작이 떠요. 누르면 지난번에 보던 단원부터 이어서 열려요.' },
  { target: '[data-tour="settings"]', title: '⚙️ 설정', body: '이 안내는 ⚙️ 설정 안의 ❔ 사용법으로 언제든 다시 볼 수 있어요. 학습 화면에도 따로 안내가 있어요.' },
];

export function HomeTour({ onClose, canEdit }: { onClose: () => void; canEdit: boolean }) {
  return <Tour steps={steps(canEdit)} seenKey={HOME_TOUR_KEY} onClose={onClose} />;
}
