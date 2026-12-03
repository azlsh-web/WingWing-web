/**
 * 과목을 여는 동안 보이는 학습 화면 모양 — 왼쪽 줄(폰은 아래 막대) + 개념 본문.
 * 실제 화면의 틀(.subject · .subject-rail · .col-2 · .read)을 그대로 빌려 열린 뒤에도 자리가 튀지 않는다.
 */
import { Loading, Skel, SkelLines } from '../../ui';

export function SubjectSkeleton() {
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

/** 🪄 칸(관리 화면)을 여는 동안 */
export function MagicSkeleton() {
  return (
    <Loading what="과목" className="col-3 ui-skel-stack">
      <Skel h={22} w="36%" />
      <SkelLines n={3} />
    </Loading>
  );
}

/** 집중모드를 처음 켤 때 — 가지와 개념 노드 모양. 집중모드 CSS가 오기 전이라 과목 틀만 빌린다 */
export function FocusSkeleton() {
  return (
    <Loading what="집중모드" className="col col-2 ui-skel-stack">
      <Skel h={34} w="22%" />
      {[4, 5, 3].map((n, i) => <SkelLines key={i} n={n} h={18} />)}
    </Loading>
  );
}
