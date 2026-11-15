/**
 * ① 원본 넣기 — 5칸(교재·강의노트·기출·수업 전사본·기타). 파일마다 판정해서
 * 글자 PDF·md는 바로 자료로, 스캔·사진은 자료로 넣고 ②에서 읽게, 전사본 txt는 그날 수업 기록으로,
 * PPT·노션·녹음은 사람 할 일 카드(바로 갈 곳 링크)로 보여 준다.
 */
import { useRef, useState, type DragEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { Id, LectureSession, Material, MaterialKind, SubjectSnapshot } from '../../../types/schema';
import { Button, useToast } from '../../../ui';
import { dismissUpload, enqueueMaterials, useUploads } from '../magic/uploads';
import { readZipEntries } from '../magic/zip';
import { BINS, judge, lectureDate, usefulInZip, type Bin, type TodoCard } from './judge';
import { isImage, isScanned } from './process';

type Waiting = { key: string; file: File };

/** onBusy = 아래 상태 막대에 지금 하는 일(전사본·사진 저장), onDone = 끝난 뒤 남길 한 줄 */
export function Sources({ snap, readIds, onBusy, onDone }: { snap: SubjectSnapshot; readIds: Id[]; onBusy: (label: string) => void; onDone: (text: string) => void }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const subjectId = snap.subject.id;
  // 진행 중인 것은 아래 상태 막대가 보여 주고, 여기엔 실패한 것만 남긴다
  const failed = useUploads(subjectId).filter((u) => u.status === 'error');
  const [todos, setTodos] = useState<{ key: string; name: string; card: TodoCard }[]>([]);
  const [undated, setUndated] = useState<Waiting[]>([]);
  const [over, setOver] = useState<Bin | null>(null);
  const year = snap.subject.termYear ?? new Date().getFullYear();

  async function saveLecture(file: File, date: string) {
    const text = (await file.text()).trim();
    if (!text) { toast(`${file.name}: 비어 있어요`, 'error'); return; }
    const old = snap.lectures.find((l) => l.date === date);
    await port.saveLectureSession({ id: old?.id, subjectId, date, liveScratchpad: old?.liveScratchpad ?? '', transcriptText: text, recording: old?.recording });
    await refresh(subjectId);
  }

  async function saveImage(file: File, kind: MaterialKind) {
    // 사진: 글자는 ②에서 ChatGPT가 읽는다 — 원본만 보관
    await port.createMaterial({ subjectId, name: file.name, kind, pageCount: 1, pages: [{ page: 1, text: '' }], file });
    await refresh(subjectId);
  }

  async function take(bin: Bin, files: File[]) {
    const pdfs: File[] = [];
    const saved: string[] = [];
    for (const [i, file] of files.entries()) {
      if (files.length > 1 || !/\.pdf$/i.test(file.name)) onBusy(`${file.name} 넣는 중 ${i + 1}/${files.length}`);
      const v = judge(file.name, bin);
      if (v.kind === 'todo') { setTodos((t) => [...t.filter((x) => x.card.title !== v.card.title), { key: `${file.name}-${Date.now()}`, name: file.name, card: v.card }]); continue; }
      if (v.kind === 'unzip') {
        try {
          const inner = (await readZipEntries(file)).filter((e) => usefulInZip(e.name));
          if (!inner.length) { toast(`${file.name}: 안에 md·txt·pdf가 없어요`, 'error'); continue; }
          await take(bin, inner.map((e) => new File([e.blob], e.name.split('/').pop()!, { type: /\.pdf$/i.test(e.name) ? 'application/pdf' : 'text/plain' })));
        } catch { toast(`${file.name}: zip을 열지 못했어요`, 'error'); }
        continue;
      }
      if (v.kind === 'lecture') {
        const date = lectureDate(file.name, year);
        if (date) await saveLecture(file, date).then(() => saved.push(`${Number(date.slice(5, 7))}/${Number(date.slice(8))}`), () => toast(`${file.name}: 넣지 못했어요`, 'error'));
        else setUndated((u) => [...u, { key: `${file.name}-${Date.now()}`, file }]);
        continue;
      }
      const kind = bin as MaterialKind;
      if (/\.(png|jpe?g|webp|gif|heic)$/i.test(file.name)) { await saveImage(file, kind).then(() => saved.push(file.name), () => toast(`${file.name}: 넣지 못했어요`, 'error')); continue; }
      pdfs.push(file); // PDF·md·txt: 글자를 뽑아 보관 (스캔인지는 뽑아 봐야 안다)
    }
    onBusy('');
    if (saved.length) onDone(`✓ ${bin === 'lecture' ? `수업 전사본 ${saved.join(', ')}` : saved.join(', ')}을 넣었어요`);
    if (pdfs.length) enqueueMaterials(port, refresh, subjectId, bin as MaterialKind, pdfs);
  }

  const onDrop = (bin: Bin) => (e: DragEvent) => { e.preventDefault(); setOver(null); void take(bin, [...e.dataTransfer.files]); };

  return (
    <div className="mk-sources">
      <div className="mk-bins">
        {BINS.map((b) => (
          <BinBox key={b.bin} bin={b} over={over === b.bin} onOver={setOver} onDrop={onDrop(b.bin)} onFiles={(f) => void take(b.bin, f)}
            items={b.bin === 'lecture' ? lectureItems(snap.lectures) : snap.materials.filter((m) => m.kind === b.bin).map((m) => materialItem(m, readIds))} />
        ))}
      </div>
      {failed.length > 0 && (
        <ul className="mk-uploads" role="alert">
          {failed.map((u) => <li key={u.id}>{u.name} — 넣지 못했어요: {u.error} <button className="mk-x" onClick={() => dismissUpload(u.id)} aria-label="닫기">✕</button></li>)}
        </ul>
      )}
      {undated.map((w) => <DateAsk key={w.key} file={w.file} year={year} onDone={async (date) => { if (date) await saveLecture(w.file, date); setUndated((u) => u.filter((x) => x.key !== w.key)); }} />)}
      {todos.map((t) => (
        <section key={t.key} className="mk-todo" aria-label="사람이 할 일">
          <div className="mk-todo-head">
            <strong>{t.card.title}</strong>
            <button className="mk-x" onClick={() => setTodos((x) => x.filter((y) => y.key !== t.key))} aria-label="닫기"><X size={16} aria-hidden /></button>
          </div>
          <p className="muted">{t.name}</p>
          <ol>{t.card.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          {t.card.links.length > 0 && <p className="mk-links">{t.card.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="mk-link">{l.label} ↗</a>)}</p>}
        </section>
      ))}
    </div>
  );
}

type Item = { id: string; name: string; tone: 'ok' | 'warn' | 'done'; why: string };

/** 점 색 = 판정 (글자 대신 점, 이유는 마우스·읽기 도구로) */
function materialItem(m: Material, readIds: Id[]): Item {
  if (isImage(m) || (isScanned(m) && m.kind !== 'textbook')) return readIds.includes(m.id) ? { id: m.id, name: m.name, tone: 'done', why: 'ChatGPT가 읽었어요' } : { id: m.id, name: m.name, tone: 'warn', why: '② 가공에서 ChatGPT가 읽어요' };
  if (isScanned(m)) return { id: m.id, name: m.name, tone: 'warn', why: '스캔본 — ② 가공에서 차례·장 쪽을 읽어요' };
  return { id: m.id, name: m.name, tone: 'ok', why: '글자가 있어 바로 써요' };
}
const lectureItems = (ls: LectureSession[]): Item[] =>
  ls.filter((l) => l.transcriptText.trim()).sort((a, b) => a.date.localeCompare(b.date)).map((l) => ({ id: l.id, name: `${Number(l.date.slice(5, 7))}/${Number(l.date.slice(8))} 수업`, tone: 'ok', why: '전사본이 있어요' }));

function BinBox({ bin, items, over, onOver, onDrop, onFiles }: { bin: (typeof BINS)[number]; items: Item[]; over: boolean; onOver: (b: Bin | null) => void; onDrop: (e: DragEvent) => void; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <section className={`mk-bin ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); onOver(bin.bin); }} onDragLeave={() => onOver(null)} onDrop={onDrop} aria-label={bin.label}>
      <header>
        <span className="mk-bin-name">{bin.icon} {bin.label}</span>
        <small className="muted">{bin.hint}</small>
      </header>
      {items.length > 0 && (
        <ul className="mk-items">
          {items.map((it) => <li key={it.id} title={it.why}><i className={`mk-dot ${it.tone}`} aria-label={it.why} />{it.name}</li>)}
        </ul>
      )}
      <Button size="small" variant="ghost" onClick={() => input.current?.click()}><Upload size={14} aria-hidden />넣기</Button>
      <input ref={input} type="file" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </section>
  );
}

/** 이름에서 날짜를 못 찾은 전사본: 그날을 고르게 한다 */
function DateAsk({ file, year, onDone }: { file: File; year: number; onDone: (date: string | null) => Promise<void> }) {
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <section className="mk-todo" aria-label="수업 날짜 고르기">
      <strong>{file.name} — 어느 날 수업인가요?</strong>
      <p className="muted">다음부터는 파일 이름에 날짜를 넣으면(예: 생명1029목.txt) 바로 들어가요.</p>
      <div className="mk-row">
        <input type="date" value={date} min={`${year}-01-01`} max={`${year}-12-31`} onChange={(e) => setDate(e.target.value)} aria-label="수업 날짜" />
        <Button size="small" variant="primary" disabled={!date || busy} onClick={() => { setBusy(true); void onDone(date).finally(() => setBusy(false)); }}>넣기</Button>
        <Button size="small" variant="ghost" disabled={busy} onClick={() => void onDone(null)}>빼기</Button>
      </div>
    </section>
  );
}
