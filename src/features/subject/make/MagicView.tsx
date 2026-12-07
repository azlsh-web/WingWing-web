/**
 * 🪄 마술봉 화면 — 세 단계, 한 화면에 한 단계 (사용자 결정 2026-11-17, ⚔️ 문제 고르기와 같은 단계표).
 *   ① 수업 자료 넣기: 교재·강의노트·수업 전사본·기출·기타 칸 → [다음]이 가공 zip(또는 반영 zip)을 받는다
 *   ② 수업 자료 가공: 받은 zip을 ChatGPT에 → 돌려받은 zip 넣기 → [다음]이 가공을 저장하고 반영 zip을 받는다 (zip이 여럿이면 1/2…)
 *   ③ 사이트에 반영: 받은 zip을 ChatGPT에 → 돌려받은 zip 넣기 → [반영]
 * 자료는 한 번에 다 오지 않는다 — 새 자료가 생기면 ①부터 다시 돈다. 계산은 하지 않고 받은 모양대로만 그린다.
 */
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowLeft, Upload } from 'lucide-react';
import { Button } from '../../../ui';
import { BINS, type Bin } from './judge';
import { AI_URL, ONE_LINE, type AiName } from './todo';
import './MagicView.css';

export type Stage = 'add' | 'read' | 'make' | 'done';
export type SourceFile = { id: string; name: string; tone: 'ok' | 'wait' };
export type TaskView = {
  ai: AiName;
  /** 내려받은 zip 이름 — 다운로드 폴더에서 찾게 */
  zipName: string;
  /** 가공 zip이 여럿이면 몇 번째/모두 */
  batch?: { k: number; of: number };
  /** 이번에 보낸 것 */
  sending: { lines: { what: string; detail: string }[]; total: string };
};
export type ChapterRow = { key: string; title: string; concept: boolean; explain: boolean; quiz: boolean };
export type LectureRow = { id: string; date: string; done: boolean };
/** 결과를 넣은 뒤 누르는 버튼 ([다음] 또는 [반영]) */
export type NextAction = { label: string; can: boolean; onClick: () => void };

