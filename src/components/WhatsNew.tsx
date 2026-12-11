/**
 * ✨ 새 기능 알아보기 — ⚙️ 설정 패널의 ❔ 사용법 바로 아래(.news-slot 자리에 그린다). 누르면 설정을 닫고, 사용법 안내처럼 화면에서 그 기능 자리를 하나씩 비추며 알려 준다.
 * 안 본 소식이 있을 때만 버튼이 뜬다(본 소식은 하나씩 기억, 다 보면 사라짐). 학습 화면에 처음 들어갈 때 한 번 저절로 보여 준다(처음 온 사람은 사용법 안내가 먼저라 건너뛴다).
 * 짚어 준 소식만 본 것으로 친다. 지금 화면 어디에도 자리가 없으면 글 목록으로. 새 기능을 배포할 때 NEWS 맨 앞에 더한다(제목이 곧 id).
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { storedJson } from '../core';
import { Button, Modal } from '../ui';
import { Tour, tourSeen, type TourStep } from '../ui/Tour';

// 본 소식은 하나씩 기억한다: 다 봤으면 버튼이 사라지고, 안 본 소식이 있을 때만 남는다
const SEEN_KEY = 'wingwing:news-seen';
const LEGACY_KEY = 'wingwing:news-2026-11-14b'; // 예전엔 판(버전)째로 기억했다 — 그 판까지 본 사람은 그 소식들을 본 것으로
const SUBJECT_TOUR_KEY = 'wingwing:tour-v1';
/** 설정 패널을 닫아 달라는 신호 — 홈·학습 화면이 듣는다 */
const CLOSE_SETTINGS = 'wingwing:close-settings'; // 학습 화면 사용법 안내 (features/subject/Tour)

