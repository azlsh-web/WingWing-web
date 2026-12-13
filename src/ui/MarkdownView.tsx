/**
 * 마크다운 · 수식 그리기 본체. react-markdown · micromark · KaTeX가 200KB(gzip 70KB)를 넘어,
 * 홈 첫 화면 번들에서 빼고 글을 그릴 때 받는다 (2026-12-10, LCP). 바깥 이름은 index.tsx의 Markdown 하나.
 * HTML은 렌더링하지 않는다. ![설명](fig:key), ==형광펜==, $수식$ 지원.
 */
import type { ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkCjkFriendly from 'remark-cjk-friendly/parseOnly';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Figure, FigureStrip } from './Figure';
import { remarkConceptFigures, remarkFigureStrip, stripItems, type FigureStripMode } from './figureStrip';
import { remarkTextColor } from './textColor';
import { stripCites } from './markdownText';
import { Terminal } from './Terminal';
import type { HastNode } from './ansi';

export type MarkdownViewProps = { markdown: string; resolveAsset?: (key: string) => string | undefined; blank: boolean; math: boolean; lineBreaks: boolean; figureStrip: FigureStripMode; inline?: boolean };

type MdNode = { type: string; value?: string; children?: MdNode[]; data?: { hName?: string } };

function splitMarks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value?.includes('==')) {
      child.value.split(/==(.+?)==/g).forEach((part, i) => {
        if (!part) return;
        out.push(i % 2 === 1 ? { type: 'mark', data: { hName: 'mark' }, children: [{ type: 'text', value: part }] } : { type: 'text', value: part });
      });
    } else {
      splitMarks(child);
      out.push(child);
    }
  }
  node.children = out;
}
const remarkMark = () => (tree: MdNode) => splitMarks(tree);
/** 포스트잇: 문단 안 줄바꿈 한 번도 줄바꿈으로 (입력한 그대로 보이게 — 편집기의 lineBreaks와 같은 규칙) */
function splitBreaks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value?.includes('\n')) child.value.split('\n').forEach((part, i) => { if (i) out.push({ type: 'break' }); if (part) out.push({ type: 'text', value: part }); });
    else { splitBreaks(child); out.push(child); }
  }
  node.children = out;
}
const remarkBreaks = () => (tree: MdNode) => splitBreaks(tree);

const textOf = (n: HastNode): string => n.value ?? (n.children ?? []).map(textOf).join('');

/** 빈칸 핵심어: 글자는 그대로 두고(펜 위치가 어긋나지 않게) 판 색 글자로만 칠한다. 버튼으로 바꾸지 않는다(펜툴이 버튼 안 글은 칠하지 않는다) —
 *  판 아래로 들면 숨기기(data-under)와 숨은 낱말 눌러 보기(data-peek)는 학습 화면의 판(cello/Cello.tsx)이 한다 */
function BlankMark({ children, as: Tag = 'mark' }: { children?: ReactNode; as?: 'mark' | 'strong' }) {
  return <Tag className="ui-blank">{children}</Tag>;
}

/**
 * 마크다운 규칙 두 가지를 한국어 글에 맞게 바꾼다 (2026-12-13, 실제 글 확인):
 * - 굵게: `**대뇌겉질(cerebral cortex)**은`처럼 닫는 ** 앞이 괄호, 뒤가 한글이면 CommonMark는 굵게로 안 본다(141곳) → remark-cjk-friendly
 * - 물결: `10~50%를 … 50~90%`의 물결 두 개를 GFM은 취소선으로 본다(41곳, 일부러 쓴 취소선은 0곳) → 취소선은 ~~두 개~~만
 * 편집기(editor/setup.ts)도 같은 규칙을 쓴다.
 */
const gfmOptions = { singleTilde: false };

export function MarkdownView({ markdown, resolveAsset, blank, math, lineBreaks, figureStrip, inline = false }: MarkdownViewProps) {
  // 한 줄 글(선지 · 말풍선): 버튼 · 문단 안에 들어가므로 div · p 없이 span으로
  const Wrap = inline ? 'span' : 'div';
  return (
    <Wrap className={inline ? 'ui-markdown ui-md-inline' : 'ui-markdown'}>
      <ReactMarkdown
        remarkPlugins={[[remarkGfm, gfmOptions], remarkCjkFriendly, ...(math ? [remarkMath] : []), remarkTextColor, remarkMark, figureStrip === 'concept' ? remarkConceptFigures : remarkFigureStrip, ...(lineBreaks ? [remarkBreaks] : [])]}
        rehypePlugins={math ? [[rehypeKatex, { throwOnError: false, strict: false }]] : []}
        urlTransform={(url) => (url.startsWith('fig:') ? url : defaultUrlTransform(url))}
        components={{
          ...(inline ? { p: ({ children }) => <span className="ui-md-p">{children}</span> } : {}),
          ...(blank ? { mark: ({ children }) => <BlankMark>{children}</BlankMark>, strong: ({ children }) => <BlankMark as="strong">{children}</BlankMark> } : {}),
          pre: ({ node, children }) => {
            const code = (node as HastNode | undefined)?.children?.find((c) => c.tagName === 'code');
            const cls = code?.properties?.className;
            if (code && Array.isArray(cls) && cls.includes('language-console')) return <Terminal text={textOf(code)} />;
            return <pre>{children}</pre>;
          },
          // 그림 띠(figureStrip.ts가 묶은 div) — 그 밖의 div는 그대로
          div: ({ node, className, children }) => (className === 'ui-fig-strip' && node
            ? <FigureStrip items={stripItems(node as HastNode, resolveAsset)} />
            : <div className={className}>{children}</div>),
          img:({ src, alt }) => {
            const key = typeof src === 'string' && src.startsWith('fig:') ? src.slice(4) : null;
            // 그림은 fig:키(우리 저장소)만 그린다. 바깥 주소 그림은 불러오지 않는다 — AI가 만든 글에 섞인 ![](https://바깥)이 열어 본 사람의 브라우저에서 바깥 서버로 요청을 보내게 되는 길을 막는다
            const resolved = key ? resolveAsset?.(key) : undefined;
            if (!resolved) return <span className="ui-missing-figure">[그림 없음: {alt || key || '바깥 주소'}]</span>;
            return <Figure src={resolved} alt={alt ?? ''} />;
          },
        }}
      >
        {stripCites(markdown)}
      </ReactMarkdown>
    </Wrap>
  );
}
