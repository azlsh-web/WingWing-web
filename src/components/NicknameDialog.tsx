/**
 * 닉네임 바꾸기 — 기본 닉네임은 아주대 아이디(@ 앞, 서버가 채움). 아이디가 아닌 계정만 들어올 때 한 번 정한다.
 * 다른 사람에게는 실명 대신 닉네임이 보인다(✍️ 문제 만든 사람). 머리줄 계정 표시를 눌러 바꿀 수 있다.
 */
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { authAPIService } from '../services/authApi';
import { Button, Modal } from '../ui';

export default function NicknameDialog({ open, onClose, required }: { open: boolean; onClose: () => void; required: boolean }) {
  const { user, checkAuthStatus } = useAuth();
  const [nick, setNick] = useState(user?.nickname ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = nick.trim().length >= 2 && nick.trim().length <= 16;

  async function save() {
    setBusy(true);
    setError('');
    try {
      await authAPIService.updateProfile({ nickname: nick.trim() });
      await checkAuthStatus();
      onClose();
    } catch (e) {
      setError((e as { userMessage?: string }).userMessage ?? (e instanceof Error ? e.message : '저장하지 못했어요.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={required ? '닉네임을 정해 주세요' : '닉네임 바꾸기'} onClose={() => { if (!required) onClose(); }}
      actions={<>
        {!required && <Button variant="ghost" onClick={onClose}>취소</Button>}
        <Button variant="primary" disabled={!ok || busy} onClick={() => void save()}>{busy ? '저장하는 중…' : '정하기'}</Button>
      </>}>
      <p>다른 친구들에게는 실명 대신 이 닉네임이 보여요. 내가 만든 문제에 "✍️ 닉네임"으로 붙어요.</p>
      <input className="ui-input" value={nick} maxLength={16} autoFocus placeholder="2~16자" aria-label="닉네임"
        onChange={(e) => setNick(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ok) void save(); }} />
      {error && <p className="auth-error" role="alert">{error}</p>}
    </Modal>
  );
}
