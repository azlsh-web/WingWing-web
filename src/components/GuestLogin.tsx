/**
 * 로그인 전 둘러보기 (2026-12-11): 로그인 안 한 사람은 로그인 화면 대신 샘플 과목이 든 홈을 본다.
 * 실제 과목은 학교 수업 내용이라 로그인해야 한다 — 그쪽으로 가려는 그때(＋ 과목 추가)에만 로그인을 받는다.
 * 샘플은 브라우저 안에서만 돌고(서버에 묻지 않는다) 새로 고치면 처음으로 돌아간다.
 */
import { LogIn } from 'lucide-react';
import { Modal } from '../ui';
import SocialLoginButtons from './SocialLoginButtons';
import './auth.css';

/** 홈 학기 줄 아래 한 줄: 지금 보는 것이 샘플이라는 것 + 로그인 문 */
export function GuestNotice({ onLogin }: { onLogin: () => void }) {
  return (
    <p className="guest-notice">
      <span>샘플 과목으로 둘러보고 있어요. 여기서 푼 것은 저장되지 않아요.</span>
      <button type="button" className="guest-login" onClick={onLogin}><LogIn size={14} aria-hidden />로그인</button>
    </p>
  );
}

/**
 * 실제 과목 · 내 계정으로 가려 할 때 뜨는 팝업: 왜 로그인하는지 한 줄 + 구글 버튼. × · 바깥 누르기 · Esc로 닫힌다(공용 Modal).
 * account = 과목이 아니라 내 계정 화면(요금제 · 과목 만들기)으로 가려던 경우 — 이유가 다르다.
 * title · text = 부른 자리가 준 말(예: ＋ 과목 추가 → '로그인하면 과목을 추가할 수 있어요'). 없으면 아래 기본 말 (2026-12-13)
 */
export function LoginAsk({ open, onClose, account = false, title, text }: { open: boolean; onClose: () => void; account?: boolean; title?: string; text?: string }) {
  return (
    <Modal open={open} title={title ?? (account ? '여기는 로그인하고 써요' : '수업 과목은 로그인하고 봐요')} onClose={onClose} closeButton>
      <div className="guest-ask">
        <p>{text ?? (account
          ? '요금제와 과목 만들기는 내 계정에 남는 일이라 로그인이 필요해요. 비밀번호는 받지 않아요.'
          : '과목은 학교 수업 자료로 만든 거라, 같은 학교 학생인지 확인하고 보여 줘요. 비밀번호는 받지 않아요.')}</p>
        {/* 닫혀 있을 때는 로그인 방법을 묻지 않는다 (서버 요청 하나) */}
        {open && <SocialLoginButtons />}
      </div>
    </Modal>
  );
}

/** 과목 안 ⚙ 계정 칸 (로그인한 사람의 닉네임 · 로그아웃 자리) */
export function GuestAccount({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="acct-items">
      <button type="button" role="menuitem" className="acct-btn" onClick={onLogin}>
        <span><strong>로그인</strong><small>내 수업 과목 보기 · 풀이 저장</small></span>
      </button>
    </div>
  );
}
