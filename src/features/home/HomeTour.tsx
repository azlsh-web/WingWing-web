/**
 * 홈 화면 사용법 안내 — 처음 한 번 (부품은 src/ui/Tour). 왼쪽 줄(폰은 아래 막대) ⚙ ❔ 사용법 다시 보기로 다시 본다.
 * 과목이 하나도 없으면(새 계정) 짧은 안내: ＋ 과목 추가부터 (2026-12-13). 보는 기록은 따로 둔다 — 과목을 만든 뒤 처음 홈에 오면 전체 안내가 뜬다.
 * 문구는 지금 화면 버튼 이름 · 자리 그대로 (2026-12-13: 설정이 과목 안에만 있던 때 문구를 고침)
 */
import { FEATURES } from '../../app/features';
import { Tour, type TourStep } from '../../ui/Tour';

export const HOME_TOUR_KEY = 'wingwing:home-tour-v1';
/** 과목이 없을 때 짧은 안내를 봤는지 */
export const HOME_EMPTY_TOUR_KEY = 'wingwing:home-tour-empty-v1';

type Who = {
  /** 내 과목을 만들고 고칠 수 있다 (✎ · ＋ · 그룹) */
  canEdit: boolean;
  /** 로그인 전 둘러보기 — ＋ 과목 추가를 누르면 로그인을 받는다 */
  guest: boolean;
};

const settings = (guest: boolean): TourStep => ({ target: '[data-tour="settings"]', title: '⚙ 설정', body: guest
  ? '테마 · 펫쌤 · 글씨 크기는 여기서 바꾸고, 로그인도 여기서 해요. 이 안내는 ❔ 사용법 다시 보기로 다시 볼 수 있어요.'
  : '테마 · 펫쌤 · 글씨 크기 · 계정(로그아웃)은 여기서 바꿔요. 이 안내는 ❔ 사용법 다시 보기로 다시 볼 수 있어요.' });

const steps = ({ canEdit, guest }: Who): TourStep[] => [
  { target: '.home-term', title: '학기', body: `‹ ›로 한 학기씩 넘겨요. 목록에 없는 학기는 [학기 추가]로 넣어요.${FEATURES.groups && canEdit && !guest ? ' [그룹]에서는 친구들과 과목을 함께 봐요.' : ''}` },
  { target: '.hc', title: '이어서 공부하기', body: '지난번에 보던 과목과 단원이에요. 버튼을 누르면 그 자리부터 열리고, 틀린 문제가 있으면 옆 버튼으로 바로 다시 풀어요.' },
  { target: '.hw', title: '최근 7일', body: '날마다 푼 문제 수를 막대로 보여 줘요. 막대 아래쪽은 맞힌 것, 위쪽은 틀린 것이고, 아래 숫자도 같은 7일을 세요.' },
  { target: '.hs-open', title: '과목', body: '누르면 지난번에 보던 단원부터 열려요. 빨간 점은 지금 수업 중, 아래 막대는 맞힌 문제와 틀린 문제, D-숫자는 다음 시험까지 남은 날이에요.' },
  ...(canEdit ? [
    { target: '.hs-edit', title: '✎ 과목 관리', body: `${FEATURES.coMakers ? '내 과목과 함께 만드는 과목에만' : '내 과목에만'} 있어요. ${FEATURES.magic ? '🪄 마술봉 · ' : ''}과목 정보 · 공개 신청 · 펜툴 · 수업 달력 · ${FEATURES.coMakers ? '함께 만드는 사람 · ' : ''}신고를 여기서 다뤄요.${FEATURES.magic ? ' 주황 점은 최근 수업에 할 일(녹음 확인 · 전사본 넣기)이 있다는 뜻이에요.' : ''}` },
    { target: '.hs-add', title: '＋ 과목 추가', body: FEATURES.magic
      ? '새 과목을 만들거나(🪄 마술봉에 교재 · 강의노트를 넣으면 목차와 설명이 채워져요), 친구들이 공개한 과목을 찾아 홈에 담아요.'
      : '친구들이 공개한 과목을 찾아 홈에 담아요.' },
  ] : guest ? [
    { target: '.hs-add', title: '＋ 과목 추가', body: FEATURES.magic ? '로그인하면 내 수업 과목을 만들거나 공개 과목을 담을 수 있어요.' : '로그인하면 친구들이 공개한 과목을 홈에 담을 수 있어요.' },
  ] : []),
  settings(guest),
];

/** 과목이 하나도 없을 때: 무엇부터 할지만 */
const emptySteps = ({ guest }: Who): TourStep[] => [
  { target: '.home-add', title: '＋ 과목 추가부터', body: guest
    ? (FEATURES.magic ? '로그인하면 내 수업 과목을 만들거나 친구들이 공개한 과목을 담을 수 있어요.' : '로그인하면 친구들이 공개한 과목을 홈에 담을 수 있어요.')
    : (FEATURES.magic ? '이 학기엔 아직 과목이 없어요. 여기서 새 과목을 만들거나, 친구들이 공개한 과목을 찾아 홈에 담아요.' : '이 학기엔 아직 과목이 없어요. 여기서 친구들이 공개한 과목을 찾아 홈에 담아요.') },
  { target: '.home-term', title: '학기', body: '다른 학기 과목은 ‹ ›로 넘겨 봐요. 목록에 없는 학기는 [학기 추가]로 넣어요.' },
  settings(guest),
];

export function HomeTour({ onClose, canEdit, guest = false, empty = false }: { onClose: () => void; canEdit: boolean; guest?: boolean; empty?: boolean }) {
  const who = { canEdit, guest };
  return <Tour steps={empty ? emptySteps(who) : steps(who)} seenKey={empty ? HOME_EMPTY_TOUR_KEY : HOME_TOUR_KEY} onClose={onClose} />;
}
