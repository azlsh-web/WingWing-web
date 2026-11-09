import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, BookOpen, CalendarDays, Plus, X } from 'lucide-react';
import type { HomePageProps } from '../../app/contracts';
import { queryKeys, useData, useSubjects, useSubjectSnapshot } from '../../data/DataProvider';
import type { ClassSlot, ExamType, Subject } from '../../types/schema';
import { Button, Modal, useToast } from '../../ui';
import './home.css';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const EXAM_TYPES: Record<ExamType, string> = { 'undecided': '방식 미정', 'closed-book': '클로즈북', 'open-book': '오픈북' };
type ExamDraft = { key: number; name: string; date: string; location: string; examType: ExamType };
type SlotDraft = ClassSlot & { key: number };

function SubjectCard({ subject, onOpen }: { subject: Subject; onOpen: () => void }) {
  const { data: snapshot, isError } = useSubjectSnapshot(subject.id);
  const units = snapshot?.nodes.filter((node) => node.kind === 'unit').length ?? 0;
  return (
    <button className="home-card" onClick={onOpen}>
      <span className="home-card-top"><span className="home-book"><BookOpen size={22} aria-hidden="true" /></span><ArrowUpRight size={20} aria-hidden="true" /></span>
      <span className="home-card-name">{subject.name}</span>
      <span className={`home-status ${units ? 'ready' : ''}`}>{snapshot ? units ? `학습 단원 ${units}개` : '뼈대 없음' : isError ? '학습 정보 확인 필요' : '학습 정보 확인 중'}</span>
      <span className="home-card-detail"><CalendarDays size={15} aria-hidden="true" />{subject.schedule.length ? subject.schedule.map((slot) => `${DAYS[slot.dayOfWeek]} ${slot.startTime}`).join(' · ') : '시간표 미정'}</span>
      <span className="home-card-footer">{snapshot?.exams.length ? `시험 ${snapshot.exams.length}개` : '등록된 시험 없음'}<span>{units ? '이어서 학습' : '학습 시작'} →</span></span>
    </button>
  );
}