export function MagicView(p: {
  subjectName: string;
  stage: Stage;
  files: Record<Bin, SourceFile[]>;
  lectures: LectureRow[];
  chapters: ChapterRow[];
  /** ②·③에서 보낸 일 */
  task: TaskView | null;
  /** 하는 중인 일 (있으면 버튼을 막고 크게 보인다) */
  working: string;
  /** 방금 끝난 일·오류 한 줄 */
  notice: { tone: 'ok' | 'bad'; text: string } | null;
  onBack: () => void;
  onOpenStudy?: () => void;
  onSourceFiles: (bin: Bin, files: File[]) => void;
  /** ①의 [다음]. 없으면 보낼 것이 없다 */
  onAddNext?: { label: string; onClick: () => void };
  onRedownload: () => void;
  onResult: (files: File[]) => void;
  /** 넣은 결과 요약 (②·③) */
  got?: ReactNode;
  next?: NextAction;
  /** ① 칸 아래: 사람이 할 일 카드(PPT·녹음 등)·날짜 묻기 */
  extra?: ReactNode;
  learning?: ReactNode;
  onRestart?: () => void;
  footer?: ReactNode;
  /** 과목 저장 공간 (① 위 막대). 재는 중이면 없다 */
  storage?: { usedBytes: number; limitMb: number };
}) {
  // ①은 언제든 단계표로 다시 볼 수 있다 (자료를 더 넣을 때). 그 밖엔 사이트가 정한 단계
  const [peekAdd, setPeekAdd] = useState(false);
  const view: Stage = peekAdd && p.stage !== 'add' ? 'add' : p.stage;
  const busy = !!p.working;
  const [over, setOver] = useState(false);
  const takesResult = view === 'read' || view === 'make';
  // 결과 zip은 화면 아무 데나 놓아도 받는다 (②·③에서만)
  const onPageDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const zips = [...e.dataTransfer.files].filter((f) => /\.zip$/i.test(f.name));
    if (zips.length && takesResult && !busy) p.onResult(zips);
  };
  const count = (b: Bin) => p.files[b].length;
  const addValue = [count('textbook') && `교재 ${count('textbook')}`, count('slides') && `강의노트 ${count('slides')}`, count('lecture') && `전사본 ${count('lecture')}`, count('past-exam') && `기출 ${count('past-exam')}`, count('other') && `기타 ${count('other')}`].filter(Boolean).join(' · ');
  const order: Stage[] = ['add', 'read', 'make'];
  const at = view === 'done' ? 3 : order.indexOf(view);
  const crumbs = [
    { stage: 'add' as const, name: '① 수업 자료 넣기', value: addValue },
    { stage: 'read' as const, name: '② 수업 자료 가공', value: p.stage === 'read' && p.task?.batch && p.task.batch.of > 1 ? `${p.task.batch.k}/${p.task.batch.of}` : '' },
    { stage: 'make' as const, name: '③ 사이트에 반영', value: '' },
  ];

  return (
    <div className={`mv-page ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); if (takesResult) setOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={onPageDrop}>
      <header className="mv-head">
        <Button variant="ghost" size="small" onClick={p.onBack} aria-label="돌아가기"><ArrowLeft size={16} aria-hidden /></Button>
        <h1>🪄 {p.subjectName}</h1>
        {/* '다 됐어요'에선 아래 큰 버튼 하나만 */}
        {p.onOpenStudy && view !== 'done' && <Button variant="ghost" size="small" onClick={p.onOpenStudy}>공부 화면 보기</Button>}
      </header>

      <ol className="mv-stepbar" aria-label="단계">
        {crumbs.map((c, i) => {
          const cls = i === at ? 'now' : i > at ? 'later' : '';
          // ①은 늘 누를 수 있고, ①을 보는 중이면 지금 단계 칸을 눌러 돌아간다
          const go = c.stage === 'add' && view !== 'add' ? () => setPeekAdd(true) : peekAdd && c.stage === p.stage ? () => setPeekAdd(false) : undefined;
          const inner = <><small>{c.name}</small><span>{c.value || ' '}</span></>;
          return <li key={c.stage} className={cls} aria-current={i === at ? 'step' : undefined}>
            {go && !busy ? <button type="button" onClick={go}>{inner}</button> : <div>{inner}</div>}
          </li>;
        })}
      </ol>

      {busy && <Working text={p.working} />}
      {!busy && p.notice && <p className={`mv-notice ${p.notice.tone}`} role={p.notice.tone === 'bad' ? 'alert' : 'status'}>{p.notice.text}</p>}
      {/* 사람이 할 일 카드(녹화 영상·PPT 등)·날짜 묻기 — 어느 단계에서든 보인다 */}
      {p.extra}
      {p.learning}

      {view === 'add' && (
        <section className="mv-sec" aria-labelledby="mv-add-h">
          <h2 id="mv-add-h">수업 자료를 넣어 주세요</h2>
          {p.storage && <StorageBar {...p.storage} />}
          <p className="muted">가진 것만 칸에 맞게 넣어요. 교재·강의노트로 모든 장을 먼저 만들고, 수업 전사본은 수업마다 그 위에 붙어요.</p>
          <div className="mv-bins">
            {BINS.map((b) => <BinBox key={b.bin} icon={b.icon} label={b.label} hint={b.hint} files={p.files[b.bin]} disabled={busy} onFiles={(f) => p.onSourceFiles(b.bin, f)} />)}
          </div>
          <div className="mv-act">
            {peekAdd && p.stage !== 'add'
              ? <Button variant="primary" className="mv-big" disabled={busy} onClick={() => setPeekAdd(false)}>{p.stage === 'done' ? '돌아가기' : '하던 단계로'}</Button>
              : p.onAddNext
                ? <Button variant="primary" className="mv-big" disabled={busy} onClick={p.onAddNext.onClick}>{p.onAddNext.label}</Button>
                : <span className="muted">{p.stage === 'done' ? '넣은 자료는 모두 반영했어요. 새 자료가 생기면 여기에 넣어요.' : p.files.lecture.length ? '수업 전사본은 장이 생긴 뒤에 붙어요. 교재나 강의노트를 넣어 주세요.' : ''}</span>}
          </div>
        </section>
      )}

      {takesResult && p.task && (
        <section className="mv-sec" aria-labelledby="mv-task-h">
          <h2 id="mv-task-h">{view === 'read' ? 'ChatGPT가 자료를 글·그림으로 옮겨요' : `${p.task.ai}가 개념·설명·문제를 만들어요`}</h2>
          <ol className="mv-do">
            <li>
              <span><b>{p.task.zipName}</b>을 내려받았어요 <button className="mv-link" disabled={busy} onClick={p.onRedownload}>다시 받기</button></span>
              {p.onRestart && <Button variant="ghost" disabled={busy} onClick={p.onRestart}>이번 요청 취소하고 범위 다시 고르기</Button>}
            </li>
            <li>
              <span><a className="mv-ai" href={AI_URL[p.task.ai]} target="_blank" rel="noreferrer">{p.task.ai} 열기 ↗</a> 새 채팅에 그 zip을 붙이고 이 한 줄을 보내요</span>
              <CopyLine ai={p.task.ai} />
            </li>
            <li>
              <span>{p.task.ai}가 돌려준 zip을 넣어요</span>
              <ResultDrop ai={p.task.ai} disabled={busy} onFiles={p.onResult} />
            </li>
          </ol>
          {p.got}
          <div className="mv-act">
            {p.next && !busy && <Button variant="primary" className="mv-big" disabled={busy || !p.next.can} onClick={p.next.onClick}>{p.next.label}</Button>}
          </div>
          <Sent task={p.task} />
        </section>
      )}

      {view === 'done' && (
        <section className="mv-sec" aria-labelledby="mv-done-h">
          <h2 id="mv-done-h">다 됐어요</h2>
          <p className="muted">새 수업 자료나 전사본이 생기면 ① 수업 자료 넣기에 넣어요.</p>
          <div className="mv-act">
            {p.onOpenStudy && <Button variant="primary" className="mv-big" onClick={p.onOpenStudy}>공부 화면 보기</Button>}
            <Button variant="ghost" onClick={() => setPeekAdd(true)}>수업 자료 넣기</Button>
          </div>
          {(p.chapters.length > 0 || p.lectures.length > 0) && <Overview chapters={p.chapters} lectures={p.lectures} />}
        </section>
      )}
      {p.footer}
    </div>
  );
}

/** 하는 중: 무엇을·얼마나. 숫자(3/45)가 있으면 막대를 채우고, 없으면 흐르는 막대 */
function Working({ text }: { text: string }) {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(text);
  const pct = m ? Math.min(100, Math.round((Number(m[1]) / Math.max(1, Number(m[2]))) * 100)) : null;
  return (
    <div className="mv-work" role="status" aria-live="polite">
      <span className="mv-spin" aria-hidden />
      <div className="mv-work-body">
        <strong>{text}</strong>
        <div className={`mv-bar ${pct === null ? 'flow' : ''}`}><i style={pct === null ? undefined : { width: `${pct}%` }} /></div>
        <small className="muted">끝날 때까지 이 탭을 닫거나 새로 고치지 마세요. 다른 탭에 가 있어도 계속돼요.</small>
      </div>
    </div>
  );
}

function CopyLine({ ai }: { ai: AiName }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(ONE_LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  return (
    <div className="mv-line">
      <q>{ONE_LINE}</q>
      <Button size="small" onClick={copy}>{copied ? '복사했어요' : '한 줄 복사'}</Button>
      <small className="muted">{ai === 'ChatGPT' ? 'Work' : '작업'} 모드 · 유료 모델 · 추론 Medium 이상</small>
    </div>
  );
}

/** 보낸 것 — 사이트가 정한 범위를 눈으로 확인 (아래에 작게) */
function Sent({ task }: { task: TaskView }) {
  return (
    <div className="mv-send" aria-label="보낸 것">
      <p className="mv-send-h">보낸 것 <span className="muted">{task.sending.total}</span></p>
      <ul>{task.sending.lines.map((l, i) => <li key={i}><span>{l.what}</span><span className="muted">{l.detail}</span></li>)}</ul>
    </div>
  );
}

function ResultDrop({ ai, disabled, onFiles }: { ai: AiName; disabled: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className={`mv-drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); if (!disabled) onFiles([...e.dataTransfer.files]); }}>
      <Button className="mv-big" disabled={disabled} onClick={() => input.current?.click()}><Upload size={18} aria-hidden />결과 zip 넣기</Button>
      <span className="muted">{ai}가 돌려준 zip · 여기나 화면 아무 데나 끌어다 놓아도 돼요</span>
      <input ref={input} type="file" accept=".zip" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}

