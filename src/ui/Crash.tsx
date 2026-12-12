/**
 * 화면이 통째로 하얗게 비지 않게.
 * 사이트를 켜 둔 동안 새 배포가 나가면, 아직 안 받은 조각(✏️ · 포스트잇 편집기 등)의 옛 파일이 서버에서 사라져
 * 받기가 실패하고 React가 화면 전체를 내렸다 (2026-12-12). 그럴 땐 한 번 저절로 새로고침해 새 판을 받는다.
 * 그 밖의 오류로 화면이 깨지면 빈 화면 대신 새로고침 버튼을 보인다.
 */
import { Component, type ReactNode } from 'react';
import { isChunkError, reloadOnce } from './reload';
import './Crash.css';

export class CrashGuard extends Component<{ children: ReactNode }, { error: unknown; reloading: boolean }> {
  state = { error: null as unknown, reloading: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, reloading: false };
  }

  componentDidCatch(error: unknown) {
    if (isChunkError(error) && reloadOnce()) this.setState({ reloading: true });
    else console.error(error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.state.reloading) return null;
    return (
      <div className="crash" role="alert">
        <p>화면을 그리다 멈췄어요. 새로고침하면 대부분 돌아와요.</p>
        <button type="button" className="ui-button primary" onClick={() => location.reload()}>새로고침</button>
      </div>
    );
  }
}
