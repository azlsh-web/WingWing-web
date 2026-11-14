/**
 * 펫쌤 캐릭터 — 설명 목소리마다 얼굴·이름이 있다 (의인화). 그림은 public/pets/<목소리>.svg.
 * 딱쌤 = 짧고 또렷한 존댓말, 다정쌤 = 묻고 기다리는 존댓말, 야야쌤 = 친구 반말.
 */
import type { PetVoice } from '../../../types/schema';
import { PETS } from './pets';

export function PetFace({ voice, size = 28, title }: { voice: PetVoice; size?: number; title?: string }) {
  const p = PETS[voice];
  return <img className={`pet-face pet-${voice}`} src={p.img} width={size} height={size} alt={title ?? p.name} title={title ?? p.name} draggable={false} />;
}
