/**
 * 🎧 장을 펴 둔 동안 쌤 목소리를 조용히 미리 만든다 (사용자 2026-12-13 "티 안 나게 미리 받아 두고 저장까지").
 * 폰은 문장 만드는 시간이 읽는 시간보다 길어 2배속이면 듣는 순간 만들기로는 따라잡힌다 — 듣기 전에 쌓아 둔다.
 * - ⚙️에서 모델을 받아 둔 사람만. 노트를 펴고 잠시(START_DELAY) 머문 뒤 시작한다(스쳐 지나가는 화면에서 모델을 꺼내지 않게).
 * - 앞 분량이 다 남아 있으면 모델을 꺼내지 않는다 — 만들 것이 처음 생겼을 때 꺼낸다(폰 메모리).
 * - 지금 보는 곳(듣는 중이면 읽는 문장)부터 앞으로 AHEAD_SECONDS 분량만 — 2배속으로 30분 이어 들어도 안 끊길 만큼(사용자 승인 1시간 · 100MB).
 * - 한 번에 한 문장만 모델 줄 맨 뒤에 맡긴다: 듣기가 맡긴 문장이 늘 먼저고, 화면을 떠나면 바로 멈춘다.
 * - 화면이 숨겨지면(다른 탭 · 화면 꺼짐) 쉰다.
 */
import { hasSavedModel, modelSettled, openSavedModel } from './tts/modelVoice';
import { dropPending, fetchRemoteOne, hasSpeech, prebuildOne } from './ttsAudio';
import { remoteOn } from './tts/remoteAudio';

export type PrebuildLine = { text: string; speaker: string };

/** 앞서 만들 양: 1배속 기준 1시간 */
export const AHEAD_SECONDS = 60 * 60;
/** 쌤 목소리 1배속(1.05)의 대략 빠르기 — 한국어 글자(띄어쓰기 포함) 약 6자에 1초 (2026-12-13 실측 70자 11.5초) */
const CHARS_PER_SECOND = 6;
const START_DELAY = 3000;
/** 앞이 다 차 있을 때 다시 볼 간격 — 스크롤로 보는 곳이 바뀌었을 수 있다 */
const IDLE = 5000;
/** 글이 바뀌었을 수 있어(✏️ 고치기) 이만큼 만들 때마다(또는 쉴 때마다) 문장 목록을 다시 읽는다 */
const REREAD = 20;
/** Storage에 미리 만든 소리는 보는 곳부터 이만큼만 기기에 받아 둔다 — 첫 소리를 바로 내려고. 더 앞은 듣는 중에 3문장씩 받는다(데이터 아끼기) */
const REMOTE_AHEAD = 30;

/** anchor부터 앞으로 seconds 분량 안의 문장 번호들 (지금 문장 포함) */
export function aheadRange(lines: readonly PrebuildLine[], anchor: number, seconds = AHEAD_SECONDS): number[] {
  const out: number[] = [];
  let budget = seconds * CHARS_PER_SECOND;
  for (let i = Math.max(0, anchor); i < lines.length && budget > 0; i++) {
    out.push(i);
    budget -= lines[i]!.text.length;
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
const shown = () => new Promise<void>((r) => {
  const on = () => { if (!hidden()) { document.removeEventListener('visibilitychange', on); r(); } };
  document.addEventListener('visibilitychange', on);
});

let run = 0;

/** 미리 만들기를 시작한다. 돌려준 함수로 멈춘다(화면을 떠나거나 범위가 바뀔 때) */
export function startPrebuild(src: { lines: () => PrebuildLine[]; anchor: () => number }): () => void {
  const my = ++run;
  const alive = () => run === my;
  void (async () => {
    await sleep(START_DELAY);
    // 모델을 받아 둔 사람은 만들고, 아니어도 이 과목에 미리 만든 소리가 있으면 받아 둔다
    const canMake = await hasSavedModel();
    if (!alive() || !(canMake || (await remoteOn()))) return;
    let opened = false;
    let lines = src.lines();
    let made = 0;
    while (alive()) {
      if (hidden()) { await shown(); continue; }
      if (made >= REREAD) { lines = src.lines(); made = 0; }
      let did = false;
      for (const [j, i] of aheadRange(lines, src.anchor()).entries()) {
        if (!alive() || hidden()) break;
        const line = lines[i]!;
        try {
          if (j < REMOTE_AHEAD && (await fetchRemoteOne(line.text, line.speaker))) continue;
          if (await hasSpeech(line.text, line.speaker)) continue;
          if (!canMake) continue; // 모델이 없으면 받을 것만 받는다 — 나머지는 듣는 순간 기기 목소리
          if (!opened) {
            openSavedModel();
            if (!(await modelSettled())) return;
            opened = true;
          }
          if (!alive()) return;
          did = await prebuildOne(line.text, line.speaker);
        } catch {
          // 건너뛰기 · 모델 멈춤으로 버려졌다 — 잠시 쉬고 다시 본다
          break;
        }
        // 새로 만들었으면 보는 곳을 다시 본다 — 스크롤하거나 듣기가 앞서가면 그 앞부터. 이미 있던 문장은 지나간다
        if (did) { made++; break; }
      }
      // 할 게 없으면 쉬었다가 목록을 다시 읽는다 — 처음엔 글이 아직 안 그려졌거나(빈 목록), 그사이 글을 고쳤을 수 있다
      if (!did) { await sleep(IDLE); made = REREAD; }
    }
  })();
  return () => {
    if (run !== my) return; // 이미 새 범위가 시작됐으면 그쪽 몫은 건드리지 않는다
    run++;
    dropPending(true);
  };
}
