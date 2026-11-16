/**
 * 문제 풀이를 나갈 때 묻는 팝업 — 어느 버튼(🏠·목차·📒·⚔️·⚙️·📖·×)으로 나가든 같은 안내, 같은 기능.
 * [나가기]는 풀이만 끝내고 개념 화면으로 돌아간다. [나가기] 왼쪽, [계속 풀기] 오른쪽.
 */
import type { PetVoice } from '../../../types/schema';
import { DEFAULT_VOICE } from '../../../types/schema';
import { Button, Modal } from '../../../ui';
import { PetFace } from '../notes/Pet';
import { PETS } from '../notes/pets';
import { useSubjectView } from '../notes/view';

// 펫쌤 말투대로 (딱쌤·다정쌤 존댓말, 야야쌤 반말)
const SAY: Record<PetVoice, string> = {
  ttak: '나가면 풀던 문제는 여기서 멈춰요. 푼 문제 기록은 남아요.',
  dajeong: '여기서 멈춰도 괜찮아요. 지금까지 푼 기록은 남아 있어요.',
  yaya: '벌써 가? 푼 건 기록에 남아.',
};

export function LeaveSolve({ open, onStay, onLeave }: { open: boolean; onStay: () => void; onLeave: () => void }) {
  const voice = useSubjectView().voice ?? DEFAULT_VOICE;
  return (
    <Modal open={open} title="문제 풀이를 나갈까요?" onClose={onStay}
      actions={<><Button onClick={onLeave}>나가기</Button><Button variant="primary" onClick={onStay}>계속 풀기</Button></>}>
      <div className="leave-pet">
        <PetFace voice={voice} size={48} />
        <p className="leave-bubble"><b>{PETS[voice].name}</b><br />{SAY[voice]}</p>
      </div>
    </Modal>
  );
}
