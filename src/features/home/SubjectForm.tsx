import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { useData, useRefreshSubject, useSubjects } from '../../data/DataProvider';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../data/DataProvider';
import type { ClassSlot, Exam, ExamType, Id, SubjectSnapshot, TermSeason, TreeNode } from '../../types/schema';
import { SEASONS, SEASON_LABEL, buildTree, examUnits, subjectTerm, termOfDate, type Term } from '../../core';
import { Button, Modal, TimeSelect, useToast } from '../../ui';

import { DAYS, EXAM_TYPE_LABEL } from './labels';

/** 시험은 중간·기말 두 개만. 지웠다가 [+]로 다시 넣는다 */
const PRESET_NAMES = ['중간', '기말'];

/** 새 시험 줄: 아직 없는 쪽(중간 → 기말) */
function newExam(rows: { name: string }[]) {
  const name = PRESET_NAMES.find((n) => !rows.some((r) => r.name === n)) ?? '중간';
  return { key: key(), name, custom: false, date: '', end: '', tbd: false, location: '', examType: 'undecided' as ExamType, scopeNodeIds: [] as Id[] };
}

/** 중간 → 기말 → 그 밖(예전에 직접 넣은 이름) 순서 */
const sortExams = <T extends { name: string }>(rows: T[]) => [...rows].sort((a, b) => (PRESET_NAMES.indexOf(a.name) + 3) % 3 - (PRESET_NAMES.indexOf(b.name) + 3) % 3);

// 입력 줄마다 고유 key. 숫자 카운터는 개발 중 코드가 다시 불러와지면 0부터 다시 세서 줄끼리 key가 겹쳤다
const key = () => crypto.randomUUID();

