/**
 * 접속 현황 (사용자 2026-12-13: "닉네임까지 모두에게 — 누가 어느 과목 · 단원을 보는지, 누르면 목록").
 * 왼쪽 줄 ⚙ 바로 위(폰 홈은 아래 막대 가운데) [👥 N] — 누르면 지금 접속 중인 사람을 과목별로 보여 준다.
 * 접속 기록은 화면이 1분마다 · 보는 곳이 바뀔 때 알리는 것(port.reportPresence)이고, 서버가 2분 30초 안에 알린 사람만 모은다.
 * 목록도 1분마다 다시 받는다(창이 뒤에 있으면 쉰다). 못 보는 과목에 있는 사람은 서버가 과목을 숨겨 '홈 · 그 밖'에 보인다.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { useData } from '../data/DataProvider';
import { Loading, Modal, NodeLabel, SkelLines } from '../ui';
import { PRESENCE_KEY, groupPresence } from './presenceGroups';
import './Presence.css';

export function PresenceButton() {
  const port = useData();
  const [open, setOpen] = useState(false);
  const query = useQuery({ queryKey: PRESENCE_KEY, queryFn: () => port.listPresence(), refetchInterval: 60_000, staleTime: 30_000, retry: false });
  const people = query.data ?? [];
  const tip = query.data ? `지금 접속 중 ${people.length}명` : '지금 접속 중';
  return (
    <>
      <button type="button" className="rail-btn rail-presence" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={tip} data-tip={tip}>
        <Users size={20} aria-hidden />
        {people.length > 0 && <span className="rail-count" aria-hidden>{people.length}</span>}
      </button>
      <Modal open={open} title="지금 접속 중" onClose={() => setOpen(false)}>
        {query.isPending ? (
          <Loading what="접속 중인 사람"><SkelLines n={4} /></Loading>
        ) : query.isError ? (
          <p className="muted" role="alert">불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.</p>
        ) : (
          <div className="presence-list">
            {groupPresence(people).map((g) => (
              <section key={g.subject ?? ''} className="presence-group">
                <h3>{g.subject ?? '홈 · 그 밖'}</h3>
                <ul>
                  {g.people.map((p, i) => (
                    <li key={`${p.nickname}-${i}`} className={p.me ? 'me' : undefined}>
                      <b>{p.nickname}</b>
                      {p.unit && <span className="presence-unit"><NodeLabel label={p.unit} /></span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
