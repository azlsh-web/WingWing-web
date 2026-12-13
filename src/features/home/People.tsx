/**
 * 과목 판(SubjectCard) 안의 "함께 만드는 사람 · 그룹" 칸 (2026-12-12 역할 층: 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생).
 * - 주인: 이메일로 함께 만드는 사람을 넣고 뺀다. 내 과목을 내가 든 그룹에 넣는다(그룹 사람은 공개 승인 없이 읽기만).
 * - 함께 만드는 사람: 누가 같이 만드는지 보고, 스스로 나갈 수 있다.
 * 발표판에서는 둘 다 숨김(app/features.ts): 함께 만드는 사람은 FEATURES.coMakers, 그룹 고르기는 FEATURES.groups로 따로 켠다 (2026-12-13).
 * 사람은 닉네임만 보인다(서버가 실명 · 이메일을 보내지 않는다). 주인은 글자 대신 왕관 아이콘.
 */
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, X } from 'lucide-react';
import { FEATURES } from '../../app/features';
import { useData } from '../../data/DataProvider';
import type { Id, Subject } from '../../types/schema';
import { Button, Loading, Skel, useToast } from '../../ui';
import { GROUPS_KEY, membersKey } from './peopleKeys';

export function People({ subject, owner, userId, onLeft }: {
  subject: Subject;
  /** 내가 이 과목 주인인가 (아니면 함께 만드는 사람) */
  owner: boolean;
  userId?: Id;
  /** 스스로 나간 뒤 — 판을 닫는다(더는 고칠 수 없다) */
  onLeft: () => void;
}) {
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const members = useQuery({ queryKey: membersKey(subject.id), queryFn: () => port.listSubjectMembers(subject.id), enabled: FEATURES.coMakers });
  const groups = useQuery({ queryKey: GROUPS_KEY, queryFn: () => port.listGroups(), enabled: owner && FEATURES.groups });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  /** 나가기 전에 한 번 묻는다 — 판(dialog) 안이라 창을 겹치지 않고 그 자리에서 묻는다 */
  const [asking, setAsking] = useState(false);

  async function run(f: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try {
      const done = await f();
      await Promise.all([client.invalidateQueries({ queryKey: membersKey(subject.id) }), client.invalidateQueries({ queryKey: GROUPS_KEY })]);
      toast(done);
    } catch (e) {
      toast((e as { userMessage?: string; message?: string }).userMessage ?? (e as Error).message ?? '바꾸지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const e = email.trim();
    if (!e) return;
    void run(async () => {
      const m = await port.addSubjectMember(subject.id, e);
      setEmail('');
      return `${m.nickname}님이 함께 만들어요`;
    });
  }

  function leave() {
    if (!userId) return;
    void run(async () => {
      await port.removeSubjectMember(subject.id, userId);
      await client.invalidateQueries();
      onLeft();
      return `${subject.name}에서 나왔어요`;
    });
  }

  function pickGroup(groupId: string) {
    void run(async () => {
      await port.setSubjectGroup(subject.id, groupId || null);
      await client.invalidateQueries();
      const name = groups.data?.find((g) => g.id === groupId)?.name;
      return name ? `${name} 그룹 사람들이 이 과목을 봐요` : '그룹에서 뺐어요';
    });
  }

  return (
    <section className="mg-people" aria-labelledby="mg-people-h">
      <h3 id="mg-people-h">{FEATURES.coMakers ? '함께 만드는 사람' : '그룹'}</h3>
      {FEATURES.coMakers && <>
      <p className="hf-help">🪄 · 목차 · 글 · 시험을 같이 고쳐요. 지우기 · 공개 신청 · 정보 · 사람 관리는 주인만.</p>
      {members.isPending && <Loading what="함께 만드는 사람"><Skel h={22} w="40%" /></Loading>}
      <ul className="mg-people-list">
        {(members.data ?? []).map((m) => (
          <li key={m.userId}>
            {m.role === 'owner' && <Crown size={13} aria-label="주인" className="mg-crown" />}
            <span>{m.nickname}</span>
            {owner && m.role === 'editor' && (
              <button className="mg-x" disabled={busy} onClick={() => void run(async () => { await port.removeSubjectMember(subject.id, m.userId); return `${m.nickname}님을 뺐어요`; })}
                aria-label={`${m.nickname} 빼기`} title="빼기"><X size={13} aria-hidden /></button>
            )}
          </li>
        ))}
      </ul>
      {owner ? (
        <form className="mg-people-add" onSubmit={add}>
          <input className="ui-input" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="친구 아주대 이메일" aria-label="함께 만들 친구의 아주대 이메일" disabled={busy} />
          <Button type="submit" size="small" disabled={busy || !email.trim()}>넣기</Button>
        </form>
      ) : asking ? (
        <div className="mg-leave-ask" role="group" aria-label="이 과목에서 나갈지 묻기">
          <p>이 과목에서 나갈까요? 다시 함께 만들려면 주인이 넣어 줘야 해요.</p>
          <Button size="small" variant="danger" disabled={busy || !userId} onClick={leave}>나가기</Button>
          <Button size="small" variant="ghost" disabled={busy} onClick={() => setAsking(false)}>취소</Button>
        </div>
      ) : (
        <Button size="small" variant="ghost" disabled={busy || !userId} onClick={() => setAsking(true)}>이 과목에서 나가기</Button>
      )}
      </>}
      {FEATURES.groups && owner && (
        <label className="mg-group">
          <span>그룹</span>
          <select value={subject.groupId ?? ''} disabled={busy || groups.isPending} onChange={(e) => pickGroup(e.target.value)} aria-label="이 과목을 보여 줄 그룹">
            <option value="">없음</option>
            {(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
