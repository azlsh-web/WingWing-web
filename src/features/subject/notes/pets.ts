/** 펫쌤 캐릭터 이름·소개·그림 (목소리별) */
import type { PetVoice } from '../../../types/schema';

export const PETS: Record<PetVoice, { name: string; tagline: string; img: string }> = {
  textbook: { name: '차근쌤', tagline: '어려운 개념도 한 단계씩 풀어 드려요', img: '/pets/textbook.png' },
  hype: { name: '번쩍쌤', tagline: '귀에 쏙 들어오게 신나게 풀어 줄게!', img: '/pets/hype.png' },
};
