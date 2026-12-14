import { expect, test } from 'vitest';
import { AUDIO_REV, audioKey } from './audioStore';
import { MODEL_CACHE, STEPS } from './protocol';

const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

test('🎧 시험 전에는 소리 열쇠가 예전 그대로 — 학생들이 만들어 둔 소리를 버리지 않는다. 모델 저장소 이름도 그대로(400MB를 다시 받지 않는다)', async () => {
  expect(AUDIO_REV).toBe(1);
  expect(await audioKey('F1', '안녕하세요')).toBe(await sha(`${MODEL_CACHE}|${STEPS}|F1|안녕하세요`));
  expect(MODEL_CACHE).toBe('wingwing-tts-supertonic3-v1');
});
