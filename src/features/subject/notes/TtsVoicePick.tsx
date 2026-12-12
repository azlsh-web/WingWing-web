/**
 * ⚙️ 🎧 목소리 고르기 (사용자 2026-12-12): 기본은 "쌤마다"(딱쌤 · 다정쌤 · 야야쌤이 각자 목소리). 하나를 고르면 모든 쌤 설명을 그 목소리로 읽는다.
 * 누르면 그 목소리로 짧게 들려준다 — 이름만 보고는 어떤 소리인지 모르니까. 서버 목소리를 못 받으면 브라우저 목소리로 들려준다.
 */
import { useEffect, useRef, useState } from 'react';
import type { PetVoice } from '../../../types/schema';
import { useData } from '../../../data/DataProvider';
import { PETS } from './pets';
import { SPEAKERS, TEACHER_SPEAKER, loadSpeaker, saveSpeaker, type SpeakerId } from './ttsVoices';
import { speechUrl, unlock } from './ttsAudio';
import './TtsVoicePick.css';

export function TtsVoicePick({ voice }: { voice: PetVoice }) {
  const port = useData();
  const [speaker, setSpeaker] = useState<SpeakerId | null>(loadSpeaker);
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  useEffect(() => () => { turn.current++; audio.current?.pause(); }, []);

  function hear(id: SpeakerId | null) {
    const my = ++turn.current;
    const sample = `안녕하세요, ${PETS[voice].name}이에요. 이 목소리로 읽어 드릴게요.`;
    if (typeof Audio === 'undefined') return;
    const a = (audio.current ??= new Audio());
    unlock(a); // 누른 순간에 — 받은 뒤 틀 수 있게
    const byBrowser = () => {
      if (turn.current !== my || !('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(sample);
      u.lang = 'ko-KR';
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    };
    speechUrl(port, sample, voice, id).then((url) => {
      if (turn.current !== my) return;
      a.src = url;
      a.play().catch(byBrowser);
    }, byBrowser);
  }
  function pick(id: SpeakerId | null) {
    saveSpeaker(id);
    setSpeaker(id);
    hear(id);
  }

  const mine = TEACHER_SPEAKER[voice];
  return (
    <>
      <p className="set-label">🎧 목소리 <small className="muted">이 기기만 · 누르면 들려줘요</small></p>
      <div className="tts-voices" role="radiogroup" aria-label="듣기 목소리">
        <button type="button" role="radio" aria-checked={speaker === null} className={speaker === null ? 'on' : ''} onClick={() => pick(null)}>
          쌤마다<small>쌤 목소리</small>
        </button>
        {SPEAKERS.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={speaker === s.id} className={speaker === s.id ? 'on' : ''} onClick={() => pick(s.id)}>
            {s.label}<small>{s.id === mine ? `${PETS[voice].name} 기본` : s.id}</small>
          </button>
        ))}
      </div>
    </>
  );
}
