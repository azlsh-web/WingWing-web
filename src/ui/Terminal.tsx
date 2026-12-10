// ── 터미널 기록(```console): 실제로 다시 한 기록에 담긴 터미널 색(ANSI SGR)을 그대로 그린다 — 수업 화면(Git Bash에서 ssh)과 같은 색 조합
import { ansiSegments, type Pen } from './ansi';

const penClass = ({ fg, bg, bold }: Pen) =>
  [fg !== undefined && `t-fg${bold && fg < 8 ? fg + 8 : fg}`, bg !== undefined && `t-bg${bg}`, bold && 't-bold'].filter(Boolean).join(' ');

export function Terminal({ text }: { text: string }) {
  const lines = text.replace(/\n$/, '').split('\n');
  return (
    <pre className="ui-term">
      <code>
        {lines.map((line, i) => (
          <span key={i} className="t-line">
            {line ? ansiSegments(line).map((s, j) => (penClass(s.pen) ? <span key={j} className={penClass(s.pen)}>{s.text}</span> : s.text)) : ' '}
          </span>
        ))}
      </code>
    </pre>
  );
}
