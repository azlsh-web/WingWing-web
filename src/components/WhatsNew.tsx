/**
 * ✨ 새 기능 알아보기 — ⚙️ 설정 패널의 ❔ 사용법 바로 아래(.news-slot 자리에 그린다). 누르면 설정을 닫고, 사용법 안내처럼 화면에서 그 기능 자리를 하나씩 비추며 알려 준다.
 * 안 본 소식이 있을 때만 버튼이 뜬다(본 소식은 하나씩 기억, 다 보면 사라짐). 학습 화면에 처음 들어갈 때 한 번 저절로 보여 준다(처음 온 사람은 사용법 안내가 먼저라 건너뛴다).
 * 짚어 준 소식만 본 것으로 친다. 지금 화면 어디에도 자리가 없으면 글 목록으로. 새 기능을 배포할 때 NEWS 맨 앞에 더한다(제목이 곧 id).
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Modal } from '../ui';
import { Tour, tourSeen, type TourStep } from '../ui/Tour';

// 본 소식은 하나씩 기억한다: 다 봤으면 버튼이 사라지고, 안 본 소식이 있을 때만 남는다
const SEEN_KEY = 'wingwing:news-seen';
const LEGACY_KEY = 'wingwing:news-2026-11-14b'; // 예전엔 판(버전)째로 기억했다 — 그 판까지 본 사람은 그 소식들을 본 것으로
const SUBJECT_TOUR_KEY = 'wingwing:tour-v1';
/** 설정 패널을 닫아 달라는 신호 — 홈·학습 화면이 듣는다 */
const CLOSE_SETTINGS = 'wingwing:close-settings'; // 학습 화면 사용법 안내 (features/subject/Tour)

const NEWS: (TourStep & { date: string })[] = [
  { date: '11/27', target: '.read-box-head .unit-notes', title: '📝 포스트잇을 붙인 자리에', body: '글자를 골라 [포스트잇으로] 하면 그 문구 아래에 바로 써요. 접으면 그 문구 첫 글자 왼쪽 위에 작은 포스트잇 아이콘으로 남고(여러 장이면 겹쳐서), 아이콘이나 점선 밑줄을 누르면 다시 펼쳐져요. 윗띠를 끌어 옮기고, 색은 4가지. 단원 제목 📝는 모두 접기·펴기, ＋는 단원에 붙이기.' },
  { date: '11/15', target: '[data-tour="settings"]', title: '펫쌤은 ⚙️ 설정에서 켜요', body: '머리줄의 펫쌤 얼굴 버튼이 없어졌어요. ⚙️ 설정에서 펫쌤을 켜고 쌤을 고르면 설명이 보이고 🎧 듣기 버튼이 생겨요. 폰에선 🎧가 화면 오른쪽 아래에 떠 있어요.' },
  { date: '11/15', target: '[data-tour="notes"]', title: '📒 오답노트는 버튼 하나로', body: '개념 · 오답노트 탭 대신 📒 버튼 하나로 오가요. 누르면 오답노트, 한 번 더 누르면 개념으로 돌아와요. PC에선 🏠 바로 오른쪽에 있어요. ❔ 사용법은 ⚙️ 설정 안에 있어요.' },
  { date: '11/14', target: '[data-tour="settings"]', title: '⚙️ 닉네임 · 로그아웃은 설정에', body: '왼쪽 아래 계정 표시가 없어졌어요. 닉네임 바꾸기와 로그아웃은 오른쪽 위 ⚙️ 설정에서 해요. 과목은 이제 전체 범위로, 마지막에 읽던 곳부터 열려요.' },
  { date: '11/14', target: '.set-menu', title: '⚙️ 설정', body: '딱쌤·다정쌤·야야쌤 중 어느 펫쌤으로 볼지, 항목 끝에 출처 쪽(교재 12쪽)을 보일지 여기서 골라요. 출처 쪽을 누르면 교재 파일 전체를 받지 않고 그 쪽만 바로 열려요.' },
  { date: '11/14', target: '.home-side', title: '홈 과목 목록', body: '과목에 마우스를 올리면 수업 시간과 ▶ 학습 시작이 그 줄에 떠요.' },
  { date: '11/13', target: '[data-tour="challenge"]', title: '⚔️ 문제집·유형 골라 풀기 · ➕ 내 문제 만들기', body: '문제집(WingWing 공식 · ✍️ 친구별)과 유형(OX · 3지 · 5지)을 골라서 풀어요. "➕ 내 문제 만들기"로 만든 문제는 바로 모두에게 "✍️ 닉네임"과 함께 보여요. 이상한 문제는 문제 오른쪽 위 🚩로 알려 주세요.' },
  { date: '11/13', target: '[data-tour="notes"]', title: '📒 유형별 오답노트', body: '오답노트도 유형별, ✖ 틀린 것만, ✍️ 내 문제로 걸러 볼 수 있어요.' },
  { date: '11/13', target: '.read-box-head .unit-notes', title: '📌 내 포스트잇', body: '단원마다 내 생각·질문을 붙여 둬요. 나와 개발자만 볼 수 있어요.' },
  { date: '11/13', target: '[data-tour="settings"]', title: '✍️ 닉네임', body: '내가 만든 문제에 붙는 이름이에요. ⚙️ 설정에서 바꿀 수 있어요.' },
];

