/** 펫쌤 캐릭터 이름·소개·그림 (목소리별). 말투 규칙은 tools/workflow/지시서/펫쌤.md */
import type { PetVoice } from '../../../types/schema';

export const PETS: Record<PetVoice, {
  name: string;
  tagline: string;
  img: string;
  snack: { name: string; img: string };
}> = {
  ttak: {
    name: '딱쌤', tagline: '필요한 걸 짧고 또렷하게 짚어 드려요', img: '/pets/ttak.svg',
    snack: { name: '생쥐', img: '/pets/snacks/ttak.svg' },
  },
  dajeong: {
    name: '다정쌤', tagline: '같이 생각하면서 하나씩 풀어 봐요', img: '/pets/dajeong.svg',
    snack: { name: '당근', img: '/pets/snacks/dajeong.svg' },
  },
  yaya: {
    name: '야야쌤', tagline: '야, 이 얘기 들어 봐', img: '/pets/yaya.svg',
    snack: { name: '뼈다귀 비스킷', img: '/pets/snacks/yaya.svg' },
  },
};
