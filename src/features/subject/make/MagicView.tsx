/**
 * 🪄 마술봉 v3 화면 (docs/MAGIC_V3.md 6절). 계산은 하지 않고 받은 모양대로만 그린다 — 할 일은 사이트의 할 일 함수가 정한다.
 *   위: 원본 넣기 (아직 아무것도 없으면 크게, 있으면 한 줄)
 *   가운데: 지금 할 일 카드 하나 (있을 때만) — 1 zip 받기 · 2 AI에 보내기 · 3 결과 zip 넣기
 *   아래: 이 과목에 무엇이 있나 (점만)
 * 사용자 의견(2026-11-16): 접기 없음 · 넣기는 큰 칸 · zip 받기는 할 일이 있을 때만 · 내부 약어 금지.
 */
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '../../../ui';
import { BINS, type Bin } from './judge';
import { AI_URL, ONE_LINE, type AiName } from './todo';
import './MagicView.css';

export type SourceFile = { id: string; name: string; tone: 'ok' | 'wait' };
export type TaskView = {
  ai: AiName;
  /** 카드 제목, 예: "교재 차례 읽기" */
  title: string;
  /** 왜 하는지 한 줄 */
  why: string;
  /** zip을 이미 받았으면 그때(예: "11/16 14:20") — 결과를 기다리는 중 */
  gotZipAt?: string;
  /** 이번에 보내는 것 (zip 받기 전에 늘 펼쳐 보인다) */
  sending: { lines: { what: string; detail: string }[]; total: string };
};
export type ChapterRow = { key: string; title: string; concept: boolean; explain: boolean; quiz: boolean };
export type LectureRow = { id: string; date: string; done: boolean };

export function MagicView(p: {
  subjectName: string;
  files: Record<Bin, SourceFile[]>;
  lectures: LectureRow[];
  chapters: ChapterRow[];
  task: TaskView | null;
  busy: boolean;
  onBack: () => void;
  onOpenStudy?: () => void;
  onSourceFiles: (bin: Bin, files: File[]) => void;
  onGetZip: () => void;
  onResult: (files: File[]) => void;
  /** 결과를 넣은 뒤 받은 것 미리보기 + [반영] (할 일 카드 안 3 아래) */
  preview?: ReactNode;
  /** 원본 넣기 아래: 사람이 할 일 카드(PPT·녹음 등)·날짜 묻기 — 있을 때만 */
  extra?: ReactNode;
  /** 맨 아래 (문제 신고함 등) */
  footer?: ReactNode;
}) {
  const empty = !Object.values(p.files).some((f) => f.length);
  const [over, setOver] = useState(false);
  // 결과 zip은 화면 아무 데나 놓아도 받는다 (원본 칸 위에 놓은 건 그 칸이 먼저 받는다)
  const onPageDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const zips = [...e.dataTransfer.files].filter((f) => /\.zip$/i.test(f.name));
    if (zips.length && p.task) p.onResult(zips);
  };
  return (
    <div className={`mv-page ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); if (p.task) setOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={onPageDrop}>
      <header className="mv-head">
        <Button variant="ghost" onClick={p.onBack}>← 돌아가기</Button>
        <h1>🪄 {p.subjectName} 마술봉</h1>
        {p.onOpenStudy && <Button variant="ghost" onClick={p.onOpenStudy}>공부 화면 보기</Button>}
      </header>

      {empty ? (
        <section className="mv-first" aria-labelledby="mv-first-h">
          <h2 id="mv-first-h">원본을 넣어 주세요</h2>
          <p className="muted">가진 것만 칸에 맞게 넣으면, 할 일은 사이트가 정해요.</p>
          <div className="mv-bins">
            {BINS.map((b) => <BigBin key={b.bin} icon={b.icon} label={b.label} hint={b.hint} disabled={p.busy} onFiles={(f) => p.onSourceFiles(b.bin, f)} />)}
          </div>
        </section>
      ) : (
        <section className="mv-chips" aria-label="원본 넣기">
          {BINS.map((b) => {
            const list = p.files[b.bin];
            return <Chip key={b.bin} icon={b.icon} label={b.label} count={list.length} names={list.map((f) => f.name)} disabled={p.busy} onFiles={(f) => p.onSourceFiles(b.bin, f)} />;
          })}
        </section>
      )}

      {p.extra}

      {!empty && (p.task ? <TaskCard task={p.task} busy={p.busy} onGetZip={p.onGetZip} onResult={p.onResult} preview={p.preview} /> : (
        <section className="mv-done" aria-label="지금 할 일">
          <strong>다 됐어요</strong>
          <p className="muted">새 수업 전사본을 🎙 칸에 넣으면 이어서 만들어요.</p>
        </section>
      ))}

      {(p.chapters.length > 0 || p.lectures.length > 0) && <Overview chapters={p.chapters} lectures={p.lectures} />}
      {p.footer}
    </div>
  );
}

function TaskCard({ task, busy, onGetZip, onResult, preview }: { task: TaskView; busy: boolean; onGetZip: () => void; onResult: (f: File[]) => void; preview?: ReactNode }) {
  const got = !!task.gotZipAt;
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(ONE_LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  const work = task.ai === 'ChatGPT' ? 'Work' : '작업';
  return (
    <section className="mv-task" aria-labelledby="mv-task-h">
      <h2 id="mv-task-h">{task.title}</h2>
      <p className="muted">{task.why}</p>
      <ol className="mv-steps">
        <Step n={1} now={!got} done={got}>
          <div className="mv-send" aria-label={got ? '보낸 것' : '이번에 보내는 것'}>
            <p className="mv-send-h">{got ? '보낸 것' : '이번에 보내는 것'} <span className="muted">{task.sending.total}</span></p>
            <ul>{task.sending.lines.map((l, i) => <li key={i}><span>{l.what}</span><span className="muted">{l.detail}</span></li>)}</ul>
          </div>
          {got ? (
            <div className="mv-row"><span>zip을 받았어요 <span className="muted">{task.gotZipAt}</span></span><button className="mv-link" disabled={busy} onClick={onGetZip}>다시 받기</button></div>
          ) : <Button variant="primary" className="mv-big" disabled={busy} onClick={onGetZip}>zip 받기</Button>}
        </Step>
        <Step n={2} now={false} done={false}>
          <div className="mv-row">
            <a className="mv-ai" href={AI_URL[task.ai]} target="_blank" rel="noreferrer">{task.ai} 열기 ↗</a>
            <span className="muted">새 채팅 · <b>{work}</b> 모드 · 유료 모델 · 추론 Medium 이상</span>
          </div>
          <div className="mv-line">
            <span>받은 zip을 붙이고 이 한 줄을 보내요: <q>{ONE_LINE}</q></span>
            <Button size="small" onClick={copy}>{copied ? '복사했어요' : '한 줄 복사'}</Button>
          </div>
        </Step>
        <Step n={3} now={got} done={false}>
          <ResultDrop ai={task.ai} disabled={busy} onFiles={onResult} />
          {preview}
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, now, done, children }: { n: number; now: boolean; done: boolean; children: ReactNode }) {
  return (
    <li className={`mv-step ${now ? 'now' : ''} ${done ? 'done' : ''}`}>
      <span className="mv-n" aria-hidden>{done ? '✓' : n}</span>
      <div className="mv-step-body">{children}</div>
    </li>
  );
}

function ResultDrop({ ai, disabled, onFiles }: { ai: AiName; disabled: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className={`mv-drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onFiles([...e.dataTransfer.files]); }}>
      <Button variant="primary" className="mv-big" disabled={disabled} onClick={() => input.current?.click()}><Upload size={18} aria-hidden />결과 zip 넣기</Button>
      <span className="muted">{ai}가 돌려준 zip · 여기나 화면 아무 데나 끌어다 놓아도 돼요</span>
      <input ref={input} type="file" accept=".zip" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}

