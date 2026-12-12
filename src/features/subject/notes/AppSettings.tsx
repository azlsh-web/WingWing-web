/**
 * 과목 밖 화면(홈 · 🪄 만들기 · 요금제 · 관리자)의 ⚙ 설정 — 과목 화면과 같은 판(SettingsPanel)을 그대로 쓴다 (사용자 2026-12-12, 어느 화면이든 1열).
 * 펫쌤 · 쌤 · 출처 쪽 · 글씨 크기는 과목 화면과 같은 곳(계정 prefs + 이 브라우저)에 같은 방식으로 저장해, 과목에 들어가면 그대로다.
 * 과목마다 다른 것(이 과목에 있는 쌤 표시 · 과목 관리)은 없다. 앱 셸이 ⚙를 처음 누를 때 받는다(lazy) — 홈 첫 화면 번들에 넣지 않으려고
 */
import { useState, type ReactNode } from 'react';
import type { ViewPrefs } from '../../../app/contracts';
import { isPetVoice, type PetVoice } from '../../../types/schema';
import { SettingsPanel } from './PetMenu';
import { loadShowNotes, loadShowSources, loadTextScale, loadVoice, saveShowNotes, saveShowSources, saveTextScale, saveVoice } from './view';

const ALL_VOICES: ReadonlySet<PetVoice> = new Set();

export default function AppSettings({ prefs, onPrefs, account, onHelp }: {
  prefs?: ViewPrefs;
  onPrefs?: (patch: ViewPrefs) => void;
  account?: ReactNode;
  onHelp?: () => void;
}) {
  // 처음 값은 과목 화면과 같게: 계정 값 → 이 브라우저 값 → 고른 적 없으면 켬
  const [notes, setNotes] = useState(() => prefs?.showNotes ?? loadShowNotes() ?? true);
  const [voice, setVoice] = useState<PetVoice>(() => (isPetVoice(prefs?.voice) ? prefs.voice : loadVoice()));
  const [sources, setSources] = useState(() => prefs?.showSources ?? loadShowSources() ?? true);
  const [scale, setScale] = useState(loadTextScale);
  return (
    <SettingsPanel
      onTheme={(theme) => onPrefs?.({ theme })}
      petOn={notes} onPetOn={(on) => { saveShowNotes(on); setNotes(on); onPrefs?.({ showNotes: on }); }}
      voice={voice} voicesHere={ALL_VOICES} onVoice={(v) => { saveVoice(v); setVoice(v); onPrefs?.({ voice: v }); }}
      showSources={sources} onSources={(on) => { saveShowSources(on); setSources(on); onPrefs?.({ showSources: on }); }}
      textScale={scale} onTextScale={(v) => { saveTextScale(v); setScale(v); }}
      onHelp={onHelp}
      account={account}
    />
  );
}
