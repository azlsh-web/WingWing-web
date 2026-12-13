/**
 * 과목을 여는 동안 보이는 학습 화면 모양 — 왼쪽 줄(폰은 아래 막대) + 개념 본문.
 * 실제 화면의 틀(.subject · .subject-rail · .col-2 · .read)을 그대로 빌려 열린 뒤에도 자리가 튀지 않는다.
 */
import { Button, Loading, Skel, SkelLines } from '../../ui';
import { useBodyFlag } from './screenFlags';
// 앱 셸이 과목 화면 코드를 받는 동안에도 이 뼈대를 그린다 — 틀 CSS는 먼저 있어야 자리가 튀지 않는다 (App.tsx)
import './subject.css';
import './phone.css';
import './Rail.css';

export function SubjectSkeleton() {
  useBodyFlag('subject');
  return (
    <Loading what="과목" className="subject subject-skel">
      <div className="subject-rail" aria-hidden>
        {Array.from({ length: 3 }, (_, i) => <Skel key={i} w={28} h={28} className="rail-skel" />)}
      </div>
      <div className="subject-grid">
        <div className="col col-2">
          <div className="read">
            <Skel h={26} w="42%" />
            {[4, 3, 5].map((n, i) => <SkelLines key={i} n={n} h={15} />)}
          </div>
        </div>
      </div>
    </Loading>
  );
}

/**
 * 문제 본문을 기다리는 문제집 · 탐험 맵 자리 (글 · 목차는 먼저 뜬다). 못 받았으면 다시 시도.
 * 문제집은 실제 칸(.read > .read-box)의 모양을 빌려 본문이 오면 자리가 튀지 않는다
 */
export function QuizBodiesWait({ error, onRetry }: { error: boolean; onRetry: () => void }) {
  if (error) return <div className="subject-msg">문제를 불러오지 못했어요. <Button size="small" onClick={onRetry}>다시 시도</Button></div>;
  return (
    <Loading what="문제" className="read ui-skel-stack">
      <Skel h={26} w="36%" />
      {[3, 4, 3].map((n, i) => <SkelLines key={i} n={n} h={18} />)}
    </Loading>
  );
}

/** 🎮 탐험 맵을 처음 켤 때(코드를 받는 동안) — 맵 CSS가 오기 전이라 과목 틀만 빌린다. 보통은 아이리스에 가려 있다 */
export function FocusSkeleton() {
  return (
    <Loading what="탐험 맵" className="col col-2 ui-skel-stack">
      <Skel h={34} w="22%" />
      {[4, 5, 3].map((n, i) => <SkelLines key={i} n={n} h={18} />)}
    </Loading>
  );
}
