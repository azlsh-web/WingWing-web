/** 학습 화면 사용법 안내 (부품은 src/ui/Tour) */
import { Tour, type TourStep } from '../../ui/Tour';

export const SUBJECT_TOUR_KEY = 'wingwing:tour-v1';

const STEPS: TourStep[] = [
  { target: '[data-tour="toc"]', title: '☰ 목차', body: '누르면 목차가 떠요. 장·절·단원을 누르면 필기가 그 자리로 넘어가요.' },
  { target: '.read-items', title: '필기', body: '강의노트와 교재로 정리한 필기예요. ▸ 항목 하나가 개념 하나예요.' },
  { target: '[data-tour="settings"]', title: '펫쌤 · 설정', body: '처음엔 필기만 보여요. ⚙️ 설정에서 펫쌤을 켜면 딱쌤·다정쌤·야야쌤 중 고른 쌤의 설명이 보이고 🎧 듣기 버튼이 생겨요. 출처 쪽 보이기·글씨 크기도 여기서 바꿔요. ⭐는 수업에서 교수님이 강조한 부분이에요.' },
  { target: '.read-src', title: '출처 쪽', body: '누르면 교재 원본의 그 쪽이 새 탭으로 열려요.' },
  { target: '[data-tour="read"]', title: '펜', body: '필기 글자를 드래그하면 펜 막대가 떠요. 형광펜·밑줄은 나와 관리자만 볼 수 있어요.' },
  { target: '.listen-main', title: '🎧 듣기', body: '고른 펫쌤이 설명과 개념을 소리로 읽어 줘요. 이동하면서 들을 때 좋아요.' },
  { target: '.pi', title: '포스트잇', body: '지금 단원에 내 생각·질문을 붙여 두는 곳이에요. 나와 관리자만 볼 수 있어요.' },
  { target: '[data-tour="notes"]', title: '📒 문제집', body: '목차 순서로 펼쳐진 문제의 답을 바로 고를 수 있어요. ☰에서 원하는 장·절·단원으로 이동해요.' },
  { target: '[data-tour="blank"]', title: '빈칸', body: '켜면 필기의 핵심어가 빈칸으로 가려져요. 빈칸을 눌러 답을 확인해요. 다른 곳으로 옮겨도 켜진 채로예요.' },
];

export function SubjectTour({ onClose }: { onClose: () => void }) {
  return <Tour steps={STEPS} seenKey={SUBJECT_TOUR_KEY} onClose={onClose} />;
}
