/**
 * 1열 맨 아래 🪄 마술봉 하나에서 여는 자료 메뉴: 📦 자료 보관함 · 🦴 뼈대 생성 · 🪄 설명 보충.
 * 지금 상태(자료·기록 수, 반영 대기)를 보고 다음에 누를 것을 파랗게 표시한다.
 */
import type { SubjectSnapshot } from '../../types/schema';
import { Modal } from '../../ui';

export type HubChoice = 'vault' | 'material' | 'lecture';

export function MagicHub({ snap, waiting, onPick, onClose }: { snap: SubjectSnapshot; waiting: number; onPick: (c: HubChoice) => void; onClose: () => void }) {
  const hasTree = snap.nodes.length > 0;
  const hasMaterials = snap.materials.length > 0;
  // 다음에 할 일: 자료 없음 → 보관함, 뼈대 없음 → 뼈대, 대기 기록 → 보충
  const next: HubChoice = !hasMaterials && !hasTree ? 'vault' : !hasTree ? 'material' : waiting ? 'lecture' : 'vault';
  const items: { id: HubChoice; title: string; desc: string; state: string; disabled?: boolean }[] = [
    { id: 'vault', title: '📦 자료 보관함', desc: '강의노트 PDF·텍스트, 날짜별 녹음 전사본·라이브 메모를 넣어 둬요', state: `자료 ${snap.materials.length} · 수업 기록 ${snap.lectures.length}` },
    { id: 'material', title: '🦴 뼈대 생성', desc: '보관함의 강의노트로 목차·설명·개념을 한 번에 만들어요', state: hasMaterials ? (hasTree ? '이어서 새 단원 추가' : '자료가 준비됐어요') : '보관함에 강의노트를 먼저 넣어요', disabled: !hasMaterials },
    { id: 'lecture', title: '🪄 설명 보충', desc: '날짜별 수업 기록으로 해당 단원의 설명·개념을 보강해요', state: waiting ? `반영 대기 ${waiting}건` : snap.lectures.length ? '모두 반영됨' : '보관함에 수업 기록을 넣으면 켜져요', disabled: !hasTree || !snap.lectures.length },
  ];
  return (
    <Modal open title="🪄 마술봉" onClose={onClose}>
      <div className="hub">
        {items.map((it) => (
          <button key={it.id} className={`hub-card ${next === it.id && !it.disabled ? 'next' : ''}`} disabled={it.disabled} onClick={() => onPick(it.id)}>
            <strong>{it.title}</strong>
            <span>{it.desc}</span>
            <em>{it.state}</em>
          </button>
        ))}
      </div>
    </Modal>
  );
}
