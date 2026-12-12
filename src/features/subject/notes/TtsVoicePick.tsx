/**
 * ⚙️ 🎧 목소리 고르기 (사용자 2026-12-12): 기본은 "쌤마다"(딱쌤 · 다정쌤 · 야야쌤이 각자 목소리). 하나를 고르면 모든 쌤 설명을 그 목소리로 읽는다.
 * 누르면 그 목소리로 짧게 들려준다 — 이름만 보고는 어떤 소리인지 모르니까.
 * 목소리는 이 브라우저 안의 모델이 만든다(tts/). 모델을 아직 안 받았으면 누를 때 받기 시작하고, 받는 동안 고른 칸이 숨 쉬듯 깜빡이다가 준비되면 들려준다.
 * 브라우저 목소리로 대신 들려주지 않는다 — 고른 목소리와 다른 소리라 헷갈린다.
 */
import { useEffect, useRef, useState } from 'react';
import type { PetVoice } from '../../../types/schema';
import { PETS } from './pets';
import { SPEAKERS, TEACHER_SPEAKER, loadSpeaker, saveSpeaker, speakerFor, type SpeakerId } from './ttsVoices';
import { speechUrl, unlock } from './ttsAudio';
import { modelState, onModelState, warmModel, type ModelState } from './tts/modelVoice';
import './TtsVoicePick.css';

export function TtsVoicePick({ voice }: { voice: PetVoice }) {
  const [speaker, setSpeaker] = useState<SpeakerId | null>(loadSpeaker);
  const [model, setModel] = useState<ModelState>(modelState);
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const pending = useRef(false); // 모델을 받는 동안 누른 미리 듣기 — 준비되면 들려준다
  useEffect(() => () => { turn.current++; audio.current?.pause(); }, []);

  function play() {
    const my = ++turn.current;
    const a = audio.current;
    if (!a) return;
    const sample = `안녕하세요, ${PETS[voice].name}이에요. 이 목소리로 읽어 드릴게요.`;
    speechUrl(sample, speakerFor(voice)).then((url) => {
      if (turn.current !== my) return;
      a.src = url;
      a.play().catch(() => undefined);
    }, () => undefined);
  }
  useEffect(() => onModelState((s) => {
    setModel(s);
    if (s === 'ready' && pending.current) { pending.current = false; play(); }
    // play는 ref · 고른 값만 읽는다 — 구독은 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  function pick(id: SpeakerId | null) {
    saveSpeaker(id);
    setSpeaker(id);
    if (typeof Audio === 'undefined') return;
    audio.current ??= new Audio();
    unlock(audio.current); // 누른 순간에 — 만든 뒤 틀 수 있게
    if (modelState() === 'ready') play();
    else { pending.current = true; warmModel(); }
  }

  const mine = TEACHER_SPEAKER[voice];
  const busy = model === 'loading';
  return (
    <>
      <p className="set-label">🎧 목소리 <small className="muted">누르면 들려줘요 · 처음 한 번 약 400MB를 받아요</small></p>
      <div className="tts-voices" role="radiogroup" aria-label="듣기 목소리" aria-busy={busy}>
        <button type="button" role="radio" aria-checked={speaker === null} className={speaker === null ? 'on' : ''} onClick={() => pick(null)}>
          쌤마다<small>쌤 목소리</small>
        </button>
        {SPEAKERS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={speaker === s.id} className={speaker === s.id ? 'on' : ''} onClick={() => pick(s.id)}>
            {s.label}<small>{s.id === mine ? `${PETS[voice].name} 기본` : s.who}</small>
          </button>
        ))}
      </div>
    </>
  );
}
