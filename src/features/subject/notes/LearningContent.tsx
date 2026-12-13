import { Markdown } from '../../../ui';
import { learningFlags } from './learningFlags';
import './LearningContent.css';

export function LearningContent({ markdown, resolveAsset }: { markdown: string; resolveAsset?: (key: string) => string | undefined }) {
  const { flags, text } = learningFlags(markdown);
  return <>
    {flags.length > 0 && <ul className="lc-flags" aria-label="학습 범위 표시">{flags.map((f, i) => <li key={i} className={f.label === '시험 제외' ? 'lc-excluded' : ''}><strong>{f.label === '시험 제외' ? '⊘ ' : '＋ '}{f.label}</strong>{f.detail && <span>{f.detail}</span>}</li>)}</ul>}
    {/* 개념 본문만: 교재 그림·도식·학습 그림을 개념마다 띠 하나로 (문제·펫쌤 설명의 그림은 글 자리 그대로) */}
    <Markdown markdown={text} resolveAsset={resolveAsset} figureStrip="concept" />
  </>;
}
