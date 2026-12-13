/**
 * ⚙️ 🎧 목소리 (사용자 2026-12-12)
 * - 쌤 목소리 모델(약 400MB)은 여기서 "받기"를 눌러야 받는다. 🎧는 받지 않고, 받아 둔 모델이 있을 때만 쌤 목소리로 읽는다(없으면 기기 목소리).
 *   받는 동안은 진행 막대, 받은 뒤에는 "지우기"(저장 공간을 돌려받기).
 * - 목소리: 기본은 "쌤마다"(딱쌤 · 다정쌤 · 야야쌤이 각자 목소리). 하나를 고르면 모든 쌤 설명을 그 목소리로 읽는다.
 *   모델이 있으면 누를 때 그 목소리로 짧게 들려준다. 모델이 없으면 고르기만 하고 들려주지 않는다 — 기기 목소리는 고른 목소리와 달라 헷갈린다.
 */
import { useEffect, useRef, useState } from 'react';
import type { PetVoice } from '../../../types/schema';
import { PETS } from './pets';
import { SPEAKERS, TEACHER_SPEAKER, loadSpeaker, saveSpeaker, speakerFor, type SpeakerId } from './ttsVoices';
import { speechUrl, unlock } from './ttsAudio';
import { deleteModel, downloadModel, hasSavedModel, modelSettled, modelUnsaved, modelView, onModel, openSavedModel, takeGuide, type ModelView } from './tts/modelVoice';
import { useSampleMode } from '../../../ui/sample';
import './TtsVoicePick.css';

export function TtsVoicePick({ voice }: { voice: PetVoice }) {
  const [speaker, setSpeaker] = useState<SpeakerId | null>(loadSpeaker);
  const [model, setModel] = useState<ModelView>(modelView);
  const [saved, setSaved] = useState<boolean | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const row = useRef<HTMLDivElement | null>(null);
  const [nudge, setNudge] = useState(false);
  // 로그인 전 둘러보기에서는 약 400MB 받기를 권하지 않는다 (이미 받아 둔 기기면 그대로 쓴다)
  const sample = useSampleMode();

  // 🎧가 보낸 안내: 이 줄을 보이게 하고 받기 버튼을 반짝 — 설정이 이미 열려 있으면 신호로, 새로 열렸으면 그려질 때 받는다
  useEffect(() => {
    const show = () => {
      if (!takeGuide()) return;
      setNudge(true);
      requestAnimationFrame(() => row.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    };
    show();
    window.addEventListener('wingwing:open-settings', show);
    return () => window.removeEventListener('wingwing:open-settings', show);
  }, []);
  // 받기 버튼은 저장 여부를 안 뒤에 그려지니, 그때 키보드 초점을 옮긴다 (Enter 한 번으로 받기)
  useEffect(() => {
    if (nudge && saved === false) row.current?.querySelector<HTMLButtonElement>('.tts-model-btn')?.focus({ preventScroll: true });
  }, [nudge, saved]);

  useEffect(() => {
    let live = true;
    const t = turn;
    const au = audio;
    hasSavedModel().then((has) => { if (live) setSaved(has); });
    const off = onModel((v) => {
      setModel(v);
      if (v.state === 'ready') setSaved(!modelUnsaved()); // 받았지만 두지 못했으면 받기를 다시 보인다
      if (v.state === 'missing') setSaved(false);
    });
    return () => { live = false; off(); t.current++; au.current?.pause(); };
  }, []);

  function hear(my = ++turn.current) {
    const a = audio.current;
    if (!a || turn.current !== my) return;
    const sample = `안녕하세요, ${PETS[voice].name}이에요. 이 목소리로 읽어 드릴게요.`;
    speechUrl(sample, speakerFor(voice), true).then((url) => {
      if (turn.current !== my) return;
      a.src = url;
      a.play().catch(() => undefined);
    }, () => undefined);
  }

  function pick(id: SpeakerId | null) {
    saveSpeaker(id);
    setSpeaker(id);
    if ((!saved && model.state !== 'ready') || typeof Audio === 'undefined') return;
    audio.current ??= new Audio();
    unlock(audio.current); // 누른 순간에 — 만든 뒤 틀 수 있게
    if (model.state === 'ready') { hear(); return; }
    // 받아 둔 모델을 꺼내는 몇 초 — 다 꺼내면 마지막에 누른 목소리로 들려준다(다시 누르지 않아도)
    const my = ++turn.current;
    openSavedModel();
    void modelSettled().then((ok) => { if (ok) hear(my); });
  }

  const downloading = model.state === 'loading' && model.downloading;
  const pct = model.total ? Math.round((model.done / model.total) * 100) : 0;
  const mine = TEACHER_SPEAKER[voice];
  // 샘플에서 아직 안 받았으면: 받기 버튼 없이 로그인 뒤에 받는다고만
  const later = sample && !saved && !downloading;
  return (
    <>
      <div className={`set-onoff ${nudge ? 'tts-nudge' : ''}`} ref={row} onAnimationEnd={() => setNudge(false)}>
        <span>
          <strong>🎧 쌤 목소리</strong>
          <small>{later ? '로그인하면 받아 쓸 수 있어요. 지금은 기기 목소리로 읽어요' : '한 번 받아 두면(약 400MB) 🎧가 고른 목소리로 읽어요. 안 받으면 기기 목소리'}</small>
        </span>
        {later ? null : downloading
          ? <span className="tts-progress" role="progressbar" aria-label="쌤 목소리 받기" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${Math.max(4, pct)}%` }} /></span>
          : saved
            ? <button type="button" className="tts-model-btn" onClick={() => { void deleteModel(); }}>지우기</button>
            : saved === false && <button type="button" className="tts-model-btn on" onClick={downloadModel}>받기</button>}
      </div>
      <div className="tts-voices" role="radiogroup" aria-label="듣기 목소리">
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
