/**
 * AI에 맡기는 카드 — 번호 붙은 세 줄만: 1 zip 받기 · 2 AI 열고 한 줄 보내기 · 3 돌려받은 파일 넣기 (2026-11-16 사용자: "해야 하는 것만 순서대로").
 * 요금제·모드·모델 안내는 처음 한 번만 보인다(알겠어요를 누르면 이 브라우저에선 다시 안 보임).
 * 모델 이름은 앱이 자주 바꾸므로 여기 한 곳에만 둔다(MODEL_EXAMPLE).
 */
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '../../../ui';

/** 2026-11-16 개발자 화면에 보이던 예 — 앱이 이름을 바꾸면 여기만 고친다 */
const MODEL_EXAMPLE = { ChatGPT: 'GPT-6.1 Sol High', Gemini: 'Hydrogen' } as const;
export type AiName = keyof typeof MODEL_EXAMPLE;

/** zip과 함께 보내는 고정 한 줄 (DECISIONS 2026-11-16) */
export const ONE_LINE = 'zip 안의 README.md가 지시의 전부야. 묻지 말고 README.md를 열어 그대로 끝까지 하고, 결과 파일을 돌려줘.';

const SEEN_KEY = 'mk-ai-first-seen';
function seen(): boolean {
  try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
}

/**
 * asked = zip을 이미 받았나(작업대 기록으로 판단 — 새로 고쳐도 2·3번이 이어진다).
 * zipExtra = zip 버튼 옆 작은 대안(쪽 PDF로 받기 등). resultName = 돌려받을 파일 이름(놓는 칸 문구).
 */
export function AiTask({ ai, zipName, onZip, asked, zipExtra, resultName, accept, onFiles, busy, children }: {
  ai: { name: AiName; url: string };
  zipName: string;
  onZip: () => void;
  asked: boolean;
  zipExtra?: ReactNode;
  resultName: string;
  accept: string;
  onFiles: (files: File[]) => void;
  busy: boolean;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [firstTime, setFirstTime] = useState(() => !seen());
  const copy = () => void navigator.clipboard.writeText(ONE_LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  const mode = ai.name === 'ChatGPT' ? 'Work' : '작업';
  return (
    <div className="mk-ai">
      {firstTime && (
        <div className="mk-first" role="note">
          <span><b>처음이면 확인</b> — ChatGPT·Gemini 둘 다 <b>유료 요금제</b>가 필요해요. 새 채팅은 <b>Work(작업) 모드</b>, 모델은 유료 모델(예: {MODEL_EXAMPLE[ai.name]})·추론 <b>Medium 이상</b>.</span>
          <Button size="small" variant="ghost" onClick={() => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* 저장 못 해도 이번엔 닫힌다 */ } setFirstTime(false); }}>알겠어요</Button>
        </div>
      )}
      {children}
      <ol className="mk-do">
        <li className={asked ? 'done' : 'now'}>
          <span className="mk-n" aria-hidden>1</span>
          <div className="mk-do-body">
          <div className="mk-row">
            <Button variant={asked ? 'ghost' : 'primary'} disabled={busy} onClick={onZip}>{asked ? 'zip 다시 받기' : 'zip 받기'}</Button>
            {zipExtra}
          </div>
          {asked && <small className="muted">다운로드 폴더에 <b>{zipName}</b>이 있어요.</small>}
          </div>
        </li>
        <li className={asked ? 'now' : ''}>
          <span className="mk-n" aria-hidden>2</span>
          <div className="mk-do-body">
          <div className="mk-row">
            <a href={ai.url} target="_blank" rel="noreferrer" className="mk-btn-link">{ai.name} 열기 ↗</a>
            <Button variant="ghost" onClick={copy}>{copied ? '✓ 복사했어요' : '한 줄 복사'}</Button>
          </div>
          <small className="muted">새 채팅({mode} 모드)의 입력칸 ＋로 zip을 붙이고, 복사한 한 줄을 붙여넣어 보내요.</small>
          </div>
        </li>
        <li className={asked ? 'now' : ''}>
          <span className="mk-n" aria-hidden>3</span>
          <div className="mk-do-body">
          <DropZone label={`${ai.name}가 돌려준 ${resultName}`} accept={accept} onFiles={onFiles} disabled={busy} />
          <small className="muted">{ai.name} 답의 파일 카드를 여기로 끌어다 놓거나, 내려받아 눌러서 골라요. 파일 대신 글로 답했으면 그 글을 복사해 이 화면에서 Ctrl+V.</small>
          </div>
        </li>
      </ol>
    </div>
  );
}

/** 큰 놓는 칸 — 눌러서 고르기도 된다 */
export function DropZone({ label, accept, onFiles, disabled, multiple = false }: { label: string; accept: string; onFiles: (f: File[]) => void; disabled: boolean; multiple?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <>
      <button type="button" className={`mk-zone ${over ? 'over' : ''}`} disabled={disabled} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); onFiles([...e.dataTransfer.files]); }}>
        <strong>{label}</strong>
        <span className="muted">여기에 놓기 · 눌러서 고르기</span>
      </button>
      <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </>
  );
}
