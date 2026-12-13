/**
 * 홈 ＋ → '과목 추가' 팝업 (2026-12-08 DECISIONS 205): 맨 위 [새 과목 만들기], 그 아래 🔍 공개 과목 담기.
 *   공개 과목은 홈에 저절로 뜨지 않는다 — 여기서 골라 담아야 내 홈에 보이고, 다시 누르면 뺀다(사람마다 DB에 저장).
 *   담았는지는 글자 대신 오른쪽 버튼 모양으로: ＋ = 담기, ✓(초록) = 담음(누르면 빼기).
 *   찾기는 화면에서 이름 · 과목 코드 · 교수 · 주인으로 거른다(공개 과목은 많지 않다).
 *   내가 함께 만드는 과목은 담기 버튼 대신 '함께 만드는 중'(이미 내 홈에 있다).
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import { subjectTerm, termShort } from '../../core';
import { queryKeys, useData } from '../../data/DataProvider';
import type { PublicSubject } from '../../data/port';
import { Loading, Modal, SkelRows, useToast } from '../../ui';

const PUBLIC_KEY = ['public-subjects'] as const;
const words = (x: PublicSubject) => [x.name, x.code, x.section, x.professor, x.ownerName].filter(Boolean).join(' ').toLowerCase();

/** onCreate가 없으면 [새 과목 만들기]를 숨긴다 — 발표판(P1)은 공개 과목 담기만 (FEATURES.magic, 2026-12-13) */
export function AddSubject({ onClose, onCreate }: { onClose: () => void; onCreate?: () => void }) {
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: PUBLIC_KEY, queryFn: () => port.listPublicSubjects() });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list.data ?? []).filter((x) => terms.every((t) => words(x).includes(t)));

  async function toggle(x: PublicSubject) {
    if (busy) return;
    setBusy(x.id);
    try {
      await port.setShelf(x.id, !x.added);
      // 목록의 ✓를 바로 바꾸고, 홈 과목(달력 포함)은 다시 읽는다
      client.setQueryData<PublicSubject[]>(PUBLIC_KEY, (rows) => rows?.map((r) => (r.id === x.id ? { ...r, added: !x.added } : r)));
      await client.invalidateQueries({ queryKey: queryKeys.subjects });
      toast(x.added ? `${x.name}: 홈에서 뺐어요` : `${x.name}: 홈에 담았어요`);
    } catch (e) {
      toast((e as { userMessage?: string }).userMessage ?? '바꾸지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal open title="과목 추가" onClose={onClose}>
      <div className="as-panel">
        {onCreate && <button className="as-new" onClick={onCreate}><Plus size={16} aria-hidden /><span>새 과목 만들기</span></button>}
        <input className="as-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60}
          placeholder="🔍 공개 과목 찾기 (이름 · 교수 · 주인)" aria-label="공개 과목 찾기" />
        {list.isPending ? (
          <Loading what="공개 과목"><SkelRows n={3} /></Loading>
        ) : list.error ? (
          <p className="muted" role="alert">공개 과목을 불러오지 못했어요.</p>
        ) : !shown.length ? (
          <p className="muted">{list.data?.length ? '찾는 공개 과목이 없어요.' : '아직 공개된 과목이 없어요.'}</p>
        ) : (
          <ul className="as-list" aria-label="공개 과목">
            {shown.map((x) => {
              const meta = [termShort(subjectTerm(x)), x.professor, `✍️ ${x.ownerName}`].filter(Boolean).join(' · ');
              return (
                <li key={x.id} className="as-item">
                  <span className="as-text"><strong>{x.name}</strong><small className="muted">{meta}</small></span>
                  {x.editing ? (
                    // 함께 만드는 과목은 이미 내 홈에 있다 — 담기 대신 글로 알린다
                    <span className="as-editing" title="이미 내 홈에 있어요">함께 만드는 중</span>
                  ) : (
                    <button className={`as-toggle ${x.added ? 'on' : ''}`} disabled={busy === x.id} onClick={() => void toggle(x)}
                      aria-pressed={x.added} aria-label={x.added ? `${x.name} 홈에서 빼기` : `${x.name} 홈에 담기`} title={x.added ? '담음 · 누르면 홈에서 빼요' : '홈에 담기'}>
                      {x.added ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
