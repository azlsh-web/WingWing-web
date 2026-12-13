/**
 * 백지 복습 창 — 개념 이름만 보고 기억나는 내용을 적고, 게시판 핵심 줄과 맞춰 보며 스스로 채점한다.
 * 적기 → 맞춰 보기를 개념마다 되풀이한 뒤 결과를 보여 준다 (핵심 줄 · 채점 규칙은 recall.ts).
 * 적은 글은 어디에도 남기지 않는다. 채점 결과만 부르는 쪽에 넘기고, 저장도 부르는 쪽이 한다.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, BookOpen, X } from 'lucide-react';
import { Button, Markdown, Modal } from '../../../../ui';
import { memoryState, type ConceptMemory } from './memory';
import { MemoryPips } from './MemoryPips';
import { gradeRecall, type RecallPoint, type RecallResult } from './recall';
import './RecallSheet.css';

export type { RecallResult } from './recall';

export interface RecallConcept {
  nodeId: string;
  title: string;
  chapterNumber: number;
  points: readonly RecallPoint[];
  /** 실마리 한 줄 (없으면 버튼을 숨긴다) */
  cue?: string;
  /** 지금 장의 개념이라 게시판을 바로 열 수 있다 (false면 게시판 버튼을 두지 않는다) */
  readable?: boolean;
}

/** 저장한 쪽이 돌려주는 기억 변화 (결과 화면에 단계 점으로 보여 준다) */
export interface RecallChange {
  before?: ConceptMemory;
  after: ConceptMemory;
}

/** 채점을 마친 개념 하나 */
interface Graded {
  concept: RecallConcept;
  result: RecallResult;
  change?: RecallChange;
}

type Step = 'write' | 'check' | 'done';

