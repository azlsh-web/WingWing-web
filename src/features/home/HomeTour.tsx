/** 홈 화면 사용법 안내 — 처음 한 번 (부품은 src/ui/Tour). 홈에는 ⚙가 없어 다시 보기는 없다 */
import { FEATURES } from '../../app/features';
import { Tour, type TourStep } from '../../ui/Tour';

export const HOME_TOUR_KEY = 'wingwing:home-tour-v1';

const steps = (canEdit: boolean): TourStep[] => [
  { target: '.home-term', title: '학기', body: '‹ ›로 한 학기씩 넘겨요. 목록에 없는 학기는 [학기 추가]로 넣을 수 있어요.' },
  { target: '.hs-open', title: '과목', body: '누르면 지난번에 보던 단원부터 열려요. 빨간 점은 지금 수업 중이에요. 설정 · 로그아웃은 과목 안 ⚙에 있어요.' },
  ...(canEdit ? [
    { target: '.hs-edit', title: '✎ 내 과목 고치기', body: `내가 만든 과목에만 있어요. 달력 · ${FEATURES.magic ? '🪄 마술봉 · ' : ''}과목 정보 · 순서 · 지우기를 여기서 해요.` },
    ...(FEATURES.addSubject ? [{ target: '.hs-add', title: '＋ 과목 추가', body: FEATURES.magic
      ? '새 과목을 만들거나(🪄 마술봉에 교재 · 강의노트를 넣으면 목차와 설명이 채워져요), 🔍 친구들이 공개한 과목을 찾아 홈에 담아요.'
      : '🔍 친구들이 공개한 과목을 찾아 홈에 담아요.' }] : []),
  ] : []),
];

export function HomeTour({ onClose, canEdit }: { onClose: () => void; canEdit: boolean }) {
  return <Tour steps={steps(canEdit)} seenKey={HOME_TOUR_KEY} onClose={onClose} />;
}