function BigBin({ icon, label, hint, disabled, onFiles }: { icon: string; label: string; hint: string; disabled: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <button className={`mv-bin ${over ? 'over' : ''}`} disabled={disabled} onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onFiles([...e.dataTransfer.files]); }}>
      <span className="mv-bin-icon" aria-hidden>{icon}</span>
      <strong>{label}</strong>
      <small className="muted">{hint}</small>
      <span className="mv-bin-add"><Upload size={16} aria-hidden />넣기</span>
      <input ref={input} type="file" multiple hidden onClick={(e) => e.stopPropagation()} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </button>
  );
}

function Chip({ icon, label, count, names, disabled, onFiles }: { icon: string; label: string; count: number; names: string[]; disabled: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <button className={`mv-chip ${over ? 'over' : ''} ${count ? '' : 'none'}`} disabled={disabled} title={names.join('\n') || `${label} 넣기`} onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onFiles([...e.dataTransfer.files]); }}>
      <span aria-hidden>{icon}</span>{label}{count > 0 && <b>{count}</b>}<Upload size={14} aria-label="넣기" />
      <input ref={input} type="file" multiple hidden onClick={(e) => e.stopPropagation()} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </button>
  );
}

/** 이 과목에 무엇이 있나 — 초록 점 = 있음, 회색 = 아직 */
function Overview({ chapters, lectures }: { chapters: ChapterRow[]; lectures: LectureRow[] }) {
  const dot = (on: boolean, what: string) => <i className={`mv-dot ${on ? 'on' : ''}`} role="img" aria-label={`${what} ${on ? '있음' : '아직'}`} />;
  return (
    <section className="mv-have" aria-labelledby="mv-have-h">
      <h2 id="mv-have-h">이 과목에 있는 것</h2>
      {chapters.length > 0 && (
        <table className="mv-table">
          <thead><tr><th>장</th><th>개념</th><th>설명</th><th>문제</th></tr></thead>
          <tbody>{chapters.map((c) => <tr key={c.key}><td><b>{c.key}</b> {c.title}</td><td>{dot(c.concept, '개념')}</td><td>{dot(c.explain, '설명')}</td><td>{dot(c.quiz, '문제')}</td></tr>)}</tbody>
        </table>
      )}
      {lectures.length > 0 && (
        <div className="mv-lectures"><span className="muted">수업</span>{lectures.map((l) => <span key={l.id} className="mv-lec">{dot(l.done, `${l.date} 수업 반영`)}{l.date}</span>)}</div>
      )}
    </section>
  );
}
