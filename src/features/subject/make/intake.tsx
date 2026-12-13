/**
 * 🪄 원본 넣기 — 칸(교재·강의노트·기출·수업 전사본·기타)에 넣은 파일을 판정해서
 * PDF·md는 글자를 뽑아 자료로(가공은 할 일이 정한다), 사진은 원본만 자료로, 전사본 txt는 그날 수업 기록으로,
 * PPT·노션·녹음은 사람 할 일 카드(바로 갈 곳 링크)로. 이름에 날짜가 없는 전사본은 날짜를 묻는다.
 */
import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { MaterialKind, SubjectSnapshot } from '../../../types/schema';
import { useToast } from '../../../ui';
import { dismissUpload, enqueueMaterials, useUploads } from '../magic/uploads';
import { readZipEntries } from '../magic/zip';
import { DateAsk } from './DateAsk';
import { judge, lectureDate, usefulInZip, type Bin, type TodoCard } from './judge';
import { failText } from './magicText';

type Waiting = { key: string; file: File };

/** onBusy = 아래 상태 막대에 지금 하는 일(전사본·사진 저장), onDone = 끝난 뒤 남길 한 줄. take = 칸에 넣은 파일, extra = 원본 칸 아래에 보일 것(있을 때만) */
export function useIntake({ snap, onBusy, onDone }: { snap: SubjectSnapshot; onBusy: (label: string) => void; onDone: (text: string) => void }): { take: (bin: Bin, files: File[]) => Promise<void>; extra: ReactNode } {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const subjectId = snap.subject.id;
  // 진행 중인 것은 아래 상태 막대가 보여 주고, 여기엔 실패한 것만 남긴다
  const failed = useUploads(subjectId).filter((u) => u.status === 'error');
  const [todos, setTodos] = useState<{ key: string; name: string; card: TodoCard }[]>([]);
  const [undated, setUndated] = useState<Waiting[]>([]);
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

  // 날짜를 고른 전사본: 저장이 안 되면 묻는 칸을 남기고 까닭을 알린다(전에는 아무 반응이 없었다). 빼기는 넣지 않았다고 알린다
  async function pickDate(w: Waiting, date: string | null) {
    if (!date) {
      setUndated((u) => u.filter((x) => x.key !== w.key));
      toast(`${w.file.name}: 넣지 않았어요`);
      return;
    }
    try {
      await saveLecture(w.file, date);
      setUndated((u) => u.filter((x) => x.key !== w.key));
      onDone(`✓ 수업 전사본 ${Number(date.slice(5, 7))}/${Number(date.slice(8))}을 넣었어요`);
    } catch (e) {
      toast(`${w.file.name}: 넣지 못했어요. ${failText(e)}`, 'error');
    }
  }

  const extra = failed.length || undated.length || todos.length ? (
    <div className="mk-sources">
      {failed.length > 0 && (
        <ul className="mk-uploads" role="alert">
          {failed.map((u) => <li key={u.id}>{u.name} · 넣지 못했어요: {u.error} <button className="mk-x" onClick={() => dismissUpload(u.id)} aria-label="닫기">✕</button></li>)}
        </ul>
      )}
      {undated.map((w) => <DateAsk key={w.key} file={w.file} year={year} onDone={(date) => pickDate(w, date)} />)}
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
  ) : null;
  return { take, extra };
}