const newsId = (n: { date: string; title: string }) => `${n.date}|${n.title}`;
const LEGACY_LAST = 2; // NEWS[2]부터가 옛 판(2026-11-14b)까지의 소식
function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
    if (localStorage.getItem(LEGACY_KEY) === '1') return new Set(NEWS.slice(LEGACY_LAST).map(newsId));
  } catch { /* 막혀 있으면 처음 온 것처럼 */ }
  return new Set();
}
function saveSeen(seen: Set<string>) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); } catch { /* 저장 못 해도 이번엔 닫힌다 */ }
}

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
  const [seen, setSeen] = useState(loadSeen);
  const unseen = NEWS.filter((n) => !seen.has(newsId(n)));
  const [mode, setMode] = useState<'off' | 'tour' | 'list'>('off');
  const [showing, setShowing] = useState<typeof NEWS>([]);
  const slot = useSlot();
  const fresh = unseen.length > 0;

  const markSeen = (items: typeof NEWS) => setSeen((prev) => { const next = new Set(prev); items.forEach((n) => next.add(newsId(n))); saveSeen(next); return next; });

  // 학습 화면에 처음 들어가면 한 번 저절로 (사용법 안내를 아직 안 본 사람은 그게 먼저 — 새 기능도 거기 다 있다)
  useEffect(() => {
    if (!fresh) return;
    const t = window.setInterval(() => {
      if (!document.querySelector('.subject')) return;
      window.clearInterval(t);
      if (!tourSeen(SUBJECT_TOUR_KEY)) { markSeen(NEWS); return; }
      window.setTimeout(() => { const here = unseen.filter(onScreen); if (here.length) { setShowing(here); setMode('tour'); } }, 1200); // 화면이 다 그려진 뒤
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만, 안 본 게 있을 때
  }, [fresh]);

  // 짚어 준 것만 본 것으로 — 이 화면에 자리가 없던 소식은 남아 버튼도 남는다
  const close = () => { markSeen(showing); setMode('off'); };
  const open = () => {
    // 설정 패널(폰은 시트)이 화면을 가리지 않게 먼저 닫고, 다시 그려진 뒤 자리를 찾는다
    window.dispatchEvent(new Event(CLOSE_SETTINGS));
    window.setTimeout(() => {
      const here = unseen.filter(onScreen);
      if (here.length) { setShowing(here); setMode('tour'); } else { setShowing(unseen); setMode('list'); }
    }, 300);
  };

  return (
    <>
      {slot && fresh && createPortal(
        <button type="button" className="news-row" onClick={open} aria-label={`새 기능 알아보기 (안 본 소식 ${unseen.length}개)`}>
          <span><strong>✨ 새 기능 알아보기</strong><small>안 본 소식 {unseen.length}개</small></span><span className="news-dot" aria-hidden />
        </button>,
        slot,
      )}
      {mode === 'tour' && <Tour steps={showing} seenKey={SEEN_KEY + ':tour'} onClose={close} />}
      <Modal open={mode === 'list'} title="✨ 새 기능" onClose={close} actions={<Button variant="primary" onClick={close}>확인</Button>}>
        <ul className="news-list">
          {showing.map((n, i) => <li key={i}><strong>{n.title}</strong> <span className="muted">{n.date}</span><p>{n.body}</p></li>)}
        </ul>
      </Modal>
    </>
  );
}
