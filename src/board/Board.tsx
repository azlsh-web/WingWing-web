/**
 * 화면 보드 — 피그마처럼 여러 장면을 한 판에 펼쳐 보고, 장면 사이 데이터 흐름(입력 → 처리 → 저장 → 화면)을 같이 본다.
 * 장면은 그림이 아니라 진짜 앱이다(샘플 데이터, 저장 안 함). 코드를 고치면 보드도 바로 바뀐다.
 * 개발 서버에서 /board.html 로 연다. (진입점: main.tsx)
 */
import { useEffect, useRef, useState } from 'react';
import { LANES, type Scene } from './scenes';
import './board.css';

const W = 1440;
const H = 900;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function play(frame: HTMLIFrameElement, scene: Scene, alive: () => boolean): Promise<string | null> {
  for (const [i, step] of scene.steps.entries()) {
    let error: unknown = null;
    for (let t = 0; t < 50 && alive(); t++) {
      const doc = frame.contentDocument;
      try { if (!doc) throw new Error('로딩 중'); step(doc); error = null; break; }
      catch (e) { error = e; await sleep(150); }
    }
    if (error) return `${i + 1}번째 동작 실패: ${error instanceof Error ? error.message : String(error)}`;
    await sleep(350); // 화면이 바뀔 시간
  }
  return null;
}

function Frame({ scene, scale, run }: { scene: Scene; scale: number; run: number }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | string>('loading');
  const src = `/?db=memory${scene.now ? `&now=${encodeURIComponent(scene.now)}` : ''}&scene=${scene.id}&run=${run}`;

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let alive = true;
    setStatus('loading');
    const onLoad = async () => {
      await sleep(600);
      const err = await play(frame, scene, () => alive);
      if (alive) setStatus(err ?? 'ready');
    };
    frame.addEventListener('load', onLoad);
    return () => { alive = false; frame.removeEventListener('load', onLoad); };
  }, [scene, run]);

  return (
    <div className="bd-frame" style={{ width: W * scale, height: H * scale }}>
      <iframe ref={ref} src={src} title={scene.title} width={W} height={H} style={{ transform: `scale(${scale})` }} tabIndex={-1} />
      {status !== 'ready' && <div className={`bd-status ${status === 'loading' ? '' : 'err'}`}>{status === 'loading' ? '장면 만드는 중…' : status}</div>}
    </div>
  );
}

const DATA_ROWS = [
  ['input', '입력'],
  ['process', '처리'],
  ['store', '저장'],
  ['show', '화면'],
] as const;

function Card({ scene, n, scale, run, onOpen }: { scene: Scene; n: string; scale: number; run: number; onOpen: () => void }) {
  return (
    <article className="bd-card" id={scene.id}>
      <header className="bd-card-head">
        <span className="bd-n">{n}</span>
        <h3>{scene.title}</h3>
        <button onClick={onOpen} title="크게 보기">⤢</button>
      </header>
      <Frame scene={scene} scale={scale} run={run} />
      {scene.note && <p className="bd-note">{scene.note}</p>}
      <dl className="bd-data">
        {DATA_ROWS.map(([key, label]) => scene.data[key]?.length ? (
          <div key={key} className={`bd-row ${key}`}>
            <dt>{label}</dt>
            <dd>{scene.data[key]!.map((t) => <span key={t}>{t}</span>)}</dd>
          </div>
        ) : null)}
      </dl>
    </article>
  );
}

export function Board() {
  const [scale, setScale] = useState(0.34);
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState<Scene | null>(null);
  const [lane, setLane] = useState<string>('all');

  return (
    <div className="bd">
      <header className="bd-top">
        <strong>WingWing 화면 보드</strong>
        <span className="bd-sub">진짜 앱 · 샘플 데이터 · 여기서 누른 것은 저장되지 않아요</span>
        <nav className="bd-tabs">
          <button aria-pressed={lane === 'all'} onClick={() => setLane('all')}>전체</button>
          {LANES.map((l) => <button key={l.id} aria-pressed={lane === l.id} onClick={() => setLane(l.id)}>{l.title}</button>)}
        </nav>
        <span className="bd-zoom">
          <button onClick={() => setScale((s) => Math.max(0.18, +(s - 0.06).toFixed(2)))} aria-label="축소">−</button>
          <span>{Math.round(scale * 100)}%</span>
          <button onClick={() => setScale((s) => Math.min(0.7, +(s + 0.06).toFixed(2)))} aria-label="확대">＋</button>
        </span>
        <button className="bd-reload" onClick={() => setRun((r) => r + 1)}>↻ 장면 다시 만들기</button>
      </header>

      <div className="bd-legend">
        <span className="input">입력</span> 사용자가 넣는 것 → <span className="process">처리</span> 앱이 하는 계산·검사 → <span className="store">저장</span> 남는 데이터(schema.ts 이름) → <span className="show">화면</span> 어디에 보이나
      </div>

      {LANES.filter((l) => lane === 'all' || l.id === lane).map((l, li) => (
        <section key={l.id} className="bd-lane">
          <header className="bd-lane-head"><h2>{l.title}</h2><p>{l.desc}</p></header>
          <div className="bd-flow">
            {l.scenes.map((s, i) => (
              <div key={s.id} className="bd-step">
                <Card scene={s} n={`${LANES.indexOf(l) + 1}-${i + 1}`} scale={scale} run={run} onOpen={() => setOpen(s)} />
                {i < l.scenes.length - 1 && <div className="bd-arrow"><span>{l.arrows[i] ?? ''}</span></div>}
              </div>
            ))}
          </div>
          {li < LANES.length - 1 && lane === 'all' && <div className="bd-lane-gap" />}
        </section>
      ))}

      {open && (
        <div className="bd-modal" role="dialog" aria-label={open.title} onClick={() => setOpen(null)}>
          <div className="bd-modal-body" onClick={(e) => e.stopPropagation()}>
            <header><strong>{open.title}</strong><span className="bd-sub">직접 눌러 볼 수 있어요</span><button onClick={() => setOpen(null)}>닫기 ✕</button></header>
            <Frame scene={open} scale={Math.min((window.innerWidth - 80) / W, (window.innerHeight - 120) / H)} run={run} />
          </div>
        </div>
      )}
    </div>
  );
}

