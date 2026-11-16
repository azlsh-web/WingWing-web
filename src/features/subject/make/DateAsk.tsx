import { useState } from 'react';
import { Button } from '../../../ui';

/** 이름에서 날짜를 못 찾은 전사본: 그날을 고르게 한다 */
export function DateAsk({ file, year, onDone }: { file: File; year: number; onDone: (date: string | null) => Promise<void> }) {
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
