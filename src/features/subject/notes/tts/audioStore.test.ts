import { expect, test } from 'vitest';
import { AUDIO_REV, audioKey } from './audioStore';
import { MODEL_CACHE, STEPS } from './protocol';

const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

test('🎧 소리 열쇠에 담는 판이 들어간다 — 잘린 채 남은 옛 소리는 찾지 않는다. 모델 저장소 이름은 그대로(400MB를 다시 받지 않는다)', async () => {
  const key = await audioKey('F1', '안녕하세요');
  expect(key).toBe(await sha(`${MODEL_CACHE}|${STEPS}|${AUDIO_REV}|F1|안녕하세요`));
  expect(key).not.toBe(await sha(`${MODEL_CACHE}|${STEPS}|F1|안녕하세요`));
  expect(MODEL_CACHE).toBe('wingwing-tts-supertonic3-v1');
});