/** date = 'YYYY-MM-DDTHH:mm'(시작, 로컬), end = 'HH:mm'(끝), tbd = 시간 미정 */
type ExamDraft = { key: string; id?: Id; name: string; custom: boolean; date: string; end: string; tbd: boolean; location: string; examType: ExamType; scopeNodeIds: Id[] };
/** 수업 한 줄 = 같은 시간에 하는 요일들. 저장할 때는 요일마다 ClassSlot 하나로 푼다 */
type SlotDraft = { key: string; days: ClassSlot['dayOfWeek'][]; startTime: string; endTime: string };
const WEEK: ClassSlot['dayOfWeek'][] = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터
const addMinutes = (v: string, add: number) => { const [h = 0, m = 0] = v.split(':').map(Number); const t = Math.min(h * 60 + m + add, 23 * 60 + 45); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const minutesOf = (v: string) => { const [h = 0, m = 0] = v.split(':').map(Number); return h * 60 + m; };

function groupSlots(schedule: ClassSlot[]): SlotDraft[] {
  const groups = new Map<string, SlotDraft>();
  for (const slot of schedule) {
    const k = `${slot.startTime}-${slot.endTime}`;
    const g = groups.get(k) ?? { key: key(), days: [], startTime: slot.startTime, endTime: slot.endTime };
    if (!g.days.includes(slot.dayOfWeek)) g.days.push(slot.dayOfWeek);
    groups.set(k, g);
  }
  return [...groups.values()];
}

/** 저장된 ISO ↔ 입력값 "YYYY-MM-DDTHH:mm"(로컬 시각) */
function toLocalInput(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 과목 만들기·고치기. snap이 있으면 고치기 */
export function SubjectForm({ snap, onClose, onCreated, defaultTerm, nextOrder }: {
  snap?: SubjectSnapshot; onClose: () => void; onCreated?: (id: Id) => void;
  /** 새 과목: 홈에서 고른 학기, 맨 아래 순서 */
  defaultTerm?: Term; nextOrder?: number;
}) {
  const port = useData();
  const client = useQueryClient();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const { data: subjects = [] } = useSubjects();
  const s = snap?.subject;
  const [name, setName] = useState(s?.name ?? '');
  const startTerm = s ? subjectTerm(s) : defaultTerm ?? termOfDate(new Date());
  const [termYear, setTermYear] = useState(startTerm.year);
  const [termSeason, setTermSeason] = useState<TermSeason>(startTerm.season);
  const [termStart, setTermStart] = useState(s?.termStart ?? '');
  const [termEnd, setTermEnd] = useState(s?.termEnd ?? '');
  const [code, setCode] = useState(s?.code ?? '');
  const [section, setSection] = useState(s?.section ?? '');
  const [professor, setProfessor] = useState(s?.professor ?? '');
  // 내 과목의 공개·친구 펜 — 만든 사람이 정한다 (개발자가 공개를 내리면 잠겨서 못 켠다)
  const [published, setPublished] = useState(s?.published === true);
  const [penEnabled, setPenEnabled] = useState(s?.penEnabled === true);
  const [scopeOpen, setScopeOpen] = useState<string | null>(null);
  const seasonal = termSeason === 'summer' || termSeason === 'winter';
  const tree = snap ? buildTree(snap.nodes) : [];
  // 새 과목은 시험 2개(중간·기말)와 빈 수업 2줄을 먼저 띄운다. 요일을 안 고른 수업 줄은 저장하지 않는다
  const [exams, setExams] = useState<ExamDraft[]>(() => !snap ? [newExam([]), newExam([{ name: '중간' }])] :
    sortExams((snap?.exams ?? []).map((e) => ({ key: key(), id: e.id, name: e.name, custom: !PRESET_NAMES.includes(e.name), date: toLocalInput(e.date), end: toLocalInput(e.endDate).slice(11, 16), tbd: !!e.timeTbd, location: e.location ?? '', examType: e.examType, scopeNodeIds: e.scopeNodeIds }))),
  );
  const [slots, setSlots] = useState<SlotDraft[]>(() => s ? groupSlots(s.schedule) : [{ key: key(), days: [], startTime: '09:00', endTime: '10:15' }, { key: key(), days: [], startTime: '10:30', endTime: '11:45' }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!saving) onClose(); };
  const patchExam = (k: string, patch: Partial<ExamDraft>) => setExams((rows) => rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const patchSlot = (k: string, patch: Partial<SlotDraft>) => setSlots((rows) => rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) return setError('과목명을 입력해 주세요.');
    if (subjects.some((x) => x.name === trimmed && x.id !== s?.id)) return setError('같은 이름의 과목이 이미 있어요.');
    if (exams.some((e) => !e.name.trim())) return setError('시험 이름을 입력하거나 빈 시험을 지워 주세요.');
    const picked = slots.filter((x) => x.days.length);
    if (picked.some((x) => x.startTime >= x.endTime)) return setError('수업 끝 시간은 시작 시간 이후로 골라 주세요.');
    if (seasonal && termStart && termEnd && termStart > termEnd) return setError('계절학기 마지막 수업일은 첫 수업일 뒤로 골라 주세요.');
    setSaving(true);
    setError('');
    const schedule = picked.flatMap(({ days, startTime, endTime }) => [...days].sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b)).map((dayOfWeek) => ({ dayOfWeek, startTime, endTime })));
    const examRows = exams.map((e) => ({
      id: e.id, name: e.name.trim(),
      date: e.date ? new Date(e.tbd ? `${e.date.slice(0, 10)}T00:00` : e.date).toISOString() : undefined,
      endDate: e.date && !e.tbd ? new Date(`${e.date.slice(0, 10)}T${e.end || addMinutes(e.date.slice(11, 16) || '09:00', 60)}`).toISOString() : undefined,
      timeTbd: !!e.date && e.tbd,
      location: e.location.trim() || undefined, examType: e.examType, scopeNodeIds: e.scopeNodeIds,
    }));
    try {
      const fields = {
        termYear, termSeason,
        termStart: seasonal ? termStart || undefined : undefined, termEnd: seasonal ? termEnd || undefined : undefined,
        code: code.trim() || undefined, section: section.trim() || undefined, professor: professor.trim() || undefined,
      };
      if (s && snap) {
        await port.updateSubject(s.id, {
          name: trimmed, schedule, ...fields,
          // 바뀐 것만 보낸다 — 잠긴 과목에 공개를 다시 보내면 서버가 거절한다
          ...(published !== (s.published === true) ? { published } : {}),
          ...(penEnabled !== (s.penEnabled === true) ? { penEnabled } : {}),
        });
        const kept = new Set(examRows.flatMap((e) => (e.id ? [e.id] : [])));
        await Promise.all(snap.exams.filter((e) => !kept.has(e.id)).map((e) => port.deleteExam(e.id)));
        await Promise.all(examRows.map((e) => port.saveExam({ ...e, subjectId: s.id } as Omit<Exam, 'id'> & { id?: Id })));
        await refresh(s.id);
        toast('과목 정보를 고쳤어요.');
      } else {
        const created = await port.createSubject({ name: trimmed, schedule, ...fields, sortOrder: nextOrder, exams: examRows.map((e) => ({ name: e.name, date: e.date, endDate: e.endDate, timeTbd: e.timeTbd, location: e.location, examType: e.examType, scopeNodeIds: e.scopeNodeIds })) });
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
          <label className="ui-field">과목명<input autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 생명과학" /></label>

          <div className="hf-row">
            <select aria-label="학년도" value={termYear} onChange={(e) => setTermYear(Number(e.target.value))}>
              {[termYear - 1, termYear, termYear + 1].map((y) => <option key={y} value={y}>{y}학년</option>)}
            </select>
            <select aria-label="학기" value={termSeason} onChange={(e) => setTermSeason(e.target.value as TermSeason)}>
              {SEASONS.map((x) => <option key={x} value={x}>{SEASON_LABEL[x]}</option>)}
            </select>
            {seasonal && (
              <>
                <label className="hf-inline">첫 수업일<input type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} /></label>
                <label className="hf-inline">마지막 수업일<input type="date" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></label>
              </>
            )}
          </div>
          <div className="hf-row">
            <input aria-label="과목 코드 (선택)" placeholder="과목 코드 (선택)" value={code} maxLength={30} onChange={(e) => setCode(e.target.value)} className="hf-short" />
            <input aria-label="분반 (선택)" placeholder="분반 (선택)" value={section} maxLength={30} onChange={(e) => setSection(e.target.value)} className="hf-short" />
            <input aria-label="교수 (선택)" placeholder="교수 (선택)" value={professor} maxLength={40} onChange={(e) => setProfessor(e.target.value)} className="hf-short" />
          </div>

          {s && (
            <section className="hf-sec" aria-label="공개">
              <label className="hf-check">
                <input type="checkbox" checked={published} disabled={s.publishLocked === true && !published} onChange={(e) => setPublished(e.target.checked)} />
                <span>공개 — 열람 승인된 모두가 이 과목을 봐요{s.publishLocked ? ' (개발자가 공개를 내려 잠겼어요)' : ''}</span>
              </label>
              <label className="hf-check">
                <input type="checkbox" checked={penEnabled} onChange={(e) => setPenEnabled(e.target.checked)} />
                <span>친구 펜 허용 — 내용이 굳었을 때 켜요(장을 다시 반영하면 그 장의 펜 표시가 사라져요)</span>
              </label>
            </section>
          )}

          <section className="hf-sec">
            <div className="hf-head"><h3>수업</h3><Button size="small" variant="ghost" onClick={() => setSlots([...slots, { key: key(), days: [], startTime: '09:00', endTime: '10:15' }])} className="hf-add" aria-label="수업 추가" title="수업 추가"><Plus size={16} aria-hidden /></Button></div>
            <p className="hf-help">같은 시간이면 요일을 여러 개 눌러요. 휴강·보강·시간 변경은 홈 달력에서 그 날짜를 눌러 바꿔요.</p>
            {slots.map((slot, i) => (
              <div className="hf-row" key={slot.key}>
                <span className="hf-days" role="group" aria-label={`수업 ${i + 1} 요일`}>
                  {WEEK.map((d) => (
                    <button key={d} type="button" aria-pressed={slot.days.includes(d)}
                      onClick={() => patchSlot(slot.key, { days: slot.days.includes(d) ? slot.days.filter((x) => x !== d) : [...slot.days, d] })}>{DAYS[d]}</button>
                  ))}
                </span>
                <TimeSelect label={`수업 ${i + 1} 시작`} value={slot.startTime}
                  onChange={(v) => patchSlot(slot.key, { startTime: v, endTime: addMinutes(v, Math.max(15, minutesOf(slot.endTime) - minutesOf(slot.startTime))) })} />
                <span aria-hidden>→</span>
                <TimeSelect label={`수업 ${i + 1} 끝`} value={slot.endTime} after={slot.startTime} onChange={(v) => patchSlot(slot.key, { endTime: v })} />
                <Button variant="ghost" size="small" className="hf-row-del" aria-label={`수업 ${i + 1} 지우기`} onClick={() => setSlots(slots.filter((r) => r.key !== slot.key))}><X size={15} aria-hidden /></Button>
              </div>
            ))}
          </section>

          <section className="hf-sec">
            <div className="hf-head"><h3>시험</h3>{PRESET_NAMES.some((n) => !exams.some((e) => e.name === n)) && <Button size="small" variant="ghost" onClick={() => setExams(sortExams([...exams, newExam(exams)]))} className="hf-add" aria-label="시험 추가" title="시험 추가"><Plus size={16} aria-hidden /></Button>}</div>
            <p className="hf-help">오픈북이면 개념을 보며 풀고, 클로즈북·미정이면 5지선다를 풀 때 개념을 가려요. 범위를 비워 두면 그 시험 전에 들어온 단원이에요.</p>
            {exams.map((exam, i) => (
              <div key={exam.key} className="hf-exam-wrap">
              <div className="hf-row hf-exam">
                <strong className="hf-exam-label">{exam.name}</strong>
                <select aria-label={`시험 ${i + 1} 방식`} value={exam.examType} onChange={(e) => patchExam(exam.key, { examType: e.target.value as ExamType })}>{Object.entries(EXAM_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                {/* 날짜는 달력, 시간은 15분 간격 시작→끝. 시간을 모르면 [시간 미정], 날짜를 비우면 일시 미정 */}
                <input aria-label={`시험 ${i + 1} 날짜`} type="date" value={exam.date.slice(0, 10)} onChange={(e) => patchExam(exam.key, { date: e.target.value ? `${e.target.value}T${exam.date.slice(11, 16) || '09:00'}` : '' })} />
                {!exam.tbd && (
                  <>
                    <TimeSelect label={`시험 ${i + 1} 시작`} value={exam.date.slice(11, 16) || '09:00'} disabled={!exam.date}
                      onChange={(v) => patchExam(exam.key, { date: `${exam.date.slice(0, 10)}T${v}`, end: exam.end && exam.end <= v ? '' : exam.end })} />
                    <span aria-hidden>→</span>
                    <TimeSelect label={`시험 ${i + 1} 끝`} value={exam.end || addMinutes(exam.date.slice(11, 16) || '09:00', 60)} after={exam.date.slice(11, 16) || '09:00'} disabled={!exam.date}
                      onChange={(v) => patchExam(exam.key, { end: v })} />
                  </>
                )}
                <label className="hf-tbd"><input type="checkbox" checked={exam.tbd} onChange={(e) => patchExam(exam.key, { tbd: e.target.checked })} />시간 미정</label>
                {tree.length > 0 && <button type="button" className="hf-scope-btn" aria-expanded={scopeOpen === exam.key} onClick={() => setScopeOpen(scopeOpen === exam.key ? null : exam.key)}>범위 {exam.scopeNodeIds.length ? `${exam.scopeNodeIds.length}개 고름` : '자동'} ▾</button>}
                <Button variant="ghost" size="small" className="hf-row-del" aria-label={`시험 ${i + 1} 지우기`} onClick={() => setExams(exams.filter((r) => r.key !== exam.key))}><X size={15} aria-hidden /></Button>
              </div>
              {scopeOpen === exam.key && snap && (
                <ScopePicker tree={tree} picked={exam.scopeNodeIds} onChange={(ids) => patchExam(exam.key, { scopeNodeIds: ids })}
                  autoCount={examUnits(snap.nodes, snap.exams, { id: exam.id ?? '', subjectId: snap.subject.id, name: exam.name, examType: exam.examType, scopeNodeIds: [], date: exam.date ? new Date(exam.date).toISOString() : undefined }).length} />
              )}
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

/** 시험 범위: 장·절을 체크. 아무것도 안 고르면 자동(그 시험 전에 들어온 단원) */
function ScopePicker({ tree, picked, onChange, autoCount }: { tree: TreeNode[]; picked: Id[]; onChange: (ids: Id[]) => void; autoCount: number }) {
  const set = new Set(picked);
  const toggle = (id: Id) => onChange(set.has(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  const rows = (nodes: TreeNode[], depth: number): ReturnType<typeof Row>[] =>
    nodes.filter((n) => n.kind !== 'unit').flatMap((n) => [Row(n, depth), ...(depth < 1 ? rows(n.children, depth + 1) : [])]);
  const Row = (n: TreeNode, depth: number) => (
    <label key={n.id} className="hf-scope-row" style={{ paddingLeft: depth * 16 }}>
      <input type="checkbox" checked={set.has(n.id)} onChange={() => toggle(n.id)} />{n.label}
    </label>
  );
  return (
    <div className="hf-scope">
      <p className="hf-help">{picked.length ? '고른 장·절 아래 단원이 범위예요.' : `지금은 자동: 그 시험 전에 들어온 단원 ${autoCount}개 (기말은 중간 뒤부터)`}</p>
      {rows(tree, 0)}
      {picked.length > 0 && <button type="button" className="link" onClick={() => onChange([])}>자동으로 되돌리기</button>}
    </div>
  );
}