function CreateSubject({ onClose }: { onClose: () => void }) {
  const port = useData();
  const client = useQueryClient();
  const toast = useToast();
  const nextKey = useRef(1);
  const savingRef = useRef(false);
  const [name, setName] = useState('');
  const [termStart, setTermStart] = useState('');
  const [termEnd, setTermEnd] = useState('');
  const [exams, setExams] = useState<ExamDraft[]>([]);
  const [slots, setSlots] = useState<SlotDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!savingRef.current) onClose(); };
  const updateExam = (key: number, patch: Partial<ExamDraft>) => setExams((rows) => rows.map((row) => row.key === key ? { ...row, ...patch } : row));
  const updateSlot = (key: number, patch: Partial<ClassSlot>) => setSlots((rows) => rows.map((row) => row.key === key ? { ...row, ...patch } : row));

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    if (!name.trim()) { setError('과목명을 입력해 주세요.'); return; }
    if (exams.some((exam) => !exam.name.trim())) { setError('시험명을 입력하거나 사용하지 않는 시험을 삭제해 주세요.'); return; }
    if (termStart && termEnd && termStart > termEnd) { setError('학기 종료일은 시작일 이후로 선택해 주세요.'); return; }
    if (slots.some((slot) => slot.startTime >= slot.endTime)) { setError('수업 종료 시간은 시작 시간 이후로 선택해 주세요.'); return; }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await port.createSubject({
        name: name.trim(), termStart: termStart || undefined, termEnd: termEnd || undefined,
        schedule: slots.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
        exams: exams.map((exam) => ({ name: exam.name.trim(), date: exam.date ? new Date(exam.date).toISOString() : undefined, location: exam.location.trim() || undefined, examType: exam.examType, scopeNodeIds: [] })),
      });
      await client.invalidateQueries({ queryKey: queryKeys.subjects });
      toast(`${name.trim()} 과목을 만들었어요.`);
      onClose();
    } catch { setError('과목을 저장하지 못했어요. 입력 내용을 유지했으니 다시 시도해 주세요.'); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return (
    <Modal open title="새 과목 만들기" onClose={close}>
      <p className="home-form-intro">과목부터 만들어 보세요. 시험과 수업 정보는 아는 만큼만 입력해도 괜찮아요.</p>
      <form onSubmit={(event) => void create(event)} className="home-form">
        <fieldset disabled={saving}>
          <label className="home-field">과목명 <span className="home-required">필수</span><input autoFocus required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="예: 생명과학 1" /></label>
          <section className="home-form-section" aria-labelledby="home-term-title">
            <h3 id="home-term-title">학기 기간 <span>선택</span></h3>
            <div className="home-form-pair"><label className="home-field">시작일<input type="date" value={termStart} onChange={(event) => setTermStart(event.target.value)} /></label><label className="home-field">종료일<input type="date" min={termStart || undefined} value={termEnd} onChange={(event) => setTermEnd(event.target.value)} /></label></div>
          </section>
          <section className="home-form-section" aria-labelledby="home-exams-title">
            <div className="home-section-heading"><h3 id="home-exams-title">시험 <span>선택</span></h3><Button size="small" onClick={() => setExams([...exams, { key: nextKey.current++, name: '', date: '', location: '', examType: 'undecided' }])}><Plus size={14} aria-hidden="true" />시험 추가</Button></div>
            {!exams.length && <p className="home-help">중간·기말 등 여러 시험을 등록할 수 있어요. 날짜와 장소는 비워 두면 미정으로 저장돼요.</p>}
            {exams.map((exam, index) => <div className="home-form-row" key={exam.key}>
              <div className="home-section-heading"><strong>시험 {index + 1}</strong><Button variant="ghost" size="small" aria-label={`시험 ${index + 1} 삭제`} onClick={() => setExams(exams.filter((row) => row.key !== exam.key))}><X size={16} aria-hidden="true" /></Button></div>
              <div className="home-form-pair"><label className="home-field">시험명<input required value={exam.name} onChange={(event) => updateExam(exam.key, { name: event.target.value })} placeholder="예: 중간고사" /></label><label className="home-field">시험 방식<select value={exam.examType} onChange={(event) => updateExam(exam.key, { examType: event.target.value as ExamType })}>{Object.entries(EXAM_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
              <div className="home-form-pair"><label className="home-field">일시 · 미정 가능<input type="datetime-local" value={exam.date} onChange={(event) => updateExam(exam.key, { date: event.target.value })} /></label><label className="home-field">장소 · 미정 가능<input value={exam.location} onChange={(event) => updateExam(exam.key, { location: event.target.value })} placeholder="예: 다산관 101호" /></label></div>
            </div>)}
          </section>
          <section className="home-form-section" aria-labelledby="home-schedule-title">
            <div className="home-section-heading"><h3 id="home-schedule-title">시간표 <span>선택</span></h3><Button size="small" onClick={() => setSlots([...slots, { key: nextKey.current++, dayOfWeek: 1, startTime: '09:00', endTime: '10:30' }])}><Plus size={14} aria-hidden="true" />수업 추가</Button></div>
            {!slots.length && <p className="home-help">매주 수업이 있는 요일과 시간을 추가해 주세요.</p>}
            {slots.map((slot, index) => <div className="home-slot" key={slot.key}>
              <label className="home-field">요일<select aria-label={`수업 ${index + 1} 요일`} value={slot.dayOfWeek} onChange={(event) => updateSlot(slot.key, { dayOfWeek: Number(event.target.value) as ClassSlot['dayOfWeek'] })}>{DAYS.map((day, value) => <option value={value} key={day}>{day}요일</option>)}</select></label>
              <label className="home-field">시작<input aria-label={`수업 ${index + 1} 시작 시간`} required type="time" value={slot.startTime} onChange={(event) => updateSlot(slot.key, { startTime: event.target.value })} /></label>
              <label className="home-field">종료<input aria-label={`수업 ${index + 1} 종료 시간`} required type="time" value={slot.endTime} onChange={(event) => updateSlot(slot.key, { endTime: event.target.value })} /></label>
              <Button variant="ghost" size="small" aria-label={`수업 ${index + 1} 삭제`} onClick={() => setSlots(slots.filter((row) => row.key !== slot.key))}><X size={16} aria-hidden="true" /></Button>
            </div>)}
          </section>
        </fieldset>
        {error && <p className="home-error" role="alert">{error}</p>}
        <div className="home-form-actions"><Button onClick={close} disabled={saving}>취소</Button><Button type="submit" variant="primary" disabled={saving}>{saving ? '만드는 중…' : '과목 만들기'}</Button></div>
      </form>
    </Modal>
  );
}

export function HomePage({ onOpenSubject }: HomePageProps) {
  const { data: subjects = [], isPending, isError, refetch } = useSubjects();
  const [creating, setCreating] = useState(false);
  return (
    <main className="home">
      <header className="home-header"><span className="home-brand"><BookOpen size={25} aria-hidden="true" />WingWing</span><span className="home-tagline">수업부터 시험까지, 나의 학습 공간</span></header>
      <section className="home-intro"><div><p className="home-eyebrow">나의 학습 공간</p><h1>오늘의 배움을 이어가세요.</h1><p>강의노트를 정리하고, 개념을 익히고, 문제로 확인해요.</p></div><span className="home-intro-icon" aria-hidden="true"><BookOpen size={52} strokeWidth={1.3} /></span></section>
      <section aria-labelledby="home-subjects-title"><div className="home-list-heading"><h2 id="home-subjects-title">내 과목 <span>{subjects.length}</span></h2><span>과목을 선택해 학습을 시작하세요</span></div>
        {isPending && <p role="status">과목을 불러오는 중이에요.</p>}
        {isError && <div className="home-error" role="alert">과목을 불러오지 못했어요. <Button size="small" onClick={() => void refetch()}>다시 시도</Button></div>}
        <div className="home-grid">{subjects.map((subject) => <SubjectCard key={subject.id} subject={subject} onOpen={() => onOpenSubject(subject.id)} />)}<button className="home-card home-new" onClick={() => setCreating(true)}><span className="home-add-icon"><Plus size={26} aria-hidden="true" /></span><strong>새 과목 추가</strong><span>새로운 배움을 담을 공간을 만들어요</span></button></div>
        {!isPending && !isError && !subjects.length && <p className="home-empty">아직 등록한 과목이 없어요. 첫 과목을 만들고 강의노트로 뼈대를 채워 보세요.</p>}
      </section>
      <footer className="home-footer">배운 것을 연결하고, 내 것으로 만드는 시간.</footer>
      {creating && <CreateSubject onClose={() => setCreating(false)} />}
    </main>
  );
}
