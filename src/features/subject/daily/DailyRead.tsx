/**
 * 오늘의 학습 — 개념 읽기 단계. 단원 하나만 개념 화면과 같은 모습으로 보여 주고(Reading 그대로 — 형광펜 · 포스트잇 보기 · 펫쌤 설명),
 * 아래 [다 읽었어요]를 누르면 그 단원 문제로 바로 넘어간다.
 */
import type { Id, MasteryStat, SubjectSnapshot } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { Reading } from '../notes/Reading';

type Props = {
  snap: SubjectSnapshot;
  unit: Unit;
  urls: Map<string, string>;
  mastery: Map<Id, MasteryStat>;
  /** 이어서 풀 문제 수 (없으면 읽기만 하고 길로 돌아간다) */
  quizCount: number;
  onDone: () => void;
};

const noop = () => {};

export function DailyRead({ snap, unit, urls, mastery, quizCount, onDone }: Props) {
  return (
    <div className="dy-read">
      <Reading snap={snap} units={[unit]} title="개념 읽기" mastery={mastery} urls={urls}
        activeUnitId={unit.node.id} onActiveUnit={noop} listenHost={null} scopeKey={`daily:${unit.node.id}`} scopeId={unit.node.id} />
      <div className="dy-run-nav">
        <button type="button" className="ui-button primary" onClick={onDone}>{quizCount > 0 ? `다 읽었어요 · 문제 ${quizCount}개 풀기` : '다 읽었어요'}</button>
      </div>
    </div>
  );
}
