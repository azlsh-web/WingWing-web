/** 학습 화면 사용법 안내 (부품은 src/ui/Tour) */
import { Tour, type TourStep } from '../../ui/Tour';

export const SUBJECT_TOUR_KEY = 'wingwing:tour-v1';

const STEPS: TourStep[] = [
  { target: '[data-tour="toc"]', title: '☰ 목차', body: '누르면 목차가 떠요. 장·절·단원을 누르면 필기가 그 자리로 넘어가요.' },
  { target: '.read-items', title: '필기', body: '강의노트와 교재로 정리한 필기예요. ▸ 항목 하나가 개념 하나예요.' },
  { target: '[data-tour="settings"]', title: '펫쌤 · 설정', body: '처음엔 필기만 보여요. ⚙️ 설정에서 펫쌤을 켜면 딱쌤·다정쌤·야야쌤 중 고른 쌤의 설명이 보이고, 개념 오른쪽 아래에 🎧 듣기 버튼이 생겨요. 출처 쪽 보이기·글씨 크기도 여기서 바꿔요. ⭐는 수업에서 교수님이 강조한 부분이에요.' },
  { target: '.read-src', title: '출처 쪽', body: '누르면 교재 원본의 그 쪽이 새 탭으로 열려요.' },
  { target: '[data-tour="read"]', title: '펜', body: '필기 글자를 드래그하면 펜 막대가 떠요. 형광펜·밑줄은 나와 관리자만 볼 수 있어요.' },
  { target: '.listen-main', title: '🎧 듣기', body: '보던 단원부터 고른 펫쌤이 설명을 소리로 읽어 줘요. 읽는 줄이 칠해지고, 이동하면서 들을 때 좋아요. 문제를 풀 때는 없어요.' },
  { target: '.pi', title: '포스트잇', body: '지금 단원에 내 생각·질문을 붙여 두는 곳이에요. 나와 관리자만 볼 수 있어요.' },
  { target: '[data-tour="quiz"]', title: 'OX · 3지 · 5지 문제', body: '유형을 누르면 지금 보던 장의 문제를 골라 풀어요. 틀리면 다시 볼 항목을 알려 줘요.' },
  { target: '[data-tour="notes"]', title: '📒 오답노트', body: '범위를 고르고 시작하면 그 범위의 문제가 목차 순서대로 모여요. 처음엔 X(틀린 것)만, 위에서 안 푼 · △ · ★ · 모두로 바꿔요. ▶ 다 풀기는 걸러진 문제를 차례로, 문제 하나를 누르면 그것만 풀어요.' },
  { target: '[data-tour="blank"]', title: '빈칸', body: '범위와 판 색을 고르고 시작하면 핵심어가 그 색 글자로 바뀌고, 그 위에 셀로판지 판이 떠요. 판 아래로 든 핵심어만 안 보여요. 스크롤하면 글만 지나가고, 판은 꾹 눌러 끌어 옮겨요(폰은 잠깐 멈췄다 끌기).' },
];

export function SubjectTour({ onClose }: { onClose: () => void }) {
  return <Tour steps={STEPS} seenKey={SUBJECT_TOUR_KEY} onClose={onClose} />;
}
