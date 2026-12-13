/**
 * 내 과목 문제의 🚩 신고 · 공유 신청 — 과목 주인이 처리한다(2026-11-16 역할 정리).
 * 주인 판(SubjectCard) 아래에 들어온 것이 있을 때만 보인다 — 예전엔 🪄 화면 맨 아래에 있었다(2026-12-08 옮김).
 * 서버가 내 과목 것만 주고, 관리자가 아니면 사람 이름은 닉네임만 준다.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import { QUIZ_FORMAT_LABEL, type Id } from '../../types/schema';
import { Button, Markdown } from '../../ui';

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
  // 문제 · 정답은 수식 · 굵게가 든 마크다운 — 날글자로 보이지 않게 그린다 (2026-12-13)
  const answer = (choices: { text: string }[], i: number | null) => <Markdown inline markdown={i === null ? '-' : choices[i]?.text ?? ''} />;

  return (
    <section className="mg-inbox" aria-labelledby="mg-inbox-h">
      <h3 id="mg-inbox-h">🚩 신고 · 공유 신청</h3>
      <ul>
        {mineReports.map((r) => (
          <li key={`r${r.id}`}>
            <p><strong>🚩 {r.reporter?.nickname ?? '익명'}</strong> {r.message}</p>
            <p className="muted">[{QUIZ_FORMAT_LABEL[r.quiz.format]}] <Markdown inline markdown={r.quiz.question} /> · 정답 {answer(r.quiz.choices, r.quiz.answerIndex)}</p>
            <div className="mg-inbox-act">
              <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`rr${r.id}`, () => port.resolveQuizReport(r.id, 'retire'))}>문제 내리기</Button>
              <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`rd${r.id}`, () => port.resolveQuizReport(r.id, 'dismiss'))}>그대로 두기</Button>
            </div>
          </li>
        ))}
        {mineRequests.map((q) => (
          <li key={`q${q.id}`}>
            <p><strong>✍️ {q.author?.name ?? '익명'}</strong>이 모두와 나누고 싶어 해요</p>
            <p className="muted">[{QUIZ_FORMAT_LABEL[q.format]}] <Markdown inline markdown={q.question} /> · 정답 {answer(q.choices, q.answerIndex)}</p>
            <div className="mg-inbox-act">
              <Button size="small" variant="primary" disabled={!!busy} onClick={() => void act(`qa${q.id}`, () => port.reviewQuiz(q.id, true))}>나누기</Button>
              <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`qr${q.id}`, () => port.reviewQuiz(q.id, false))}>안 나누기</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