export function RecallSheet({ concepts, onGrade, onOpenBoard, onClose }: {
  /** 이번 판 (1~3개) */
  concepts: readonly RecallConcept[];
  /** 개념 하나의 채점이 끝날 때마다 부른다. 저장은 부르는 쪽 몫이고, 바뀐 기억을 돌려주면 결과에 보여 준다 */
  onGrade: (result: RecallResult) => RecallChange | undefined;
  /** 결과 화면에서 빠뜨린 개념의 게시판 열기 */
  onOpenBoard?: (nodeId: string) => void;
  onClose: () => void;
}) {
  // 이번 판은 창을 열 때 정한다 — 채점할 때마다 기억이 바뀌어도 남은 개념이 달라지지 않게. 핵심 줄이 없는 개념은 채점할 게 없어 뺀다
  const [round] = useState(() => concepts.filter((concept) => concept.points.length > 0));
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>(round.length ? 'write' : 'done');
  const [text, setText] = useState('');
  const [peeked, setPeeked] = useState(false);
  const [checked, setChecked] = useState<readonly string[]>([]);
  const [graded, setGraded] = useState<readonly Graded[]>([]);
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stepRef = useRef<HTMLElement>(null);
  const concept = round[index];

  // 개념이 바뀌면 바로 적을 수 있게 입력칸으로, 다른 단계로 넘어가면 그 단계 맨 위로 간다
  useEffect(() => {
    if (step === 'write') inputRef.current?.focus();
    else stepRef.current?.focus();
  }, [index, step]);

  const reveal = () => { setChecked([]); setStep('check'); };
  const toggle = (id: string) => setChecked((prev) => prev.includes(id) ? prev.filter((other) => other !== id) : [...prev, id]);
  const finish = () => {
    if (!concept) return;
    const result = gradeRecall(concept.nodeId, concept.points, checked, peeked);
    const change = onGrade(result);
    setGraded((prev) => [...prev, { concept, result, change }]);
    if (index + 1 >= round.length) { setStep('done'); return; }
    setIndex(index + 1);
    setText('');
    setPeeked(false);
    setChecked([]);
    setStep('write');
  };
  const onInputKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return;
    event.preventDefault();
    reveal();
  };

  const heading = concept && <>
    <p className="mm-recall-progress">
      <span aria-hidden>{index + 1}/{round.length}</span>
      <span className="sr-only">개념 {round.length}개 중 {index + 1}번째</span>
    </p>
    <h3 className="mm-recall-title"><span className="mm-recall-chapter">{concept.chapterNumber}장</span>{concept.title}</h3>
  </>;
  const written = text.trim();
  const allRecalled = graded.length > 0 && graded.every(({ result }) => result.missedPointIds.length === 0);

  return <Modal open title="백지 복습" onClose={onClose} aside={
    <button type="button" className="mm-recall-close" aria-label="백지 복습 닫기" title="닫기" onClick={onClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-recall">
      {concept && step === 'write' && <section className="mm-recall-step" aria-label="적기">
        {heading}
        <label className="mm-recall-guide" htmlFor={inputId}>게시판을 보지 않고, 이 개념에 대해 기억나는 내용을 모두 적어 보세요.</label>
        <textarea id={inputId} ref={inputRef} className="mm-recall-input" rows={6} value={text}
          onChange={(event) => setText(event.target.value)} onKeyDown={onInputKey} />
        {concept.cue && (peeked
          ? <p className="mm-recall-cue"><strong>실마리</strong><Markdown inline markdown={concept.cue} /></p>
          : <p className="mm-recall-peek-row">
            <Button className="mm-recall-peek" onClick={() => setPeeked(true)}>실마리 보기</Button>
            <span>실마리를 보면 힌트를 본 것으로 쳐서 기억 단계가 오르지 않아요.</span>
          </p>)}
        <div className="mm-recall-actions">
          <Button variant="primary" onClick={reveal}>{written ? '맞춰 보기' : '하나도 안 떠올라요 · 맞춰 보기'}</Button>
        </div>
      </section>}

      {concept && step === 'check' && <section ref={stepRef} tabIndex={-1} className="mm-recall-step" aria-label="맞춰 보기">
        {heading}
        {written && <div className="mm-recall-mine">
          <h4>내가 적은 내용</h4>
          <p>{written}</p>
        </div>}
        <fieldset className="mm-recall-points">
          <legend>내가 적은 내용에 들어 있는 줄에 체크해요</legend>
          <ul>{concept.points.map((point) => <li key={point.id}>
            <label className="mm-recall-point">
              <input type="checkbox" checked={checked.includes(point.id)} onChange={() => toggle(point.id)} />
              <span className="mm-recall-point-text"><Markdown inline markdown={point.text} /></span>
            </label>
          </li>)}</ul>
        </fieldset>
        <div className="mm-recall-actions">
          <p className="mm-recall-count" aria-live="polite">
            <span aria-hidden>{checked.length}/{concept.points.length}</span>
            <span className="sr-only">핵심 줄 {concept.points.length}개 중 {checked.length}개 체크</span>
          </p>
          <Button variant="primary" onClick={finish}>채점 끝</Button>
        </div>
      </section>}

      {step === 'done' && <section ref={stepRef} tabIndex={-1} className="mm-recall-step" aria-label="결과">
        {graded.length > 0 && <ul className="mm-recall-results">{graded.map(({ concept: done, result, change }) => {
          const missed = done.points.filter((point) => result.missedPointIds.includes(point.id));
          const beforeBox = change?.before?.box ?? 0;
          return <li key={done.nodeId} className="mm-recall-result">
            <div className="mm-recall-result-head">
              <span className="mm-recall-result-title"><span className="mm-recall-chapter">{done.chapterNumber}장</span>{done.title}</span>
              <span className="mm-recall-score">
                <span aria-hidden>{result.recalled}/{result.total}</span>
                <span className="sr-only">핵심 줄 {result.total}개 중 {result.recalled}개 떠올림</span>
              </span>
              {change && <span className="mm-recall-pips">
                <MemoryPips box={beforeBox} tone={memoryState(change.before)} />
                <ArrowRight size={14} aria-hidden />
                <MemoryPips box={change.after.box} tone={memoryState(change.after)} grew={change.after.box > beforeBox} />
              </span>}
            </div>
            {missed.length > 0 && <>
              <p className="mm-recall-missed-label">빠뜨린 줄</p>
              <ul className="mm-recall-missed">{missed.map((point) => <li key={point.id}><Markdown inline markdown={point.text} /></li>)}</ul>
              {onOpenBoard && done.readable !== false && <Button className="mm-recall-board" aria-label={`${done.title} 게시판 열기`} onClick={() => onOpenBoard(done.nodeId)}>
                <BookOpen size={15} aria-hidden />게시판 열기
              </Button>}
            </>}
          </li>;
        })}</ul>}
        <p className="mm-recall-closing">
          {graded.length === 0 ? '떠올려 볼 개념이 없어요.'
            : allRecalled ? '핵심 줄을 모두 떠올렸어요.'
            : '빠뜨린 줄은 게시판에서 다시 읽고, 다음 복습 때 한 번 더 적어 보세요.'}
        </p>
        <div className="mm-recall-actions">
          <Button variant="primary" onClick={onClose}>닫기</Button>
        </div>
      </section>}
    </div>
  </Modal>;
}
