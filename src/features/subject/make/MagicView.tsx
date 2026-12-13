/**
 * 🪄 마술봉 화면 — 세 단계, 한 화면에 한 단계 (사용자 결정 2026-11-17, ⚔️ 문제 고르기와 같은 단계표).
 *   ① 수업 자료 넣기: 교재·강의노트·수업 전사본·기출·기타 칸 → [다음]이 가공 zip(또는 반영 zip)을 받는다
 *   ② 수업 자료 가공: 받은 zip을 ChatGPT에 → 돌려받은 zip 넣기 → [다음]이 가공을 저장하고 반영 zip을 받는다 (zip이 여럿이면 1/2…)
 *   ③ 사이트에 반영: 받은 zip을 ChatGPT에 → 돌려받은 zip 넣기 → [반영]
 * 자료는 한 번에 다 오지 않는다 — 새 자료가 생기면 ①부터 다시 돈다. 계산은 하지 않고 받은 모양대로만 그린다.
 * 단계마다 할 일 한 줄 + 예시 그림(public/guide/make-<단계>.webp, 없으면 결과 모양을 글로). 장마다 [다시 만들기]는 장 표에서 (12-08).
 */
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Trash2, Upload } from 'lucide-react';
import { Button, Modal } from '../../../ui';
import type { MakePart } from './generation';
import { BINS, type Bin } from './judge';
import { RemakeForm } from './Remake';
import { RESULT_SHAPE } from './magicText';
import { AI_URL, ONE_LINE, type AiName } from './todo';
import './MagicView.css';

