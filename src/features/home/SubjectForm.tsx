import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { useData, useRefreshSubject, useSubjects } from '../../data/DataProvider';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../data/DataProvider';
import type { ClassSlot, Exam, ExamType, Id, SubjectSnapshot } from '../../types/schema';
import { Button, Modal, TimeSelect, useToast } from '../../ui';

import { DAYS, EXAM_TYPE_LABEL } from './labels';

let seq = 0; // 입력 줄의 React key
const key = () => ++seq;

type ExamDraft = { key: number; id?: Id; name: string; date: string; location: string; examType: ExamType; scopeNodeIds: Id[] };
type SlotDraft = ClassSlot & { key: number };

/** 저장된 ISO ↔ 입력값 "YYYY-MM-DDTHH:mm"(로컬 시각) */
function toLocalInput(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 과목 만들기·고치기. snap이 있으면 고치기 */
export function SubjectForm({ snap, onClose, onCreated }: { snap?: SubjectSnapshot; onClose: () => void; onCreated?: (id: Id) => void }) {
  const port = useData();
  const client = useQueryClient();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const { data: subjects = [] } = useSubjects();
  const s = snap?.subject;
  const [name, setName] = useState(s?.name ?? '');
  const [termStart, setTermStart] = useState(s?.termStart ?? '');
  const [termEnd, setTermEnd] = useState(s?.termEnd ?? '');
  const [exams, setExams] = useState<ExamDraft[]>(() =>
    (snap?.exams ?? []).map((e) => ({ key: key(), id: e.id, name: e.name, date: toLocalInput(e.date), location: e.location ?? '', examType: e.examType, scopeNodeIds: e.scopeNodeIds })),
  );
  const [slots, setSlots] = useState<SlotDraft[]>(() => (s?.schedule ?? []).map((slot) => ({ ...slot, key: key() })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!saving) onClose(); };
  const patchExam = (k: number, patch: Partial<ExamDraft>) => setExams((rows) => rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const patchSlot = (k: number, patch: Partial<ClassSlot>) => setSlots((rows) => rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) return setError('과목명을 입력해 주세요.');
    if (subjects.some((x) => x.name === trimmed && x.id !== s?.id)) return setError('같은 이름의 과목이 이미 있어요.');
    if (exams.some((e) => !e.name.trim())) return setError('시험 이름을 입력하거나 빈 시험을 지워 주세요.');
    if (termStart && termEnd && termStart > termEnd) return setError('학기 종료일은 시작일 이후로 골라 주세요.');
    if (slots.some((x) => x.startTime >= x.endTime)) return setError('수업 종료 시간은 시작 시간 이후로 골라 주세요.');
    setSaving(true);
    setError('');
    const schedule = slots.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime }));
    const examRows = exams.map((e) => ({
      id: e.id, name: e.name.trim(), date: e.date ? new Date(e.date).toISOString() : undefined,
      location: e.location.trim() || undefined, examType: e.examType, scopeNodeIds: e.scopeNodeIds,
    }));
    try {
      if (s && snap) {
        await port.updateSubject(s.id, { name: trimmed, termStart: termStart || undefined, termEnd: termEnd || undefined, schedule });
        const kept = new Set(examRows.flatMap((e) => (e.id ? [e.id] : [])));
        await Promise.all(snap.exams.filter((e) => !kept.has(e.id)).map((e) => port.deleteExam(e.id)));
        await Promise.all(examRows.map((e) => port.saveExam({ ...e, subjectId: s.id } as Omit<Exam, 'id'> & { id?: Id })));
        await refresh(s.id);
        toast('과목 정보를 고쳤어요.');
      } else {
        const created = await port.createSubject({ name: trimmed, termStart: termStart || undefined, termEnd: termEnd || undefined, schedule, exams: examRows.map((e) => ({ name: e.name, date: e.date, location: e.location, examType: e.examType, scopeNodeIds: e.scopeNodeIds })) });
        await client.invalidateQueries({ queryKey: queryKeys.subjects });
        toast(`${trimmed} 과목을 만들었어요.`);
        onCreated?.(created.id);
      }
      onClose();
    } catch {
      setError('저장하지 못했어요. 입력은 그대로 두었으니 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title={s ? '과목 정보 고치기' : '새 과목'} onClose={close}>
      <form className="hf" onSubmit={(e) => void save(e)}>
        <fieldset disabled={saving}>
          <label className="ui-field">과목명<input autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 일반생물학" /></label>

          <section className="hf-sec">
            <div className="hf-head"><h3>시간표</h3><Button size="small" onClick={() => setSlots([...slots, { key: key(), dayOfWeek: 1, startTime: '09:00', endTime: '10:15' }])}><Plus size={14} aria-hidden />수업 추가</Button></div>
            <p className="hf-help">수업 시간에 홈 맨 위에 LIVE 배너가 떠요.</p>
            {slots.map((slot, i) => (
              <div className="hf-row" key={slot.key}>
                <select aria-label={`수업 ${i + 1} 요일`} value={slot.dayOfWeek} onChange={(e) => patchSlot(slot.key, { dayOfWeek: Number(e.target.value) as ClassSlot['dayOfWeek'] })}>{DAYS.map((d, v) => <option key={d} value={v}>{d}요일</option>)}</select>
                <TimeSelect label={`수업 ${i + 1} 시작`} value={slot.startTime} onChange={(v) => patchSlot(slot.key, { startTime: v })} />
                <span>–</span>
                <TimeSelect label={`수업 ${i + 1} 끝`} value={slot.endTime} onChange={(v) => patchSlot(slot.key, { endTime: v })} />
                <Button variant="ghost" size="small" aria-label={`수업 ${i + 1} 지우기`} onClick={() => setSlots(slots.filter((r) => r.key !== slot.key))}><X size={15} aria-hidden /></Button>
              </div>
            ))}
            <div className="hf-pair">
              <label className="ui-field">학기 시작<input type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
              <label className="ui-field">학기 끝<input type="date" min={termStart || undefined} value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
            </div>
          </section>

          <section className="hf-sec">
            <div className="hf-head"><h3>시험</h3><Button size="small" onClick={() => setExams([...exams, { key: key(), name: '', date: '', location: '', examType: 'undecided', scopeNodeIds: [] }])}><Plus size={14} aria-hidden />시험 추가</Button></div>
            <p className="hf-help">오픈북이면 문제를 개념 옆에, 클로즈북이면 시험지처럼 띄워요.</p>
            {exams.map((exam, i) => (
              <div className="hf-exam" key={exam.key}>
                <input aria-label={`시험 ${i + 1} 이름`} required value={exam.name} onChange={(e) => patchExam(exam.key, { name: e.target.value })} placeholder="중간" />
                <select aria-label={`시험 ${i + 1} 방식`} value={exam.examType} onChange={(e) => patchExam(exam.key, { examType: e.target.value as ExamType })}>{Object.entries(EXAM_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                {/* 날짜는 달력, 시간은 오전/오후·시·분(5분). 날짜를 비우면 일시 미정 */}
                <input aria-label={`시험 ${i + 1} 날짜`} type="date" value={exam.date.slice(0, 10)} onChange={(e) => patchExam(exam.key, { date: e.target.value ? `${e.target.value}T${exam.date.slice(11, 16) || '09:00'}` : '' })} />
                <TimeSelect label={`시험 ${i + 1} 시간`} value={exam.date.slice(11, 16) || '09:00'} disabled={!exam.date} onChange={(v) => patchExam(exam.key, { date: `${exam.date.slice(0, 10)}T${v}` })} />
                <Button variant="ghost" size="small" aria-label={`시험 ${i + 1} 지우기`} onClick={() => setExams(exams.filter((r) => r.key !== exam.key))}><X size={15} aria-hidden /></Button>
              </div>
            ))}
          </section>
        </fieldset>
        {error && <p className="hf-error" role="alert">{error}</p>}
        <div className="ui-modal-actions">
          <Button onClick={close} disabled={saving}>취소</Button>
          <Button type="submit" variant="primary" disabled={saving}>{saving ? '저장 중…' : s ? '저장' : '과목 만들기'}</Button>
        </div>
      </form>
    </Modal>
  );
}
