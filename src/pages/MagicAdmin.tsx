/**
 * 관리 화면의 🪄 마술봉 칸: 과목마다 반영 대기 수를 보여 주고, 고르면 그 과목의 🪄(① 넣기 ② 복사 ③ 붙여넣기)를 연다.
 * 🪄는 관리자 일이라 공부 화면(홈 카드·과목 화면)에서 빼고 여기로 모았다.
 * 패널 자체는 features/subject가 그린다 — pages는 feature를 import하지 않으려고 앱 셸이 renderMagic으로 넘긴다.
 */
import type { ReactNode } from 'react';
import { unappliedLectures } from '../core';
import { useAllSnapshots } from '../data/DataProvider';
import type { Id } from '../types/schema';
import { Button, Loading, SkelRows } from '../ui';
import { navigate, useHashRoute } from '../utils/hashRoute';
import '../components/auth.css';

export type RenderMagic = (subjectId: Id, onClose: () => void, onGo: (nodeId: Id) => void) => ReactNode;

/** 반영한 단원으로 가기: 과목 화면을 그 단원으로 연다 (App이 #/?subject=…&node=… 를 읽는다) */
const goToUnit = (subjectId: Id, nodeId: Id) => navigate(`/?subject=${encodeURIComponent(subjectId)}&node=${encodeURIComponent(nodeId)}`);

/** userId가 있으면 내 과목만 (친구가 공개한 과목은 목록에 함께 오지만 🪄는 주인만) */
export function MagicSection({ renderMagic, userId }: { renderMagic: RenderMagic; userId?: Id }) {
  const { path, params } = useHashRoute();
  const all = useAllSnapshots();
  const pending = all.pending;
  const snapshots = userId ? all.snapshots.filter((x) => x.subject.ownerId === userId) : all.snapshots;
  // 연 과목은 주소(#/admin?magic=<id>)에 둔다 — 새로 고쳐도, 홈에서 바로 와도 그대로 열린다
  const openId = params.get('magic');
  // 다른 주소 값(?part= 개발자 칸)은 그대로 두고 magic만 바꾼다
  const pick = (id: Id | null) => {
    const q = new URLSearchParams(params);
    if (id) q.set('magic', id); else q.delete('magic');
    navigate(q.size ? `${path}?${q.toString()}` : path, { replace: true });
  };

  return (
    <section className="admin-section" aria-labelledby="admin-magic">
      <h3 id="admin-magic" title="과목을 골라 ① 자료를 넣고 ② 프롬프트를 복사해 AI에 붙여넣고 ③ 답을 붙여넣으면 채워져요. 숫자는 반영을 기다리는 자료 수">🪄 마술봉</h3>
      {pending && !snapshots.length ? (
        <Loading what="마술봉 과목"><SkelRows n={3} /></Loading>
      ) : !snapshots.length ? (
        <p className="muted">과목이 없어요. 홈에서 과목을 먼저 만들어 주세요.</p>
      ) : (
        <ul className="admin-list">
          {snapshots.map((x) => {
            const id = x.subject.id;
            const waiting = x.materials.filter((m) => !m.appliedAt).length + unappliedLectures(x.lectures).length;
            const open = openId === id;
            return (
              <li key={id} className={`admin-item admin-magic ${open ? 'open' : ''}`}>
                <button type="button" className="admin-magic-pick" aria-expanded={open} onClick={() => pick(open ? null : id)}>
                  <strong>{x.subject.name}</strong>
                  {waiting > 0 && <span className="header-badge" aria-label={`반영 대기 ${waiting}개`}>{waiting}</span>}
                  <span className="muted">{open ? '접기' : '🪄 열기'}</span>
                </button>
                {open && <div className="admin-magic-panel">{renderMagic(id, () => pick(null), (nodeId) => goToUnit(id, nodeId))}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** 로그인 없는 개발용(mock·memory)의 #/admin — 열람 신청·사람 관리는 서버가 있어야 해서 🪄만 */
export function MagicAdminPage({ renderMagic }: { renderMagic: RenderMagic }) {
  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <h1>관리 화면</h1>
        <Button onClick={() => navigate('/')}>← 과목으로</Button>
      </div>
      <MagicSection renderMagic={renderMagic} />
    </div>
  );
}
