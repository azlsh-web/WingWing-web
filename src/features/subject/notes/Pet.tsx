/**
 * 펫쌤 캐릭터 — 설명 목소리마다 얼굴·이름이 있다 (의인화). 그림은 public/pets/<목소리>.png.
 * 📘 차근쌤 = 존댓말로 차근차근, 🔥 번쩍쌤 = 반말로 신나게.
 */
import type { PetVoice } from '../../../types/schema';
import { PETS } from './pets';

export function PetFace({ voice, size = 28, title }: { voice: PetVoice; size?: number; title?: string }) {
  const p = PETS[voice];
  return <img className={`pet-face pet-${voice}`} src={p.img} width={size} height={size} alt={title ?? p.name} title={title ?? p.name} draggable={false} />;
}