// 11/28 = UI 재설계 한 묶음. 옛 화면(머리줄 · ⚔️ · 개념 ↔ 오답노트 탭 · 폰 떠 있는 🎧 · 홈 옆 목록)을 말하던 소식은 뺐다
const NEWS: (TourStep & { date: string })[] = [
  { date: '12/02', target: '[data-tour="read"]', title: '✏️ 고친 글은 내 버전으로', body: '어느 과목이든 ✏️로 고치면 내 화면에만 바뀌고, 저장할 때마다 내 버전으로 쌓여요. 🕘에서 예전 글이나 원래 글로 되돌릴 수 있어요.' },
  { date: '12/02', target: '[data-tour="notes"]', title: '개념 · 문제집 나란히', body: '개념 버튼과 문제집 버튼이 따로 있어요. 둘 다 켜면 PC는 양옆, 폰은 위아래로 같이 봐요. 필터는 문제집 오른쪽 아래에서 열어요.' },
  { date: '11/30', target: '[data-tour="settings"]', title: '📱 폰은 홈 화면에 추가', body: '아이폰은 사파리 공유, 안드로이드는 크롬 ⋮ → 홈 화면에 추가로 열면 주소창 없이 앱처럼 넓게 보여요. 방법은 ⚙ 설정 사용법 아래에도 있어요.' },
  { date: '11/28', target: '.subject-rail', title: '버튼이 한 줄로 모였어요', body: '맨 윗줄이 없어지고 개념이 넓어졌어요. PC는 왼쪽 줄, 폰은 아래 막대에 버튼이 다 있어요. ⚙ 설정은 PC 왼쪽 줄 맨 아래, 폰은 ☰ 안에 있어요.' },
  { date: '11/28', target: '[data-tour="toc"]', title: '☰ 목차', body: '누르면 목차가 떠요. 장 · 절 · 단원을 누르면 개념이 그 자리로 가요.' },
  { date: '11/28', target: '[data-tour="quiz"]', title: 'OX · 3지 · 5지', body: '유형 버튼을 누르고 범위 → 문제집 → 안 푼 · X · ★ 순서로 골라 풀어요. 지난번에 고른 대로 골라져 있어요. 버튼 귀퉁이 작은 원이 차오르면 그만큼 풀어 본 거예요.' },
  { date: '11/28', target: '[data-tour="quiz"]', title: '▶ 폰 ↔ PC 이어서', body: '폰에서 풀던 문제를 PC에서 이어 풀어요. 개념 오른쪽 아래 ▶나 문제 고르기 맨 위 ▶를 누르면 풀던 자리로 가요.' },
  { date: '11/28', target: '[data-tour="read"]', title: '🎧 듣기는 오른쪽 아래', body: '펫쌤을 켜면 개념 오른쪽 아래에 🎧가 떠요. 누르면 보던 단원부터 바로 읽어 줘요. 폰에선 듣는 동안 아래 막대가 듣기 조작으로 바뀌어요.' },
  { date: '11/28', target: '[data-tour="notes"]', title: '📒 범위 → 목록', body: '📒를 누르고 범위를 고른 뒤 시작하면 그 범위 문제가 목록으로 모여요. 처음엔 X만, 위에서 안 푼 · △ · ★ · 모두로 바꿔요.' },
  { date: '11/28', target: '[data-tour="blank"]', title: '빈칸 = 셀로판지', body: '범위와 판 색을 고르면 셀로판지 판이 떠요. 판 아래로 든 핵심어만 안 보여요. 판은 꾹 눌러 위아래로 옮겨요.' },
  { date: '11/28', target: '[data-tour="read"]', title: '컨닝하며 빛 펜', body: '풀다가 펫쌤을 눌러 컨닝하는 10초 동안 개념에 그어 보세요. 빨간 빛 선이 잠깐 남았다 사라져요. 폰은 잠깐 멈췄다 끌어요.' },
  { date: '11/27', target: '[data-tour="read"]', title: '📝 포스트잇을 붙인 자리에', body: '펜툴에서 포스트잇을 고르고 개념 카드에 붙일 자리를 누르세요. 접힌 포스트잇은 붙인 자리에 남고, 아이콘을 누르면 다시 펼쳐져요. 윗띠를 끌어 옮기거나 네 가지 색 중에서 고를 수 있어요.' },
  { date: '11/14', target: '[data-tour="settings"]', title: '⚙️ 설정', body: '딱쌤 · 다정쌤 · 야야쌤 중 어느 펫쌤으로 볼지, 항목 끝에 출처 쪽(교재 12쪽)을 보일지 여기서 골라요. 닉네임 바꾸기 · 로그아웃도 여기서 해요.' },
  { date: '11/13', target: '[data-tour="quiz"]', title: '＋ 내 문제 만들기', body: '문제 고르기의 문제집 칸 ＋로 내 문제를 만들어요. 만든 문제는 닉네임과 함께 친구들에게도 보여요. 이상한 문제는 문제 오른쪽 위 🚩로 알려 주세요.' },
];

const newsId = (n: { date: string; title: string }) => `${n.date}|${n.title}`;
const LEGACY_UNTIL = '11/14'; //옛 판(2026-11-14b)까지의 소식 = 이 날짜까지 (MM/DD는 글자 비교로 순서가 맞다)
function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (raw) {
      // 배열이 아니면(옛 값 · 깨진 값) 안 본 것으로, 배열이면 글자만 — as string[]로 믿지 않는다
      const list = storedJson(raw);
      return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
    }
    if (localStorage.getItem(LEGACY_KEY) === '1') return new Set(NEWS.filter((n) => n.date <= LEGACY_UNTIL).map(newsId));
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
          {/* 안 본 소식만 걸러 보여 주는 목록 — 순번이 아니라 소식 id로 (본 소식이 빠지면 순번이 당겨진다) */}
          {showing.map((n) => <li key={newsId(n)}><strong>{n.title}</strong> <span className="muted">{n.date}</span><p>{n.body}</p></li>)}
        </ul>
      </Modal>
    </>
  );
}
