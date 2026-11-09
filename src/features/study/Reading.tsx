/**
 * 2열 본문: 테두리 없는 구어체 브릿지 ↔ 카드형 요약 개념 Box(그림 먼저)가 번갈아 이어지는 한 흐름.
 * TTS는 브릿지만 이어 읽는다.
 */
import { useEffect, useRef, useState } from 'react';
import { PenLine, Play, Square } from 'lucide-react';
import type { Id, MasteryStat } from '../../types/schema';
import { Button, Markdown, MasteryRing } from '../../ui';

import type { Unit } from './content';
import { EditableBlock, UnitTitle } from './Edit';

/** mediaKeys로 위에 먼저 보여 준 그림은 본문에서 한 번 더 그리지 않는다 */
function stripShown(markdown: string, keys: string[]) {
  if (!keys.length) return markdown;
  return markdown.replace(/!\[[^\]]*\]\(fig:([A-Za-z0-9_-]+)\)/g, (m, key: string) => (keys.includes(key) ? '' : m));
}

/** 읽어 줄 글: 마크다운 기호와 그림을 뺀다 */
function speakable(markdown: string) {
  return markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_`~=|-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

type Props = {
  subjectId: Id;
  units: Unit[];
  title: string;
  mastery: Map<Id, MasteryStat>;
  assets: Map<string, string>;
  activeUnitId: Id | null;
  focusUnitId: Id | null; // 들어올 때 이 단원으로 스크롤
  postitCount: Map<Id, number>;
  onActiveUnit: (id: Id) => void;
  onQuizUnit: (id: Id) => void;
};

export function Reading({ subjectId, units, title, mastery, assets, activeUnitId, focusUnitId, postitCount, onActiveUnit, onQuizUnit }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [speaking, setSpeaking] = useState<Id | null>(null);
  const resolve = (key: string) => assets.get(key);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const bridges = units.filter((u) => u.bridge?.markdown.trim());

  // 화면 위쪽에 걸린 개념 Box를 "지금 보는 단원"으로 삼아 3열 포스트잇을 맞춘다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const id = top?.target.getAttribute('data-unit');
      if (id) onActiveUnit(id);
    }, { root: el.closest('.col-scroll'), rootMargin: '0px 0px -55% 0px' });
    el.querySelectorAll('[data-unit]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [units, onActiveUnit]);

  useEffect(() => {
    if (focusUnitId) root.current?.querySelector(`[data-unit="${focusUnitId}"]`)?.scrollIntoView({ block: 'start' });
  }, [focusUnitId]);

  useEffect(() => () => { if (canSpeak) window.speechSynthesis.cancel(); }, [canSpeak]);

  function play() {
    const synth = window.speechSynthesis;
    synth.cancel();
    bridges.forEach((u, i) => {
      const utter = new SpeechSynthesisUtterance(speakable(u.bridge!.markdown));
      utter.lang = 'ko-KR';
      utter.onstart = () => { setSpeaking(u.node.id); root.current?.querySelector(`[data-bridge="${u.node.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      if (i === bridges.length - 1) utter.onend = () => setSpeaking(null);
      synth.speak(utter);
    });
  }
  function stop() { window.speechSynthesis.cancel(); setSpeaking(null); }

  return (
    <div className="read" ref={root}>
      <header className="read-head">
        <h1>{title}</h1>
        {canSpeak && bridges.length > 0 && (speaking
          ? <Button size="small" onClick={stop}><Square size={13} aria-hidden />멈춤</Button>
          : <Button size="small" onClick={play} title="개념 Box는 건너뛰고 구어체 설명만 이어 읽어요"><Play size={13} aria-hidden />브릿지 이어 듣기</Button>)}
      </header>
      {units.map(({ node, bridge, concept }) => (
        <section key={node.id} className={`read-unit ${activeUnitId === node.id ? 'active' : ''}`}>
          {bridge && (
            <div className={`read-bridge ${speaking === node.id ? 'speaking' : ''}`} data-bridge={node.id}>
              <EditableBlock rev={bridge} subjectId={subjectId} kind="bridge" assets={assets}>
                {bridge.markdown.trim() ? <Markdown markdown={stripShown(bridge.markdown, bridge.mediaKeys)} resolveAsset={resolve} /> : <p className="muted ed-empty">설명이 비어 있어요. 연필을 눌러 적을 수 있어요.</p>}
              </EditableBlock>
            </div>
          )}
          <article className="read-box" data-unit={node.id} onClick={() => onActiveUnit(node.id)}>
            <header className="read-box-head">
              <MasteryRing stat={mastery.get(node.id)} />
              <UnitTitle node={node} subjectId={subjectId} />
              {(postitCount.get(node.id) ?? 0) > 0 && <span className="read-postits" title="포스트잇">🟨 {postitCount.get(node.id)}</span>}
              <Button size="small" variant="ghost" aria-label={`${node.label} 문제 풀기`} title="이 개념 문제 풀기" onClick={(e) => { e.stopPropagation(); onQuizUnit(node.id); }}><PenLine size={14} aria-hidden />문제</Button>
            </header>
            {concept ? (
              <EditableBlock rev={concept} subjectId={subjectId} kind="concept" assets={assets}>
                {concept.mediaKeys.length > 0 && (
                  <div className="read-media">{concept.mediaKeys.map((k) => <Markdown key={k} markdown={`![](fig:${k})`} resolveAsset={resolve} />)}</div>
                )}
                <Markdown markdown={stripShown(concept.markdown, concept.mediaKeys)} resolveAsset={resolve} />
              </EditableBlock>
            ) : <p className="muted">아직 내용이 없어요.</p>}
          </article>
        </section>
      ))}
    </div>
  );
}
