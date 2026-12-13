import { useState, type FormEvent } from 'react';
import { SEASONS, SEASON_LABEL, termKey, type Term } from '../../core';
import { Button, Modal } from '../../ui';
import { suggestTerm, termYearError, termYearRange } from './term';
import './TermForm.css';

export function TermForm({ terms, now, onAdd, onClose }: {
  terms: readonly Term[];
  /** 오늘 — 처음 값(오늘 학기의 다음 학기)과 받는 학년도 범위를 정한다 */
  now: Date;
  onAdd: (term: Term) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState('');
  // 처음 값: 오늘 학기의 다음 학기(목록에 이미 있으면 그다음). 예전엔 목록 맨 끝 학기 다음이라 2028이 나왔다
  const [first] = useState(() => suggestTerm(terms, now));
  const { min, max } = termYearRange(now);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // 브라우저 말풍선(영어일 수 있다) 대신 직접 검사해 한국어로 알린다 (form noValidate)
    const yearText = String(form.get('year') ?? '');
    const yearError = termYearError(yearText, now);
    if (yearError) { setError(yearError); return; }
    const season = SEASONS.find((value) => value === form.get('season'));
    if (!season) { setError('학기를 골라 주세요.'); return; }
    const term = { year: Number(yearText.trim()), season };
    if (terms.some((existing) => termKey(existing) === termKey(term))) {
      setError('이미 목록에 있는 학기예요.');
      return;
    }
    try {
      onAdd(term);
    } catch {
      setError('이 브라우저에 학기를 저장하지 못했어요. 다시 시도해 주세요.');
    }
  }

  return (
    <Modal open title="학기 추가" onClose={onClose}>
      <form onSubmit={submit} onChange={() => setError('')} noValidate>
        <div className="term-form-fields">
          <label className="ui-field">
            학년도
            <input name="year" type="number" inputMode="numeric" min={min} max={max} autoFocus
              defaultValue={first.year} aria-invalid={error.startsWith('학년도') || undefined} aria-describedby={error ? 'term-form-error' : undefined} />
          </label>
          <label className="ui-field">
            학기
            <select name="season" defaultValue={first.season}>
              {SEASONS.map((season) => <option key={season} value={season}>{SEASON_LABEL[season]}</option>)}
            </select>
          </label>
        </div>
        {error && <p id="term-form-error" className="term-form-error" role="alert">{error}</p>}
        <div className="ui-modal-actions">
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button variant="primary" type="submit">추가</Button>
        </div>
      </form>
    </Modal>
  );
}
