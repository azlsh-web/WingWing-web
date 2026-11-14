/**
 * ✨ 새 기능 알아보기 — 오른쪽 위 버튼 줄의 맨 왼쪽(화면 머리줄의 .news-slot 자리에 그린다). 사용법 안내처럼 화면에서 그 기능 자리를 하나씩 비추며 알려 준다.
 * 새 버전이면 점(●)이 붙고, 학습 화면에 처음 들어갈 때 한 번 저절로 보여 준다(처음 온 사람은 사용법 안내가 먼저라 건너뛴다).
 * 지금 화면에 자리가 없는 기능은 글 목록으로 보여 준다. 새 기능을 배포할 때 NEWS에 더하고 VERSION을 올린다.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Modal } from '../ui';
import { Tour, markTourSeen, tourSeen, type TourStep } from '../ui/Tour';

const VERSION = '2026-11-14c';
const KEY = `wingwing:news-${VERSION}`;
const SUBJECT_TOUR_KEY = 'wingwing:tour-v1'; // 학습 화면 사용법 안내 (features/subject/Tour)

const NEWS: (TourStep & { date: string })[] = [
  { date: '11/14', target: '[data-tour="settings"]', title: '⚙️ 닉네임 · 로그아웃은 설정에', body: '왼쪽 아래 계정 표시가 없어졌어요. 닉네임 바꾸기와 로그아웃은 오른쪽 위 ⚙️ 설정에서 해요. 과목은 이제 전체 범위로, 마지막에 읽던 곳부터 열려요.' },
  { date: '11/14', target: '.set-menu', title: '⚙️ 설정', body: '차근쌤·번쩍쌤 중 어느 펫쌤으로 볼지, 항목 끝에 출처 쪽(교재 12쪽)을 보일지 여기서 골라요. 출처 쪽을 누르면 교재 파일 전체를 받지 않고 그 쪽만 바로 열려요.' },
  { date: '11/14', target: '.pet-menu', title: '펫쌤 켜기·끄기', body: '펫쌤 얼굴을 누르면 펫쌤 설명이 켜지고, 한 번 더 누르면 꺼져요. 어느 펫쌤으로 볼지는 ⚙️ 설정에서 골라요.' },
  { date: '11/14', target: '.home-side', title: '홈 과목 목록', body: '과목에 마우스를 올리면 수업 시간과 ▶ 학습 시작이 그 줄에 떠요.' },
  { date: '11/14', target: '.listen-main', title: '🎧 듣기 = 설명 켜기', body: '듣기를 누르면 접혀 있던 펫쌤 설명이 켜지고, 고른 펫쌤이 읽어 줘요. 멈춰도 설명은 켜진 채로 있어요.' },
  { date: '11/13', target: '[data-tour="challenge"]', title: '⚔️ 문제집·유형 골라 풀기 · ➕ 내 문제 만들기', body: '문제집(WingWing 공식 · ✍️ 친구별)과 유형(OX · 3지 · 5지)을 골라서 풀어요. "➕ 내 문제 만들기"로 만든 문제는 바로 모두에게 "✍️ 닉네임"과 함께 보여요. 이상한 문제는 문제 오른쪽 위 🚩로 알려 주세요.' },
  { date: '11/13', target: '[data-tour="notes"]', title: '📒 유형별 오답노트', body: '오답노트도 유형별, ✖ 틀린 것만, ✍️ 내 문제로 걸러 볼 수 있어요.' },
  { date: '11/13', target: '.pi', title: '📌 내 포스트잇', body: '단원마다 내 생각·질문을 붙여 둬요. 나와 관리자만 볼 수 있어요.' },
  { date: '11/13', target: '[data-tour="settings"]', title: '✍️ 닉네임', body: '내가 만든 문제에 붙는 이름이에요. ⚙️ 설정에서 바꿀 수 있어요.' },
];

const onScreen = (s: TourStep) => { const r = document.querySelector(s.target)?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0; };

/** 화면마다 머리줄이 바뀌므로(홈 ↔ 학습) 지금 떠 있는 .news-slot을 따라간다 */
function useSlot(): Element | null {
  const [slot, setSlot] = useState<Element | null>(() => document.querySelector('.news-slot'));
  useEffect(() => {
    const look = () => setSlot((prev) => { const now = document.querySelector('.news-slot'); return now === prev ? prev : now; });
    const watch = new MutationObserver(look);
    watch.observe(document.body, { childList: true, subtree: true });
    look();
    return () => watch.disconnect();
  }, []);
  return slot;
}

export default function WhatsNew() {
  const [fresh, setFresh] = useState(() => !tourSeen(KEY));
  const [mode, setMode] = useState<'off' | 'tour' | 'list'>('off');
  const slot = useSlot();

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
      {slot && createPortal(
        <button type="button" className="news-btn" onClick={open} aria-label="새 기능 알아보기" title="새 기능 알아보기">
          ✨ 새 기능{fresh && <span className="news-dot" aria-label="새 소식 있음" />}
        </button>,
        slot,
      )}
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
