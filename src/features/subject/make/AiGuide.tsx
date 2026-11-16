/**
 * AI에 zip을 맡기는 방법 — 어디를 누르는지 그림으로 (2026-11-16 사용자 결정: 둘 다 Work(작업) 모드, 유료 요금제·추론 Medium 이상).
 * 그림은 앱 화면을 같은 배치로 다시 그린 것이다 — 실제 캡처에는 대화 제목 같은 개인 정보가 보여서 쓰지 않는다.
 * 모델 이름은 앱이 자주 바꾸므로 여기 한 곳에만 둔다(MODEL_EXAMPLE).
 */
import { useState } from 'react';
import { Button } from '../../../ui';

/** 2026-11-16 개발자 화면에 보이던 예 — 앱이 이름을 바꾸면 여기만 고친다 */
const MODEL_EXAMPLE = { ChatGPT: 'GPT-6.1 Sol High', Gemini: 'Hydrogen' } as const;
export type AiName = keyof typeof MODEL_EXAMPLE;

/** zip과 함께 보내는 고정 한 줄 (DECISIONS 2026-11-16) */
export const ONE_LINE = 'zip 안의 README.md가 지시의 전부야. 묻지 말고 README.md를 열어 그대로 끝까지 하고, 결과 파일을 돌려줘.';

export function AiGuide({ ai }: { ai: AiName }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(ONE_LINE).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  const work = ai === 'ChatGPT' ? 'Work' : '작업';
  return (
    <details className="mk-guide">
      <summary>{ai}에 맡기는 법 (그림)</summary>
      <p className="mk-guide-need">유료 요금제가 있어야 해요. 무료로는 zip을 끝까지 처리하지 못해요.</p>
      <ol className="mk-guide-steps">
        <li>
          <b>{ai} 앱(또는 웹)에서 새 채팅을 열고 <mark>{work}</mark> 모드를 골라요.</b>
          {ai === 'ChatGPT' ? (
            <div className="mk-shot" aria-hidden>
              <div className="mk-shot-side"><i>ChatGPT</i><i>✎ 새 채팅</i></div>
              <div className="mk-shot-main">
                <div className="mk-seg"><span>Chat</span><span className="pick">Work</span></div>
                <div className="mk-shot-title">어떤 작업을 할까요?</div>
                <div className="mk-input"><span>＋</span><span className="mk-ph">ChatGPT로 Work 시작</span><span className="mk-model">{MODEL_EXAMPLE.ChatGPT} ⌄</span></div>
              </div>
            </div>
          ) : (
            <div className="mk-shot" aria-hidden>
              <div className="mk-shot-main center">
                <div className="mk-shot-title">시작하기</div>
                <div className="mk-input"><span>＋</span><span className="mk-ph">작업을 설명하세요</span><span className="mk-model">{MODEL_EXAMPLE.Gemini} ⌄</span></div>
                <div className="mk-seg small"><span>채팅</span><span className="pick">작업</span></div>
              </div>
            </div>
          )}
        </li>
        <li>
          <b>입력칸 오른쪽 모델 메뉴에서 <mark>유료 요금제에서만 고를 수 있는 모델</mark>, 추론(생각)은 <mark>Medium 이상</mark>으로 골라요.</b>
          <span className="muted"> 예: {MODEL_EXAMPLE[ai]}. 회차마다 같은 모델·단계를 써야 결과를 견줄 수 있어요.</span>
        </li>
        <li>
          <b>입력칸의 ＋로 받은 zip을 붙이고, 아래 한 줄을 붙여넣어 보내요.</b>
          <div className="mk-oneline">
            <q>{ONE_LINE}</q>
            <Button size="small" onClick={copy}>{copied ? '복사했어요' : '한 줄 복사'}</Button>
          </div>
        </li>
        <li><b>끝나면 {ai}가 준 결과 파일을 내려받아 바로 아래 넣기 버튼으로 넣어요.</b> 파일 대신 채팅 글로 답했으면 그 글을 붙여넣어요.</li>
      </ol>
    </details>
  );
}