/** 자료 칸: 누르거나 끌어다 놓아 넣고, 넣은 파일은 칸 안에 이름으로 (회색 점 = 아직 가공 전) */
function BinBox({ icon, label, hint, files, disabled, onFiles }: { icon: string; label: string; hint: string; files: SourceFile[]; disabled: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className={`mv-bin ${over ? 'over' : ''} ${files.length ? 'has' : ''}`}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); if (!disabled) onFiles([...e.dataTransfer.files]); }}>
      <button type="button" className="mv-bin-add" disabled={disabled} onClick={() => input.current?.click()} aria-label={`${label} 넣기`}>
        <span className="mv-bin-icon" aria-hidden>{icon}</span>
        <span className="mv-bin-name"><strong>{label}</strong><small className="muted">{hint}</small></span>
        <Upload size={16} aria-hidden />
      </button>
      {files.length > 0 && (
        <ul className="mv-bin-files">
          {files.map((f) => <li key={f.id}><i className={`mv-dot ${f.tone === 'ok' ? 'on' : ''}`} role="img" aria-label={f.tone === 'ok' ? '반영됨' : '아직'} />{f.name}</li>)}
        </ul>
      )}
      <input ref={input} type="file" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}

/** 이 과목에 무엇이 있나 — 초록 점 = 있음, 회색 = 아직 */
function Overview({ chapters, lectures }: { chapters: ChapterRow[]; lectures: LectureRow[] }) {
  const dot = (on: boolean, what: string) => <i className={`mv-dot ${on ? 'on' : ''}`} role="img" aria-label={`${what} ${on ? '있음' : '아직'}`} />;
  return (
    <div className="mv-have">
      {chapters.length > 0 && (
        <table className="mv-table">
          <thead><tr><th>장</th><th>개념</th><th>설명</th><th>문제</th></tr></thead>
          <tbody>{chapters.map((c) => <tr key={c.key}><td><b>{c.key}</b> {c.title}</td><td>{dot(c.concept, '개념')}</td><td>{dot(c.explain, '설명')}</td><td>{dot(c.quiz, '문제')}</td></tr>)}</tbody>
        </table>
      )}
      {lectures.length > 0 && (
        <div className="mv-lectures"><span className="muted">수업</span>{lectures.map((l) => <span key={l.id} className="mv-lec">{dot(l.done, `${l.date} 수업 반영`)}{l.date}</span>)}</div>
      )}
    </div>
  );
}

/** 과목 저장 공간 막대 — 한도의 90%를 넘으면 경고색. 넘으면 서버가 올리기를 막는다 */
function StorageBar({ usedBytes, limitMb }: { usedBytes: number; limitMb: number }) {
  const usedMb = usedBytes / 1024 / 1024;
  const ratio = Math.min(1, usedMb / limitMb);
  return (
    <div className={`mv-storage ${ratio >= 0.9 ? 'near' : ''}`} role="meter" aria-label="과목 저장 공간" aria-valuemin={0} aria-valuemax={limitMb} aria-valuenow={Math.round(usedMb)}
      title="안 쓰는 자료를 지우면 줄어요. 더 필요하면 관리자에게 늘려 달라고 해 주세요.">
      <span className="mv-storage-track"><span className="mv-storage-fill" style={{ width: `${ratio * 100}%` }} /></span>
      <small className="muted">{usedMb < 10 ? usedMb.toFixed(1) : Math.round(usedMb)} / {limitMb}MB</small>
    </div>
  );
}
