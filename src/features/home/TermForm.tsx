import { useState, type FormEvent } from 'react';
import { SEASONS, SEASON_LABEL, termKey, type Term } from '../../core';
import { Button, Modal } from '../../ui';
import './TermForm.css';

export function TermForm({ terms, onAdd, onClose }: {
  terms: readonly Term[];
  onAdd: (term: Term) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState('');
  const latest = terms[0]!;
  const nextSeason = SEASONS[SEASONS.indexOf(latest.season) + 1];
  const nextYear = nextSeason ? latest.year : latest.year + 1;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const year = Number(form.get('year'));
    const season = SEASONS.find((value) => value === form.get('season'));
    if (!season || !Number.isInteger(year) || year < 1000 || year > 9999) {
      setError('학년도를 네 자리 숫자로 입력하고 학기를 골라 주세요.');
      return;
    }
    const term = { year, season };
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
      <form onSubmit={submit} onChange={() => setError('')}>
        <div className="term-form-fields">
          <label className="ui-field">
            학년도
            <input name="year" type="number" inputMode="numeric" min={1000} max={9999} required autoFocus
              defaultValue={nextYear <= 9999 ? nextYear : undefined} />
          </label>
          <label className="ui-field">
            학기
            <select name="season" defaultValue={nextSeason ?? SEASONS[0]}>
              {SEASONS.map((season) => <option key={season} value={season}>{SEASON_LABEL[season]}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="term-form-error" role="alert">{error}</p>}
        <div className="ui-modal-actions">
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button variant="primary" type="submit">추가</Button>
        </div>
      </form>
    </Modal>
  );
}
