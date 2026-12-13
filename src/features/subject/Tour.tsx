/**
 * 학습 화면 사용법 안내 (부품은 src/ui/Tour).
 * 문구는 지금 화면 그대로 (2026-12-13): 화면 이름은 '필기'가 아니라 '개념', 펫쌤은 처음부터 켜져 있고,
 * 출처 쪽은 새 탭이 아니라 사이트 안 창으로 열린다. ⚙는 PC 왼쪽 줄 맨 아래 · 폰은 ☰ 목차 판 위쪽.
 */
import { Tour, type TourStep } from '../../ui/Tour';

export const SUBJECT_TOUR_KEY = 'wingwing:tour-v1';

const STEPS: TourStep[] = [
  { target: '[data-tour="toc"]', title: '☰ 목차', body: '누르면 목차가 떠요. 장 · 절 · 단원을 누르면 개념이 그 자리로 넘어가요.' },
  { target: '.read-items', title: '개념', body: '강의노트와 교재로 정리한 개념이에요. ▸ 항목 하나가 개념 하나예요. 왼쪽 줄의 개념 · 문제집 버튼을 둘 다 켜면 나란히 보고, 폰은 아래 막대에서 하나씩 바꿔 봐요.' },
  { target: '[data-tour="settings"]', title: '⚙ 설정 · 펫쌤', body: '펫쌤은 처음부터 켜져 있어서 개념 아래에 쌤 설명이 보여요. 여기서 딱쌤 · 다정쌤 · 야야쌤을 고르거나 펫쌤을 끄고, 테마 · 출처 쪽 · 글씨 크기도 바꿔요. ⭐는 수업에서 강조한 부분이에요.' },
  { target: '.read-src', title: '출처 쪽', body: '누르면 그 자료의 그 쪽만 사이트 안 창으로 열려요. 안 보이게 하려면 ⚙ 설정에서 출처 쪽 보이기를 꺼요.' },
  { target: '[data-tour="read"]', title: '펜', body: '개념이나 문제집 글자를 끌어 고르면 그 자리에 펜툴이 떠요. 복사 · 지우개 · 색 · 형광펜 · 밑줄을 쓸 수 있고, 칠한 곳을 누르면 바로 바꾸거나 지워요. 칠한 것은 나와 관리자만 볼 수 있어요.' },
  { target: '.study-listen-slot, .listen-main[aria-label="듣기"]', title: '🎧 듣기', body: '개념 오른쪽 아래 🎧를 누르면 보던 단원부터 고른 쌤이 설명을 소리로 읽어 줘요. 읽는 줄이 칠해져서 이동하면서 들을 때 좋아요. 펫쌤을 끄면 못 눌러요.' },
  { target: '[data-tour="postit"]', title: '포스트잇', body: '개념 오른쪽 아래 버튼을 켜고 개념을 누르면 그 자리에 포스트잇이 붙어요. 내 생각 · 질문을 적어 두는 곳이고, 나와 관리자만 볼 수 있어요.' },
  { target: '[data-tour="cello"]', title: '셀로판지', body: '누르면 읽던 자리에 판이 놓여요. 판을 꾹 눌러 위아래로 옮기면 판 아래 핵심어가 가려지고, 가린 핵심어는 눌러서 하나씩 볼 수 있어요. 판 위 탭에서 색을 바꾸거나 끌 수 있어요.' },
  { target: '[data-tour="notes"]', title: '문제집', body: '누르면 목차 순서로 문제가 펼쳐지고 답을 바로 골라요. 문제집 오른쪽 아래 필터에서 문제집 · 유형 · 안 푼 문제 같은 상태를 골라요.' },
];

export function SubjectTour({ onClose }: { onClose: () => void }) {
  return <Tour steps={STEPS} seenKey={SUBJECT_TOUR_KEY} onClose={onClose} />;
}
