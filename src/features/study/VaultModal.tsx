/**
 * 0단계 — 과목별 자료 보관함.
 * 원초 자료: PDF·텍스트를 올리면 쪽마다 글자를 뽑아 저장하고 원본 파일도 둔다.
 * 날짜별 수업 기록: 녹음 전사본 + 라이브 메모. 아직 반영 안 된 기록이 있으면 🪄 마술봉이 켜진다.
 */
import { useRef, useState, type DragEvent } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { localDate, clockNow } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { Id, LectureSession, Material, SubjectSnapshot } from '../../types/schema';
import { Button, Chip, Modal, useToast } from '../../ui';
import { charCount, extractFile, isSparse } from './extract';

export function VaultModal({ snap, focusDate, onClose }: { snap: SubjectSnapshot; focusDate?: string; onClose: () => void }) {
  return (
    <Modal open title="📦 자료 보관함" onClose={onClose}>
      <div className="vault">
        <Materials snap={snap} />
        <Lectures snap={snap} focusDate={focusDate} />
      </div>
      <div className="ui-modal-actions"><Button variant="primary" onClick={onClose}>닫기</Button></div>
    </Modal>
  );
}

function Materials({ snap }: { snap: SubjectSnapshot }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function upload(files: FileList | File[] | null) {
    for (const file of Array.from(files ?? [])) {
      if (!/\.(pdf|txt|md)$/i.test(file.name)) { toast(`${file.name}: PDF나 .txt 파일만 올릴 수 있어요.`, 'error'); continue; }
      setBusy(`${file.name} 글자 뽑는 중…`);
      try {
        const { pageCount, pages } = await extractFile(file);
        setBusy(`${file.name} 저장하는 중…`);
        const kind = /\.pdf$/i.test(file.name) ? 'slides' : 'textbook';
        await port.createMaterial({ subjectId: snap.subject.id, name: file.name, kind, pageCount, pages, file });
        await refresh(snap.subject.id);
        if (isSparse({ pageCount, pages })) toast(`${file.name}: 글자가 거의 없어요(스캔본). 🦴 생성 때 원본을 내려받아 AI에 첨부하게 안내할게요.`);
      } catch (e) {
        toast(`${file.name}: ${e instanceof Error ? e.message : '올리지 못했어요.'}`, 'error');
      }
    }
    setBusy(null);
  }

  async function remove(m: Material) {
    if (!window.confirm(`'${m.name}'을 보관함에서 지울까요? 이미 만든 목차·개념은 그대로 남아요.`)) return;
    try { await port.deleteMaterial(m.id); await refresh(snap.subject.id); } catch { toast('지우지 못했어요.', 'error'); }
  }

  return (
    <section className="vault-sec">
      <header className="vault-head">
        <h3>📄 원초 자료 <span className="muted">강의노트 PDF · 교재 텍스트</span></h3>
        <Button size="small" onClick={() => input.current?.click()} disabled={!!busy}><Upload size={14} aria-hidden />올리기</Button>
        <input ref={input} type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
      </header>
      <div
        className={`vault-drop ${over ? 'over' : ''}`}
        onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files); }}
      >
        {busy ? <span role="status">{busy}</span> : <span>PDF나 .txt를 여기에 끌어다 놓으세요. 쪽마다 글자를 뽑아 저장하고, 원본도 함께 보관해요.</span>}
      </div>
      {snap.materials.length > 0 && (
        <ul className="vault-list">
          {snap.materials.map((m) => (
            <li key={m.id}>
              <span className="vault-name">{m.name}</span>
              <span className="muted">{m.pageCount}쪽 · 글자 {charCount(m.pages).toLocaleString()}자</span>
              {isSparse(m) && <Chip tone="warn">스캔본 · 원본 첨부 필요</Chip>}
              {m.storagePath && <Chip>원본 보관</Chip>}
              <button className="vault-del" aria-label={`${m.name} 지우기`} onClick={() => void remove(m)}><Trash2 size={14} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Lectures({ snap, focusDate }: { snap: SubjectSnapshot; focusDate?: string }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [date, setDate] = useState(focusDate ?? localDate(clockNow()));
  const [openId, setOpenId] = useState<Id | null>(() => snap.lectures.find((l) => l.date === focusDate)?.id ?? null);
  const sorted = [...snap.lectures].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const waiting = snap.lectures.filter((l) => !l.appliedAt && (l.transcriptText.trim() || l.liveScratchpad.trim())).length;

  async function add() {
    try {
      const lec = await port.saveLectureSession({ subjectId: snap.subject.id, date, liveScratchpad: '', transcriptText: '' });
      await refresh(snap.subject.id);
      setOpenId(lec.id);
    } catch { toast('기록을 만들지 못했어요.', 'error'); }
  }

  return (
    <section className="vault-sec">
      <header className="vault-head">
        <h3>🎙 날짜별 수업 기록 <span className="muted">녹음 전사본 · 라이브 메모</span></h3>
        {waiting > 0 && <Chip tone="accent">🪄 반영 대기 {waiting}</Chip>}
        <span className="vault-add">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="수업 날짜" />
          <Button size="small" onClick={() => void add()}>+ 기록</Button>
        </span>
      </header>
      {sorted.length === 0 && <p className="muted vault-empty">수업이 끝나면 그날 날짜로 기록을 만들고 전사본·메모를 넣으세요. 🪄 마술봉이 그 내용으로 개념을 보강해요.</p>}
      <ul className="vault-list">
        {sorted.map((l) => <LectureRow key={l.id} lec={l} open={openId === l.id} onToggle={() => setOpenId(openId === l.id ? null : l.id)} />)}
      </ul>
    </section>
  );
}

function LectureRow({ lec, open, onToggle }: { lec: LectureSession; open: boolean; onToggle: () => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [memo, setMemo] = useState(lec.liveScratchpad);
  const [transcript, setTranscript] = useState(lec.transcriptText);
  const [saving, setSaving] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const dirty = memo !== lec.liveScratchpad || transcript !== lec.transcriptText;
  const empty = !lec.liveScratchpad.trim() && !lec.transcriptText.trim();

  async function save(next = { memo, transcript }) {
    setSaving(true);
    try {
      await port.saveLectureSession({ id: lec.id, subjectId: lec.subjectId, date: lec.date, liveScratchpad: next.memo, transcriptText: next.transcript });
      await refresh(lec.subjectId);
    } catch { toast('기록을 저장하지 못했어요.', 'error'); }
    finally { setSaving(false); }
  }

  async function remove() {
    if (!window.confirm(`${lec.date} 기록을 지울까요?`)) return;
    try { await port.deleteLectureSession(lec.id); await refresh(lec.subjectId); } catch { toast('지우지 못했어요.', 'error'); }
  }

  return (
    <li className={`vault-lec ${open ? 'open' : ''}`}>
      <button className="vault-lec-head" aria-expanded={open} onClick={onToggle}>
        <strong>{lec.date}</strong>
        {lec.appliedAt ? <Chip tone="ok">✓ 반영됨</Chip> : empty ? <Chip>비어 있음</Chip> : <Chip tone="accent">🪄 반영 대기</Chip>}
        <span className="muted vault-preview">{(lec.liveScratchpad || lec.transcriptText).replace(/\s+/g, ' ').slice(0, 50)}</span>
      </button>
      {open && (
        <div className="vault-lec-body">
          <label className="ui-field">라이브 메모<textarea className="ui-input" rows={4} value={memo} placeholder="수업 중에 막 적은 메모" onChange={(e) => setMemo(e.target.value)} onBlur={() => dirty && void save()} /></label>
          <label className="ui-field">녹음 전사본
            <textarea className="ui-input" rows={6} value={transcript} placeholder="클로바노트 등의 전사본을 붙여 넣거나 .txt를 올리세요" onChange={(e) => setTranscript(e.target.value)} onBlur={() => dirty && void save()} />
          </label>
          <div className="vault-lec-actions">
            <Button size="small" onClick={() => file.current?.click()}><Upload size={14} aria-hidden />전사본 .txt</Button>
            <input ref={file} type="file" accept=".txt,text/plain" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const text = (await f.text()).trim();
              setTranscript(text);
              await save({ memo, transcript: text });
            }} />
            {dirty && <Button size="small" variant="primary" disabled={saving} onClick={() => void save()}>{saving ? '저장 중…' : '저장'}</Button>}
            <button className="vault-del" aria-label="기록 지우기" onClick={() => void remove()}><Trash2 size={14} aria-hidden /></button>
          </div>
        </div>
      )}
    </li>
  );
}