export type Stage = 'add' | 'read' | 'make' | 'done';
export type SourceFile = { id: string; name: string; tone: 'ok' | 'wait' };
export type TaskView = {
  ai: AiName;
  /** 내려받은 zip 이름 — 다운로드 폴더에서 찾게 */
  zipName: string;
  /** zip과 같이 올리는 쪽 PDF 이름 (있을 때만 — AI가 쪽 그림을 보고 그림을 고르거나 옮긴다) */
  pdfName?: string;
  /** 가공 zip이 여럿이면 몇 번째/모두 */
  batch?: { k: number; of: number };
  /** 이번에 보낸 것 */
  sending: { lines: { what: string; detail: string }[]; total: string };
};
/** made = 사이트에 반영한 장 ([다시 만들기]를 쓸 수 있다) */
export type ChapterRow = { key: string; title: string; concept: boolean; explain: boolean; quiz: boolean; made: boolean };
/** 방금 반영으로 바뀐 곳 — 누르면 그 장의 공부 화면 */
export type ChangedRow = { key: string; title: string; onGo?: () => void };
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
  /** ① [다음] 위: 이번 zip에 담을 것 (장이 많으면 장 고르기) */
  plan?: ReactNode;
  /** 스캔 교재: 이번에 만들 장의 쪽 고르기 — ①과 '다 됐어요'에 (다음 장을 고를 때) */
  scan?: ReactNode;
  /** 방금 반영한 장 — 다음 일을 시작하면 사라진다 */
  changed?: ChangedRow[];
  /** ① 파일 줄의 지우기 (맡긴 일이 있으면 없다) */
  onDeleteFile?: (file: SourceFile) => void;
  /** 장마다 다시 만들기 — 과목에 하나인 피드백과 함께 */
  feedback: string;
  onRemake?: (chapter: string, parts: MakePart[], feedback: string) => void;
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
  const [del, setDel] = useState<SourceFile | null>(null);
  // 결과 zip은 화면 아무 데나 놓아도 받는다 (②·③에서만)
  const onPageDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const dropped = [...e.dataTransfer.files];
    const zips = dropped.filter((f) => /\.zip$/i.test(f.name));
    // zip이 아닌 파일만 놓으면 그대로 넘겨 '결과 파일이 아니에요'를 보인다 (아무 반응 없이 지나가지 않게)
    if (dropped.length && takesResult && !busy) p.onResult(zips.length ? zips : dropped);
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
    <main className={`mv-page ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); if (takesResult) setOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={onPageDrop}>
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
      {!busy && p.changed && p.changed.length > 0 && <ChangedList rows={p.changed} />}
      {p.extra}

      {view === 'add' && (
        <section className="mv-sec" aria-labelledby="mv-add-h">
          <Guide id="mv-add-h" pic="add" text="가진 자료를 칸에 넣고 [다음]을 눌러요" />
          {p.storage && <StorageBar {...p.storage} />}
          <div className="mv-bins">
            {BINS.map((b) => <BinBox key={b.bin} icon={b.icon} label={b.label} hint={b.hint} files={p.files[b.bin]} disabled={busy} onFiles={(f) => p.onSourceFiles(b.bin, f)}
              onDelete={b.bin !== 'lecture' && p.onDeleteFile ? setDel : undefined} />)}
          </div>
          {p.stage !== 'done' && p.scan}
          {!peekAdd && p.plan}
          <div className="mv-act">
            {peekAdd && p.stage !== 'add'
              ? <Button variant="primary" className="mv-big" disabled={busy} onClick={() => setPeekAdd(false)}>{p.stage === 'done' ? '돌아가기' : '하던 단계로'}</Button>
              : p.onAddNext
                ? <Button variant="primary" className="mv-big" disabled={busy} onClick={p.onAddNext.onClick}>{p.onAddNext.label}</Button>
                : p.stage !== 'done' && p.files.lecture.length > 0 && <span className="muted">수업 전사본은 장이 생긴 뒤에 붙어요. 교재나 강의노트를 넣어 주세요.</span>}
          </div>
          {p.stage === 'add' && p.chapters.length > 0 && <Overview chapters={p.chapters} lectures={p.lectures} feedback={p.feedback} busy={busy} onRemake={p.onRemake} />}
        </section>
      )}

      {takesResult && p.task && (
        <section className="mv-sec" aria-labelledby="mv-task-h">
          <Guide id="mv-task-h" pic={view === 'read' ? 'read' : 'make'} text={`${p.task.pdfName ? 'zip과 PDF를' : 'zip을'} ${p.task.ai}에 붙여 한 줄을 보내고, 돌려준 zip을 넣어요`} />
          <ol className="mv-do">
            <li>
              <span><b>{p.task.zipName}</b>{p.task.pdfName && <> + <b>{p.task.pdfName}</b></>}을 내려받았어요 <button className="mv-link" disabled={busy} onClick={p.onRedownload}>다시 받기</button></span>
              {p.onRestart && <Button variant="ghost" disabled={busy} onClick={p.onRestart}>이번 요청 취소</Button>}
            </li>
            <li>
              <span><a className="mv-ai" href={AI_URL[p.task.ai]} target="_blank" rel="noreferrer">{p.task.ai} 열기 ↗</a> 새 채팅에 {p.task.pdfName ? 'zip과 PDF를 같이' : '그 zip을'} 붙이고 이 한 줄을 보내요</span>
              <CopyLine ai={p.task.ai} generating={view !== 'read'} />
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
          <Guide id="mv-done-h" pic="done" text="다 됐어요. 고칠 장은 [다시 만들기], 새 자료는 ①에" />
          <div className="mv-act">
            {p.onOpenStudy && <Button variant="primary" className="mv-big" onClick={p.onOpenStudy}>공부 화면 보기</Button>}
            <Button variant="ghost" onClick={() => setPeekAdd(true)}>수업 자료 넣기</Button>
          </div>
          {p.scan}
          {(p.chapters.length > 0 || p.lectures.length > 0) && <Overview chapters={p.chapters} lectures={p.lectures} feedback={p.feedback} busy={busy} onRemake={p.onRemake} />}
        </section>
      )}
      {p.footer}
      <Modal open={!!del} title="자료 지우기" onClose={() => setDel(null)}
        actions={<><Button variant="ghost" onClick={() => setDel(null)}>그만두기</Button><Button variant="danger" onClick={() => { if (del) p.onDeleteFile?.(del); setDel(null); }}>지우기</Button></>}>
        <p><b>{del?.name}</b>을 지울까요? 이미 만든 개념·설명·문제는 그대로 남아요.</p>
      </Modal>
    </main>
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

function CopyLine({ ai, generating }: { ai: AiName; generating: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(ONE_LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  return (
    <div className="mv-line">
      <q>{ONE_LINE}</q>
      <Button size="small" onClick={copy}>{copied ? '복사했어요' : '한 줄 복사'}</Button>
      <small className="muted">새 채팅 · {ai === 'ChatGPT' ? 'Work' : '작업'} 모드 · {generating
        ? '그림을 읽을 수 있는 추론 모델 · 높은 추론으로 설명 작성 및 원본 대조'
        : '그림을 읽을 수 있는 모델 · 중간 이상 추론으로 쪽과 도표 확인'}</small>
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

/** 자료 칸: 누르거나 끌어다 놓아 넣고, 넣은 파일은 칸 안에 이름으로 (초록 점 = 반영됨, 회색 = 아직) + 지우기 */
function BinBox({ icon, label, hint, files, disabled, onFiles, onDelete }: { icon: string; label: string; hint: string; files: SourceFile[]; disabled: boolean; onFiles: (f: File[]) => void; onDelete?: (f: SourceFile) => void }) {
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
          {files.map((f) => (
            <li key={f.id}>
              <i className={`mv-dot ${f.tone === 'ok' ? 'on' : ''}`} role="img" aria-label={f.tone === 'ok' ? '반영됨' : '아직'} />
              <span className="mv-file-name">{f.name}</span>
              {onDelete && <button type="button" className="mv-del" disabled={disabled} onClick={() => onDelete(f)} aria-label={`${f.name} 지우기`}><Trash2 size={14} aria-hidden /></button>}
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </div>
  );
}

/** 이 과목에 무엇이 있나 — 초록 점 = 있음, 회색 = 아직. 반영한 장은 줄 끝 [다시 만들기]로 그 줄 아래에 판을 편다 */
function Overview({ chapters, lectures, feedback, busy, onRemake }: { chapters: ChapterRow[]; lectures: LectureRow[]; feedback: string; busy: boolean; onRemake?: (chapter: string, parts: MakePart[], feedback: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const dot = (on: boolean, what: string) => <i className={`mv-dot ${on ? 'on' : ''}`} role="img" aria-label={`${what} ${on ? '있음' : '아직'}`} />;
  return (
    <div className="mv-have">
      {chapters.length > 0 && (
        <table className="mv-table">
          <thead><tr><th>장</th><th>개념</th><th>설명</th><th>문제</th>{onRemake && <th><span className="sr-only">다시 만들기</span></th>}</tr></thead>
          <tbody>{chapters.map((c) => [
            <tr key={c.key}>
              <td><b>{c.key}</b> {c.title}</td><td>{dot(c.concept, '개념')}</td><td>{dot(c.explain, '설명')}</td><td>{dot(c.quiz, '문제')}</td>
              {onRemake && <td className="mv-remake">{c.made && <Button variant="ghost" size="small" disabled={busy} aria-expanded={open === c.key} onClick={() => setOpen(open === c.key ? null : c.key)}>다시 만들기</Button>}</td>}
            </tr>,
            open === c.key && onRemake && <tr key={`${c.key}-form`} className="mv-remake-row"><td colSpan={5}><RemakeForm chapter={c.key} feedback={feedback} disabled={busy} onSubmit={(parts, fb) => { setOpen(null); onRemake(c.key, parts, fb); }} /></td></tr>,
          ])}</tbody>
        </table>
      )}
      {lectures.length > 0 && (
        <div className="mv-lectures"><span className="muted">수업</span>{lectures.map((l) => <span key={l.id} className="mv-lec">{dot(l.done, `${l.date} 수업 반영`)}{l.date}</span>)}</div>
      )}
    </div>
  );
}

/** 방금 바뀐 곳 — 장마다 한 줄, 누르면 그 장의 공부 화면 */
function ChangedList({ rows }: { rows: ChangedRow[] }) {
  return (
    <section className="mv-changed" aria-labelledby="mv-changed-h">
      <p id="mv-changed-h" className="mv-changed-h">방금 바뀐 곳</p>
      <ul>
        {rows.map((r) => (
          <li key={r.key}>
            <button type="button" className="mv-go" disabled={!r.onGo} onClick={r.onGo}>
              <i className="mv-dot on" aria-hidden /><b>{r.key}</b><span className="mv-go-title">{r.title}</span><ArrowRight size={16} aria-label="바로 가기" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 단계마다 할 일 한 줄 + 예시 그림. 그림 파일이 아직 없으면 그 자리에 결과 모양을 글로 보인다 */
function Guide({ id, text, pic }: { id: string; text: string; pic: 'add' | 'read' | 'make' | 'done' }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="mv-guide">
      <h2 id={id}>{text}</h2>
      <img className="mv-guide-pic" src={`${import.meta.env.BASE_URL}guide/make-${pic}.webp`} alt="" hidden={!shown} onLoad={() => setShown(true)} onError={() => setShown(false)} />
      {!shown && <p className="mv-guide-text muted">{RESULT_SHAPE[pic]}</p>}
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
