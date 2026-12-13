/**
 * 홈 학기 줄 [👥 그룹] → 자유 그룹 팝업 (2026-12-12 역할 층: 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생).
 * 누구나 그룹을 만들고, 만든 사람이 담당(왕관). 담당은 이메일로 사람을 넣고 빼고, 그룹에서 과목을 빼고, 그룹을 지운다.
 * 그룹 사람은 그룹에 든 과목을 공개 승인 없이 본다(읽기만) — 과목은 그 주인이 과목 판 ✎ '그룹'에서 넣는다.
 */
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Trash2, X } from 'lucide-react';
import { useData } from '../../data/DataProvider';
import type { StudyGroup } from '../../data/port';
import type { Id } from '../../types/schema';
import { Button, Loading, Modal, SkelRows, useToast } from '../../ui';
import { groupConfirm, type GroupAsk } from './groupConfirm';
import { GROUPS_KEY } from './peopleKeys';

/** 묻는 창: 그룹 지우기(담당) · 그룹에서 나가기(그룹 사람) */
type Confirm = { kind: GroupAsk; group: StudyGroup };

export function Groups({ userId, onClose }: { userId?: Id; onClose: () => void }) {
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: GROUPS_KEY, queryFn: () => port.listGroups() });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  async function run(f: () => Promise<string>) {
    if (busy) return false;
    setBusy(true);
    try {
      const done = await f();
      // 그룹이 바뀌면 홈에 보이는 과목도 바뀐다
      await client.invalidateQueries();
      toast(done);
      return true;
    } catch (e) {
      toast((e as { userMessage?: string; message?: string }).userMessage ?? (e as Error).message ?? '바꾸지 못했어요. 다시 시도해 주세요.', 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const n = name.trim();
    if (!n) return;
    void run(async () => { await port.createGroup(n); setName(''); return `${n} 그룹을 만들었어요`; });
  }

  function confirmed() {
    if (!confirm) return;
    const { kind, group: g } = confirm;
    void run(async () => {
      if (kind === 'delete') { await port.deleteGroup(g.id); return `${g.name} 그룹을 지웠어요`; }
      if (!userId) throw new Error('로그인한 뒤에 나갈 수 있어요.');
      await port.removeGroupMember(g.id, userId);
      return `${g.name}에서 나왔어요`;
    }).then((ok) => { if (ok) setConfirm(null); });
  }

  const ask = confirm ? groupConfirm(confirm.kind, confirm.group.name) : null;
  // 묻는 창은 그룹 팝업 밖(형제)에 둔다 — 안에 두면 묻는 창을 닫을 때(취소) 그룹 팝업도 같이 닫힌다(dialog close가 위로 전해짐, SubjectCard와 같은 까닭)
  return (
    <>
    <Modal open title="그룹" onClose={onClose}>
      <div className="gr-panel">
        <p className="hf-help">그룹에 넣은 과목은 그룹 사람 모두가 봐요(읽기만, 공개 신청 없이). 과목은 그 주인이 과목 판 ✎의 '그룹'에서 넣어요.</p>
        <form className="mg-people-add" onSubmit={create}>
          <input className="ui-input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="새 그룹 이름 (예: 생명과학 스터디)" aria-label="새 그룹 이름" disabled={busy} />
          <Button type="submit" size="small" variant="primary" disabled={busy || !name.trim()}>만들기</Button>
        </form>
        {list.isPending ? (
          <Loading what="그룹"><SkelRows n={2} /></Loading>
        ) : list.error ? (
          <p className="muted" role="alert">그룹을 불러오지 못했어요.</p>
        ) : !list.data?.length ? (
          <p className="muted">아직 든 그룹이 없어요.</p>
        ) : (
          <ul className="gr-list">
            {list.data.map((g) => <GroupItem key={g.id} group={g} userId={userId} busy={busy} run={run} onAsk={(kind) => setConfirm({ kind, group: g })} />)}
          </ul>
        )}
      </div>
    </Modal>
    <Modal open={!!ask} title={ask?.title ?? ''} onClose={() => !busy && setConfirm(null)}
      actions={<>
        <Button variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>취소</Button>
        <Button variant="danger" disabled={busy} onClick={confirmed}>{ask?.action}</Button>
      </>}>
      <p>{ask?.body}</p>
    </Modal>
    </>
  );
}

function GroupItem({ group: g, userId, busy, run, onAsk }: { group: StudyGroup; userId?: Id; busy: boolean; run: (f: () => Promise<string>) => Promise<boolean>; onAsk: (kind: Confirm['kind']) => void }) {
  const port = useData();
  const [email, setEmail] = useState('');
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const e = email.trim();
    if (!e) return;
    void run(async () => { await port.addGroupMember(g.id, e); setEmail(''); return `${g.name}에 넣었어요`; });
  }
  return (
    <li className="gr-item">
      <div className="gr-head">
        {g.isLeader && <Crown size={14} aria-label="내가 담당" className="mg-crown" />}
        <strong>{g.name}</strong>
        {g.isLeader ? (
          <button className="mg-edit mg-del" disabled={busy} onClick={() => onAsk('delete')}
            aria-label={`${g.name} 지우기`} title="그룹 지우기"><Trash2 size={15} aria-hidden /></button>
        ) : userId ? (
          <Button size="small" variant="ghost" disabled={busy} onClick={() => onAsk('leave')}>나가기</Button>
        ) : null}
      </div>
      <ul className="mg-people-list" aria-label={`${g.name} 사람`}>
        {g.members.map((m) => (
          <li key={m.userId}>
            {m.leader && <Crown size={13} aria-label="담당" className="mg-crown" />}
            <span>{m.nickname}</span>
            {g.isLeader && !m.leader && (
              <button className="mg-x" disabled={busy} onClick={() => void run(async () => { await port.removeGroupMember(g.id, m.userId); return `${m.nickname}님을 뺐어요`; })}
                aria-label={`${m.nickname} 빼기`} title="빼기"><X size={13} aria-hidden /></button>
            )}
          </li>
        ))}
      </ul>
      {g.isLeader && (
        <form className="mg-people-add" onSubmit={add}>
          <input className="ui-input" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="친구 아주대 이메일" aria-label={`${g.name}에 넣을 친구의 아주대 이메일`} disabled={busy} />
          <Button type="submit" size="small" disabled={busy || !email.trim()}>넣기</Button>
        </form>
      )}
      {g.subjects.length > 0 && (
        <ul className="gr-subjects" aria-label={`${g.name} 과목`}>
          {g.subjects.map((s) => (
            <li key={s.id}>
              <span>{s.name}</span><small className="muted">✍️ {s.ownerName}</small>
              {g.isLeader && (
                <button className="mg-x" disabled={busy} onClick={() => void run(async () => { await port.removeGroupSubject(g.id, s.id); return `${s.name}을(를) 그룹에서 뺐어요`; })}
                  aria-label={`${s.name} 그룹에서 빼기`} title="그룹에서 빼기"><X size={13} aria-hidden /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
