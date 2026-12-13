/**
 * 과목 주인 판 — 문이 둘이다: 홈 카드의 ✎, 과목 안 ⚙ '과목 관리' (판 하나, 문 둘 — 사용자 2026-12-08).
 * 판(SubjectCard)에 필요한 것(과목 전체 · 순서 · 지우기)을 여기서 모아, 어느 문으로 열든 같은 판이 된다.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { subjectTerm, termKey } from '../../core';
import { useData, useSubjectCalendars, useSubjectSnapshot } from '../../data/DataProvider';
import type { Id } from '../../types/schema';
import { Button, Loading, Modal, SkelLines, useToast } from '../../ui';
import { SubjectCard } from './SubjectCard';
import { useNow } from './useNow';

export function SubjectManage({ subjectId, userId, onClose, onMagic, onDeleted }: {
  subjectId: Id;
  /** 로그인한 사람. 없으면(로그인 없는 개발용) 모든 과목이 내 과목 */
  userId?: Id;
  onClose: () => void;
  onMagic: (subjectId: Id) => void;
  /** 지운 뒤 — 과목 안에서 열었으면 홈으로 */
  onDeleted?: () => void;
}) {
  const { data: snap } = useSubjectSnapshot(subjectId);
  const { data: calendars = [] } = useSubjectCalendars();
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const now = useNow(30_000);

  // 순서는 같은 학기 내 과목끼리만 줄 세운다(서버가 남의 과목 순서를 받지 않는다)
  const here = calendars.find((x) => x.subject.id === subjectId);
  const term = here ? termKey(subjectTerm(here.subject)) : null;
  const mine = calendars.filter((x) => (!userId || x.subject.ownerId === userId) && termKey(subjectTerm(x.subject)) === term);
  const at = mine.findIndex((x) => x.subject.id === subjectId);

  async function move(dir: -1 | 1) {
    const ids = mine.map((x) => x.subject.id);
    const j = at + dir;
    if (at < 0 || j < 0 || j >= ids.length) return;
    [ids[at], ids[j]] = [ids[j]!, ids[at]!];
    try { await port.reorderSubjects(ids); await client.invalidateQueries(); }
    catch { toast('순서를 저장하지 못했어요.', 'error'); }
  }

  async function remove() {
    if (!snap) return;
    setBusy(true);
    try {
      await port.deleteSubject(subjectId);
      toast(`${snap.subject.name} 과목을 지웠어요.`);
      setDeleting(false);
      onClose();
      onDeleted?.();
      await client.invalidateQueries();
    } catch {
      toast('과목을 지우지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(false);
    }
  }

  // 과목 전체를 받는 동안: 판 모양(머리줄 · 달력 자리) 스켈레톤
  if (!snap) {
    return (
      <Modal open title={here?.subject.name ?? '과목 관리'} onClose={onClose} closeButton>
        <Loading what="과목 관리"><SkelLines n={8} /></Loading>
      </Modal>
    );
  }
  return (
    <>
      <SubjectCard key={snap.subject.id} snap={snap} now={now} onClose={onClose} onMagic={onMagic}
        owner={!userId || snap.subject.ownerId === userId} userId={userId}
        onMove={(dir) => void move(dir)} canPrev={at > 0} canNext={at >= 0 && at < mine.length - 1} onDelete={() => setDeleting(true)} />
      <Modal open={deleting} title="과목을 지울까요?" onClose={() => !busy && setDeleting(false)}
        actions={<>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(false)}>취소</Button>
          <Button variant="danger" disabled={busy} onClick={() => void remove()}>{busy ? '지우는 중…' : '영구히 지우기'}</Button>
        </>}>
        <p><strong>{snap.subject.name}</strong>의 목차·설명·포스트잇·문제·풀이 기록·자료·달력이 모두 지워져요. 되돌릴 수 없어요.</p>
      </Modal>
    </>
  );
}
