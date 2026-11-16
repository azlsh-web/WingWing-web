/**
 * 내 과목 문제의 🚩 신고 · 공유 신청 — 만든 사람이 처리한다(2026-11-16 역할 정리, 예전엔 관리 화면에만 있었다).
 * 서버가 내 과목 것만 주고, 개발자가 아니면 사람 이름은 닉네임만 준다.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import { QUIZ_FORMAT_LABEL, type Id } from '../../../types/schema';
import { Button } from '../../../ui';

export function QuizInbox({ subjectId }: { subjectId: Id }) {
  const port = useData();
  const client = useQueryClient();
  const refresh = useRefreshSubject();
  const reports = useQuery({ queryKey: ['quiz-reports'], queryFn: () => port.listQuizReports() });
  const requests = useQuery({ queryKey: ['quiz-requests'], queryFn: () => port.listQuizRequests() });
  const [busy, setBusy] = useState('');
  const mineReports = (reports.data ?? []).filter((r) => r.quiz.subjectId === subjectId);
  const mineRequests = (requests.data ?? []).filter((r) => r.subjectId === subjectId);
  if (!mineReports.length && !mineRequests.length) return null;

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); await Promise.all([client.invalidateQueries({ queryKey: ['quiz-reports'] }), client.invalidateQueries({ queryKey: ['quiz-requests'] }), refresh(subjectId)]); }
    finally { setBusy(''); }
  };
  const answer = (choices: { text: string }[], i: number | null) => (i === null ? '-' : choices[i]?.text ?? '');

  return (
    <section className="mk-step" aria-labelledby="mk-inbox">
      <h2 id="mk-inbox">🚩 신고 · 공유 신청</h2>
      <p className="muted mk-sub">이 과목 문제에 들어온 것이에요. 만든 사람이 정해요.</p>
      {mineReports.map((r) => (
        <div key={r.id} className="mk-check">
          <p><strong>🚩 {r.reporter?.nickname ?? '익명'}</strong>: {r.message}</p>
          <p className="muted">[{QUIZ_FORMAT_LABEL[r.quiz.format]}] {r.quiz.question} — 정답 {answer(r.quiz.choices, r.quiz.answerIndex)}</p>
          <div className="mk-row">
            <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`rr${r.id}`, () => port.resolveQuizReport(r.id, 'retire'))}>문제 내리기</Button>
            <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`rd${r.id}`, () => port.resolveQuizReport(r.id, 'dismiss'))}>그대로 두기</Button>
          </div>
        </div>
      ))}
      {mineRequests.map((q) => (
        <div key={q.id} className="mk-check">
          <p><strong>✍️ {q.author?.name ?? '익명'}</strong>이 모두와 나누고 싶어 해요</p>
          <p className="muted">[{QUIZ_FORMAT_LABEL[q.format]}] {q.question} — 정답 {answer(q.choices, q.answerIndex)}</p>
          <div className="mk-row">
            <Button size="small" variant="primary" disabled={!!busy} onClick={() => void act(`qa${q.id}`, () => port.reviewQuiz(q.id, true))}>나누기</Button>
            <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`qr${q.id}`, () => port.reviewQuiz(q.id, false))}>안 나누기</Button>
          </div>
        </div>
      ))}
    </section>
  );
}
