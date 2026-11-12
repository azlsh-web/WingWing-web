/* eslint-disable react-refresh/only-export-components -- AI 왕복 부품과 도우미를 한 파일에 둔다 */
/**
 * AI 왕복 공통 부품: 🔗 외부 AI 바로가기 + 답 붙여넣기 칸(즉시 검사).
 * 🪄 마술봉과 ⚔️ 문제 도전이 같이 쓴다.
 */
import { useRef, useState, type DragEvent } from 'react';
import type { TextIssue } from '../../../core';
import { Button } from '../../../ui';
import { readResultZip } from './bundle';

export const AI_LINKS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/', domain: 'chatgpt.com' },
  { name: 'Claude', url: 'https://claude.ai/new', domain: 'claude.ai' },
  { name: 'Gemini', url: 'https://gemini.google.com/app', domain: 'gemini.google.com' },
];

export function AiLinks() {
  return (
    <nav className="ai-links" aria-label="외부 AI 열기">
      {/* 글자 없이 그 AI 아이콘만 (이름은 마우스를 올리면·화면 읽기에서) */}
      {AI_LINKS.map((a) => (
        <a key={a.name} href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`${a.name} 열기`} title={`${a.name} 열기`}>
          <img src={`https://www.google.com/s2/favicons?domain=${a.domain}&sz=64`} alt="" width={22} height={22} />
        </a>
      ))}
    </nav>
  );
}

/** 프롬프트를 클립보드에 복사. 권한 창 등으로 응답이 없으면 false(직접 복사 안내) */
export async function copyText(text: string): Promise<boolean> {
  const timeout = new Promise<boolean>((r) => window.setTimeout(() => r(false), 1500));
  return Promise.race([navigator.clipboard.writeText(text).then(() => true, () => false), timeout]);
}

/**
 * 답 받기 칸. AI가 준 결과 zip을 끌어다 놓거나(기본), 답 글을 붙여넣는다(예비).
 * 받는 순간 check()로 검사하고, 통과하면 입력칸 대신 [✨ 반영] 버튼이 뜬다. zip 안 그림은 onFigures로 넘긴다.
 */
export function PasteBox({ onCheck, ready, errors, busy, applyLabel, onApply, onReset, summary, warnings, onFigures }: {
  onCheck: (text: string) => void;
  ready: boolean;
  errors: TextIssue[];
  busy: boolean;
  applyLabel: string;
  onApply: () => void;
  onReset: () => void;
  summary?: string;
  warnings?: TextIssue[];
  onFigures?: (figures: Map<string, Blob>) => void;
}) {
  const [answer, setAnswer] = useState('');
  const [over, setOver] = useState(false);
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

  function check(text: string) {
    setAnswer(text);
    setNotice('');
    onCheck(text);
  }
  async function readFile(file: File | null | undefined) {
    if (!file) return;
    if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
      try {
        const r = await readResultZip(file);
        if (r.figures.size) onFigures?.(r.figures);
        if (!r.text) { setNotice('zip 안에 answer.txt가 없어요. AI에게 "answer.txt를 넣은 zip으로 다시 줘"라고 하거나 답 글을 붙여넣어 주세요.'); return; }
        check(r.text);
        setAnswer(`📦 ${file.name}에서 answer.txt${r.figures.size ? `와 그림 ${r.figures.size}개` : ''}를 읽었어요.

${r.text}`);
      } catch { setNotice('zip 파일을 읽지 못했어요. 다시 받아 보거나 답 글을 붙여넣어 주세요.'); }
      return;
    }
    if (!/\.(txt|md)$/i.test(file.name) && !file.type.startsWith('text/')) { setNotice('결과 zip이나 .txt 파일만 읽을 수 있어요.'); return; }
    check(await file.text());
  }

  if (ready) {
    return (
      <div className="ai-ready">
        <Button variant="primary" className="ai-go" disabled={busy} onClick={onApply}>{busy ? '반영하는 중…' : applyLabel}</Button>
        {summary && <p className="ai-summary">{summary}</p>}
        {!!warnings?.length && <ul className="ai-warn">{warnings.map((w, i) => <li key={i}>{w.line > 0 && `${w.line}번째 줄: `}{w.message}</li>)}</ul>}
        <button className="ai-again" onClick={() => { setAnswer(''); onReset(); }}>다른 답 넣기</button>
      </div>
    );
  }
  return (
    <div
      className={`ai-drop ${over ? 'over' : ''}`}
      onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); void readFile(e.dataTransfer.files[0]); }}
    >
      <textarea
        className={`ui-input ai-answer ${errors.length ? 'invalid' : ''}`}
        rows={4}
        value={answer}
        placeholder={'AI가 준 결과 zip을 여기에 끌어다 놓기\n(zip이 없으면 답 글 전체를 Ctrl+V)'}
        onPaste={(e) => { const t = e.clipboardData.getData('text'); if (t) { e.preventDefault(); check(t); } }}
        onChange={(e) => { const v = e.target.value; setAnswer(v); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => check(v), 400); }}
        aria-invalid={errors.length > 0}
        aria-label="AI 답 붙여넣기"
      />
      <div className="ai-drop-row">
        <button className="ai-file" onClick={() => fileInput.current?.click()}>📂 결과 zip 고르기</button>
        <input ref={fileInput} type="file" accept=".zip,application/zip,.txt,.md,text/plain" hidden onChange={(e) => void readFile(e.target.files?.[0])} />
      </div>
      {errors.length > 0 && (
        <ul className="ai-errors" role="alert">
          {errors.slice(0, 6).map((e, i) => <li key={i}>{e.line > 0 && <code>{e.line}번째 줄</code>} {e.message}</li>)}
          {errors.length > 6 && <li>외 {errors.length - 6}개</li>}
        </ul>
      )}
      {notice && <p className="ai-errors" role="alert">{notice}</p>}
    </div>
  );
}
