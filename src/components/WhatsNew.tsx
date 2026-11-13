/**
 * ✨ 새 기능 알아보기 — 오른쪽 아래 버튼. 새 기능이 생기면 점(●)이 붙고, 버전마다 한 번은 저절로 열린다.
 * 새 기능을 배포할 때 NEWS 맨 위에 한 줄을 더하고 VERSION을 올린다.
 */
import { useState } from 'react';
import { Button, Modal } from '../ui';

const VERSION = '2026-11-13b';
const KEY = 'wingwing:news-seen';

const NEWS: { date: string; title: string; body: string }[] = [
  { date: '11/13', title: '✍️ 친구 문제 · 🚩 신고', body: '⚔️ → ➕ 내 문제 만들기로 만든 문제는 바로 모두에게 "✍️ 닉네임"과 함께 보여요. 이상한 문제는 문제 오른쪽 위 🚩로 알려 주세요.' },
  { date: '11/13', title: '🔥 도파민 펫쌤', body: '머리줄 🐾를 누르면 📘 교과서 펫쌤 / 🔥 도파민 펫쌤을 고를 수 있어요. 🎧 듣기도 고른 펫쌤으로 읽어요.' },
  { date: '11/13', title: '🐾 설명은 원할 때만', body: '필기만 깔끔하게 보이고, 항목 아래 🐾를 누르면 그 항목 설명이 펼쳐져요.' },
  { date: '11/13', title: '⚔️ 유형 골라 풀기 · 📒 유형별 오답노트', body: 'OX · 3지 · 5지 중 골라서 풀고, 오답노트도 유형·틀린 것만으로 걸러 볼 수 있어요.' },
  { date: '11/13', title: '📌 내 포스트잇', body: '단원마다 내 생각·질문을 붙여 둘 수 있어요. 나와 관리자만 볼 수 있어요.' },
];

const seen = () => { try { return localStorage.getItem(KEY) === VERSION; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(KEY, VERSION); } catch { /* 저장이 막혀도 닫힌다 */ } };

export default function WhatsNew() {
  const [fresh, setFresh] = useState(() => !seen());
  const [open, setOpen] = useState(fresh);
  const close = () => { markSeen(); setFresh(false); setOpen(false); };
  return (
    <>
      <button type="button" className="news-btn" onClick={() => setOpen(true)} aria-label="새 기능 알아보기" title="새 기능 알아보기">
        ✨ 새 기능{fresh && <span className="news-dot" aria-label="새 소식 있음" />}
      </button>
      <Modal open={open} title="✨ 새 기능" onClose={close} actions={<Button variant="primary" onClick={close}>확인</Button>}>
        <ul className="news-list">
          {NEWS.map((n, i) => (
            <li key={i}><strong>{n.title}</strong> <span className="muted">{n.date}</span><p>{n.body}</p></li>
          ))}
        </ul>
        <p className="muted">화면마다 ❔를 누르면 사용법 안내를 다시 볼 수 있어요.</p>
      </Modal>
    </>
  );
}
