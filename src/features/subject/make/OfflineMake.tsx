import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../../ui';
import { downloadBlob } from '../magic/zip';
import { BINS } from './judge';
import { openOfflineDraft, packOfflineDraft } from './offlineArchive';
import { chapterNumber, generateOffline, type OfflineDraft, type OfflineProgressCache } from './offlineGeneration';
import { classifyOfflineFolder, prepareOfflineSources, type OfflineSource, type OfflineSources } from './offlineSources';
import './OfflineMake.css';

export type OfflineResult = { draft: OfflineDraft; sources: OfflineSources };

export function OfflineMake({ subject, disabled, existing, onApply }: {
  subject: string; disabled: boolean; existing: number[]; onApply: (result: OfflineResult) => void;
}) {
  const [files, setFiles] = useState<OfflineSource[]>([]);
  const [notePath, setNotePath] = useState('');
  const [chapter, setChapter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<OfflineResult | null>(null);
  const [readingZip, setReadingZip] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const zipPicker = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const cache = useRef<OfflineProgressCache>(new Map());
  const progressId = useId();
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const notes = files.filter((source) => source.bin === 'slides' && /\.(?:md|txt|pdf)$/i.test(source.file.name));
  const note = notes.find((source) => source.path === notePath);
  const number = Number(chapter);
  const choices = files.filter((source) => source.bin !== 'slides' && (source.chapter === undefined || source.chapter === number));
  const extra = choices.filter((source) => selected.includes(source.path));
  const usePdf = extra.some((source) => source.bin === 'textbook' && /\.pdf$/i.test(source.file.name));
  const running = !!step;
  const locked = running || disabled || readingZip;

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!running) return;
    const prevent = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [running]);

  function suggested(sources: OfflineSource[], n: number) {
    const matching = sources.filter((source) => source.bin !== 'slides' && source.bin !== 'lecture' && !!n && source.chapter === n && !/\.pdf$/i.test(source.file.name));
    const archives = matching.filter((source) => source.bin === 'past-exam' && /\.zip$/i.test(source.path)).map((source) => source.path.slice(0, -4) + '/');
    return matching.filter((source) => source.bin !== 'past-exam' || !archives.some((prefix) => source.path.startsWith(prefix))).map((source) => source.path);
  }

  function chooseNote(path: string, sources = files) {
    const n = sources.find((source) => source.path === path)?.chapter;
    setNotePath(path);
    setChapter(n ? String(n) : '');
    setSelected(suggested(sources, n ?? 0));
    setResult(null);
  }

  function chooseFolder(picked: File[]) {
    const sources = classifyOfflineFolder(picked);
    setFiles(sources);
    chooseNote(sources.find((source) => source.bin === 'slides' && /\.(?:md|txt|pdf)$/i.test(source.file.name))?.path ?? '', sources);
    setFrom('');
    setThrough('');
    setError(sources.length ? '' : '교재, 강의노트, 수업전사본, 기출, 기타 중 하나가 있는 BaseData 폴더를 골라 주세요.');
  }

  async function generate() {
    if (controller.current || !note || !Number.isSafeInteger(number) || number <= 0 || locked) return;
    const abort = new AbortController();
    controller.current = abort;
    setError('');
    setResult(null);
    setProgress(undefined);
    setStep('원본 확인 중');
    try {
      const sources = await prepareOfflineSources({ note, selected: extra, chapter: number, bookRange: usePdf ? { from: Number(from), through: Number(through) } : undefined, signal: abort.signal, onStep: setStep });
      const draft = await generateOffline({
        ...sources, chapter: number, title: note.file.name.replace(/\.[^.]+$/, ''), signal: abort.signal, cache: cache.current,
        onProgress: (done, total, topic) => { setProgress({ done, total }); setStep(topic); },
      });
      setResult({ draft, sources });
    } catch (e) {
      setError(abort.signal.aborted ? '생성을 중지했어요.' : e instanceof Error ? e.message : '로컬 생성을 마치지 못했어요.');
    } finally {
      abort.abort();
      controller.current = null;
      setStep('');
    }
  }

  async function download() {
    if (!result) return;
    try {
      const zip = await packOfflineDraft(result, subject);
      downloadBlob(zip, `${subject}_${result.draft.chapter}_로컬생성.zip`);
    } catch {
      setError('생성 결과를 ZIP으로 묶지 못했어요.');
    }
  }

  async function loadZip(file: File) {
    setReadingZip(true);
    setError('');
    try {
      setResult(await openOfflineDraft(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : '로컬 생성 ZIP을 열지 못했어요.');
    } finally {
      setReadingZip(false);
    }
  }

  const alreadyExists = result && existing.includes(chapterNumber(result.draft.chapter) ?? 0);
  const stats = result?.draft.report.stats;
  return (
    <details className="offline-make">
      <summary>이 PC에서 생성</summary>
      <div className="offline-make-body">
        <p className="muted">로컬 모델을 실행한 뒤 BaseData 폴더를 선택해요. 생성에 쓰는 파일은 이 PC에서 읽어요.</p>
        <div className="offline-make-actions">
          <Button onClick={() => picker.current?.click()} disabled={locked}>BaseData 폴더 선택</Button>
          <input type="file" hidden ref={(el) => { picker.current = el; el?.setAttribute('webkitdirectory', ''); }} multiple
            onChange={(e) => { chooseFolder(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
          <Button onClick={() => zipPicker.current?.click()} disabled={locked}>생성 ZIP 열기</Button>
          <input type="file" hidden ref={zipPicker} accept=".zip" onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadZip(file);
            e.target.value = '';
          }} />
        </div>
        {readingZip && <p role="status">ZIP 검사 중</p>}
        {files.length > 0 && (
          <fieldset disabled={locked}>
            <legend>만들 범위</legend>
            <label>강의노트 <select value={notePath} onChange={(e) => chooseNote(e.target.value)}>
              <option value="">파일 선택</option>
              {notes.map((source) => <option key={source.path} value={source.path}>{source.file.name}</option>)}
            </select></label>
            <label>장 번호 <input type="number" min="1" value={chapter} onChange={(e) => {
              setChapter(e.target.value); setSelected(suggested(files, Number(e.target.value))); setResult(null);
            }} /></label>
            {BINS.filter((bin) => bin.bin !== 'slides').map((bin) => {
              const rows = choices.filter((source) => source.bin === bin.bin);
              if (!rows.length) return null;
              const allSelected = rows.every((row) => selected.includes(row.path));
              return <details key={bin.bin} className="offline-make-sources">
                <summary>{bin.label} <span className="muted">{rows.filter((row) => selected.includes(row.path)).length}/{rows.length}</span></summary>
                {bin.bin === 'past-exam' && rows.some((row) => /\.zip$/i.test(row.file.name)) && <p className="muted">기출 사진 ZIP에서는 앞의 세 장을 문제 형식 예시로 읽어요.</p>}
                <label><input type="checkbox" checked={allSelected} onChange={(e) => {
                  const paths = rows.map((row) => row.path);
                  setSelected(e.target.checked ? [...new Set([...selected, ...paths])] : selected.filter((p) => !paths.includes(p)));
                  setResult(null);
                }} /> 모두 선택</label>
                {rows.map((row) => <label key={row.path}><input type="checkbox" checked={selected.includes(row.path)} onChange={(e) => {
                  setSelected(e.target.checked ? [...selected, row.path] : selected.filter((p) => p !== row.path));
                  setResult(null);
                }} /> {row.file.name}</label>)}
              </details>;
            })}
            {usePdf && <div className="offline-make-range">
              <label>교재 시작 PDF 쪽 <input type="number" min="1" value={from} onChange={(e) => { setFrom(e.target.value); setResult(null); }} /></label>
              <label>교재 끝 PDF 쪽 <input type="number" min="1" value={through} onChange={(e) => { setThrough(e.target.value); setResult(null); }} /></label>
            </div>}
          </fieldset>
        )}
        <div className="offline-make-actions">
          <Button variant="primary" disabled={locked || !note || !Number.isSafeInteger(number) || number < 1 || (usePdf && (!from || !through))} onClick={() => void generate()}>생성</Button>
          {running && <Button onClick={() => controller.current?.abort()}>중지</Button>}
        </div>
        {running && <div role="status">
          <p id={progressId}>{step}{progress ? ` · ${progress.done}/${progress.total}` : ''}</p>
          <progress aria-labelledby={progressId} max={progress?.total} value={progress?.done} />
        </div>}
        {error && <p role="alert">{error}</p>}
        {result && stats && (
          <div className="mv-got" aria-label="로컬 생성 결과">
            <p><strong>{result.draft.title}</strong> · 단원 {stats.units} · 개념 {stats.items} · 문제 {stats.quizzes} · 그림 {result.draft.figures.length}</p>
            <p>OX {stats.byFormat.ox ?? 0} · 3지 {stats.byFormat.mc3 ?? 0} · 5지 {stats.byFormat.mc5 ?? 0}</p>
            <p role="status">검사 오류 {result.draft.report.errors.length} · 경고 {result.draft.report.warnings.length}</p>
            {(result.draft.report.errors.length > 0 || result.draft.report.warnings.length > 0) && <details>
              <summary>검사 내역</summary>
              <ul>{[...result.draft.report.errors, ...result.draft.report.warnings].map((issue, index) => <li key={index}>{issue.file} {issue.line || ''} · {issue.message}</li>)}</ul>
            </details>}
            <details><summary>생성 파일 보기</summary>
              {Object.entries(result.draft.files).map(([file, content]) => (
                <details key={file}><summary>{file}</summary><pre>{content}</pre></details>
              ))}
            </details>
            {alreadyExists && <p>이 과목에 같은 장이 있어요. 생성본은 ZIP으로 받을 수 있어요.</p>}
            <div className="offline-make-actions">
              <Button onClick={() => void download()}>ZIP 받기</Button>
              <Button variant="primary" disabled={disabled || !!alreadyExists || result.draft.report.errors.length > 0} onClick={() => onApply(result)}>과목에 반영</Button>
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
