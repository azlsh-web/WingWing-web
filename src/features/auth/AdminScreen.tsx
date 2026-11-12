/** 관리자: 가입 요청(대기 목록 · 승인 · 거절)과 과목 공개 켜기·끄기 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { queryKeys, useAuth, useSubjects } from '../../data/DataProvider';
import type { AccessStatus, Profile } from '../../types/auth';
import type { Subject } from '../../types/schema';
import { Button, Chip, Modal, useToast } from '../../ui';

const STATUS_LABEL: Record<AccessStatus, string> = { pending: '대기', approved: '승인됨', rejected: '거절됨' };
const TABS: { key: AccessStatus | 'all'; label: string }[] = [
  { key: 'pending', label: '대기' },
  { key: 'approved', label: '승인됨' },
  { key: 'rejected', label: '거절됨' },
];

export function AdminScreen({ open, onClose }: { open: boolean; onClose: () => void }) {
  const auth = useAuth()!;
  const api = auth.api!;
  const toast = useToast();
  const client = useQueryClient();
  const [tab, setTab] = useState<AccessStatus>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);

  const requests = useQuery({ queryKey: ['access-requests', tab], queryFn: () => api.listAccessRequests(tab), enabled: open });
  const { data: subjects = [] } = useSubjects();

  async function review(p: Profile, action: 'approve' | 'reject') {
    setBusyId(p.id);
    try {
      const { changed } = await api.review(p.id, action);
      const who = p.displayName || p.email || '이 계정';
      toast(changed ? `${who}: ${action === 'approve' ? '승인했어요' : '거절했어요'}` : `${who}: 이미 처리돼 있어요`);
      await client.invalidateQueries({ queryKey: ['access-requests'] });
    } catch (e) {
      toast(e instanceof Error ? e.message : '처리하지 못했어요', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function publish(s: Subject, published: boolean) {
    setBusyId(s.id);
    try {
      await api.setPublished(s.id, published);
      await client.invalidateQueries({ queryKey: queryKeys.subjects });
    } catch (e) {
      toast(e instanceof Error ? e.message : '바꾸지 못했어요', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal open={open} title="가입 승인 · 과목 공개" onClose={onClose} actions={<Button onClick={onClose}>닫기</Button>}>
      <section className="admin-section" aria-labelledby="admin-requests">
        <h3 id="admin-requests">가입 요청</h3>
        <div className="admin-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`admin-tab ${tab === t.key ? 'on' : ''}`}
              onClick={() => setTab(t.key as AccessStatus)}>
              {t.label}
            </button>
          ))}
        </div>
        {requests.isPending ? (
          <p className="muted">불러오는 중…</p>
        ) : requests.error ? (
          <p className="auth-error" role="alert">{requests.error.message}</p>
        ) : !requests.data?.length ? (
          <p className="muted">{tab === 'pending' ? '기다리는 요청이 없어요.' : '없어요.'}</p>
        ) : (
          <ul className="admin-list">
            {requests.data.map((p) => (
              <li key={p.id} className="admin-item">
                <div className="admin-who">
                  <strong>{p.displayName || '(이름 없음)'}</strong>
                  <span className="muted">{p.email}</span>
                  <span className="muted admin-when">{new Date(p.createdAt).toLocaleString('ko-KR')} 가입</span>
                </div>
                <Chip tone={p.status === 'approved' ? 'ok' : p.status === 'rejected' ? 'warn' : 'default'}>
                  {p.role === 'admin' ? '관리자' : STATUS_LABEL[p.status]}
                </Chip>
                {p.role !== 'admin' && (
                  <div className="auth-row">
                    {p.status !== 'approved' && <Button size="small" variant="primary" disabled={busyId === p.id} onClick={() => void review(p, 'approve')}>승인</Button>}
                    {p.status !== 'rejected' && <Button size="small" variant="danger" disabled={busyId === p.id} onClick={() => void review(p, 'reject')}>{p.status === 'approved' ? '승인 취소' : '거절'}</Button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-section" aria-labelledby="admin-publish">
        <h3 id="admin-publish">과목 공개</h3>
        <p className="muted">켠 과목만 승인된 사람이 볼 수 있어요. 보기와 자기 풀이·펜 표시만 되고 내용은 못 고쳐요.</p>
        {!subjects.length ? (
          <p className="muted">과목이 없어요.</p>
        ) : (
          <ul className="admin-list">
            {subjects.map((s) => {
              const on = (s as Subject & { published?: boolean }).published === true;
              return (
                <li key={s.id} className="admin-item">
                  <div className="admin-who"><strong>{s.name}</strong></div>
                  <label className="admin-switch">
                    <input type="checkbox" checked={on} disabled={busyId === s.id} onChange={(e) => void publish(s, e.target.checked)} />
                    <span>{on ? '공개' : '비공개'}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Modal>
  );
}
