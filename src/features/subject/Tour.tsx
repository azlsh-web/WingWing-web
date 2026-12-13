/** 학습 화면 사용법 안내 (부품은 src/ui/Tour) */
import { Tour, type TourStep } from '../../ui/Tour';

export const SUBJECT_TOUR_KEY = 'wingwing:tour-v1';

const STEPS: TourStep[] = [
  { target: '[data-tour="toc"]', title: '☰ 목차', body: '누르면 목차가 떠요. 장·절·단원을 누르면 필기가 그 자리로 넘어가요.' },
  { target: '.read-items', title: '필기', body: '강의노트와 교재로 정리한 필기예요. ▸ 항목 하나가 개념 하나예요.' },
  { target: '[data-tour="settings"]', title: '펫쌤 · 설정', body: '처음엔 필기만 보여요. ⚙️ 설정에서 펫쌤을 켜면 딱쌤·다정쌤·야야쌤 중 고른 쌤의 설명이 보이고, 개념 오른쪽 아래에 🎧 듣기 버튼이 생겨요. 출처 쪽 보이기·글씨 크기도 여기서 바꿔요. ⭐는 수업에서 교수님이 강조한 부분이에요.' },
  { target: '.read-src', title: '출처 쪽', body: '누르면 교재 원본의 그 쪽이 사이트 안 창으로 열려요.' },
  { target: '[data-tour="read"]', title: '펜', body: '개념이나 문제집 글자를 끌어 고르면 그 자리에 펜툴이 떠요. 복사·지우개·형광펜·밑줄을 쓸 수 있고, 칠한 것은 나와 관리자만 볼 수 있어요.' },
  { target: '.study-listen-slot, .listen-main[aria-label="듣기"]', title: '🎧 듣기', body: '보던 단원부터 고른 쌤이 설명을 소리로 읽어 줘요. 읽는 줄이 칠해지고, 이동하면서 들을 때 좋아요. 문제를 풀 때는 없어요.' },
  { target: '[data-tour="postit"]', title: '포스트잇', body: '켜 두고 개념을 누르면 그 자리에 포스트잇이 붙어요. 내 생각·질문을 적어 두는 곳이고, 나와 관리자만 볼 수 있어요. 개념에서만 써요.' },
  { target: '[data-tour="cello"]', title: '셀로판지', body: '버튼을 누르면 읽던 자리에 판이 놓여요. 위아래로 옮겨 핵심어를 가리고, 가린 핵심어는 눌러서 하나씩 볼 수 있어요. 판 위 탭에서 색을 바꾸거나 끌 수 있어요.' },
  { target: '[data-tour="notes"]', title: '문제집', body: '목차 순서로 펼쳐진 문제의 답을 바로 골라요. ☰에서 원하는 장·절·단원으로 이동해요.' },
];

export function SubjectTour({ onClose }: { onClose: () => void }) {
  return <Tour steps={STEPS} seenKey={SUBJECT_TOUR_KEY} onClose={onClose} />;
}
