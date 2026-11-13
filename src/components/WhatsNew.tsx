/**
 * ✨ 새 기능 알아보기 — 오른쪽 아래 버튼. 사용법 안내처럼 화면에서 그 기능 자리를 하나씩 비추며 알려 준다.
 * 새 버전이면 점(●)이 붙고, 학습 화면에 처음 들어갈 때 한 번 저절로 보여 준다(처음 온 사람은 사용법 안내가 먼저라 건너뛴다).
 * 지금 화면에 자리가 없는 기능은 글 목록으로 보여 준다. 새 기능을 배포할 때 NEWS에 더하고 VERSION을 올린다.
 */
import { useEffect, useState } from 'react';
import { Button, Modal } from '../ui';
import { Tour, markTourSeen, tourSeen, type TourStep } from '../ui/Tour';

const VERSION = '2026-11-13c';
const KEY = `wingwing:news-${VERSION}`;
const SUBJECT_TOUR_KEY = 'wingwing:tour-v1'; // 학습 화면 사용법 안내 (features/subject/Tour)

const NEWS: (TourStep & { date: string })[] = [
  { date: '11/13', target: '.pet-menu', title: '🔥 도파민 펫쌤', body: '여기를 누르면 📘 교과서 펫쌤 / 🔥 도파민 펫쌤을 고를 수 있어요. 설명을 모두 펼치거나 접는 것도 여기서 해요. 🎧 듣기도 고른 펫쌤으로 읽어요.' },
  { date: '11/13', target: '.note-slot', title: '🐾 설명은 원할 때만', body: '필기만 깔끔하게 보이고, 설명이 나올 자리의 "🐾 … ▾" 줄을 누르면 그 자리에서 펼쳐져요.' },
  { date: '11/13', target: '[data-tour="challenge"]', title: '⚔️ 문제집·유형 골라 풀기 · ➕ 내 문제 만들기', body: '문제집(WingWing 공식 · ✍️ 친구별)과 유형(OX · 3지 · 5지)을 골라서 풀어요. "➕ 내 문제 만들기"로 만든 문제는 바로 모두에게 "✍️ 닉네임"과 함께 보여요. 이상한 문제는 문제 오른쪽 위 🚩로 알려 주세요.' },
  { date: '11/13', target: '[data-tour="notes"]', title: '📒 유형별 오답노트', body: '오답노트도 유형별, ✖ 틀린 것만, ✍️ 내 문제로 걸러 볼 수 있어요.' },
  { date: '11/13', target: '.pi', title: '📌 내 포스트잇', body: '단원마다 내 생각·질문을 붙여 둬요. 나와 관리자만 볼 수 있어요.' },
  { date: '11/13', target: 'button.header-name', title: '✍️ 닉네임', body: '내가 만든 문제에 붙는 이름이에요. 여기를 눌러 바꿀 수 있어요.' },
];

const onScreen = (s: TourStep) => { const r = document.querySelector(s.target)?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0; };

export default function WhatsNew() {
  const [fresh, setFresh] = useState(() => !tourSeen(KEY));
  const [mode, setMode] = useState<'off' | 'tour' | 'list'>('off');

  // 학습 화면에 처음 들어가면 한 번 저절로 (사용법 안내를 아직 안 본 사람은 그게 먼저 — 새 기능도 거기 다 있다)
  useEffect(() => {
    if (!fresh) return;
    const t = window.setInterval(() => {
      if (!document.querySelector('.subject')) return;
      window.clearInterval(t);
      if (!tourSeen(SUBJECT_TOUR_KEY)) { markTourSeen(KEY); setFresh(false); return; }
      window.setTimeout(() => setMode(NEWS.some(onScreen) ? 'tour' : 'off'), 1200); // 화면이 다 그려진 뒤
    }, 1000);
    return () => window.clearInterval(t);
  }, [fresh]);

  const close = () => { markTourSeen(KEY); setFresh(false); setMode('off'); };
  const open = () => setMode(NEWS.some(onScreen) ? 'tour' : 'list');

  return (
    <>
      <button type="button" className="news-btn" onClick={open} aria-label="새 기능 알아보기" title="새 기능 알아보기">
        ✨ 새 기능{fresh && <span className="news-dot" aria-label="새 소식 있음" />}
      </button>
      {mode === 'tour' && <Tour steps={NEWS} seenKey={KEY} onClose={close} />}
      <Modal open={mode === 'list'} title="✨ 새 기능" onClose={close} actions={<Button variant="primary" onClick={close}>확인</Button>}>
        <p className="muted">학습 화면(과목 ▶)에서 이 버튼을 누르면 화면에서 자리를 하나씩 짚어 줘요.</p>
        <ul className="news-list">
          {NEWS.map((n, i) => <li key={i}><strong>{n.title}</strong> <span className="muted">{n.date}</span><p>{n.body}</p></li>)}
        </ul>
      </Modal>
    </>
  );
}
