/**
 * ➕ 내 문제 만들기 (⚔️ 안). 만든 문제는 바로 모두에게 "✍️ 닉네임"과 함께 보이고, 누구나 🚩 신고할 수 있다.
 *   🤖 AI로: 지금 범위의 뼈대 + 지시서를 zip으로 받아 ChatGPT에 → 돌려받은 문제.md를 넣으면 검사 뒤 저장
 *   ✍️ 직접: 한 문제씩 지문·선지·정답·해설
 * 형식·검사는 관리자 워크플로와 같다(core/workflow, tools/workflow/지시서/문제.md).
 */
import { useState } from 'react';
import { X } from 'lucide-react';
import guide from '../../../../tools/workflow/지시서/문제.md?raw';
import { itemKey, myQuizzesFromText, quizHash, skeletonText } from '../../../core';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, ContentBlock, Id, MyQuizInput, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, useToast } from '../../../ui';
import { readResultZip } from '../magic/bundle';
import { downloadBlob, makeZip } from '../magic/zip';

type Fmt = Exclude<QuizFormat, 'short'>;
const FORMATS: Fmt[] = ['ox', 'mc3', 'mc5'];
const COUNT: Record<Fmt, number> = { ox: 2, mc3: 3, mc5: 5 };
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*_`#>=$]/g, '').split('\n').map((x) => x.trim()).find(Boolean) ?? '';

export function MyQuizMaker({ snap, units, scopeTitle, onClose }: { snap: SubjectSnapshot; units: TreeNode[]; scopeTitle: string; onClose: () => void }) {
  const [tab, setTab] = useState<'ai' | 'hand'>('ai');
  const items = units.map((u) => ({
    unit: u,
    items: snap.blocks.filter((b): b is ContentBlock => b.nodeId === u.id && b.kind === 'concept').sort((a, b) => (a.position < b.position ? -1 : 1))
      .flatMap((b) => { const rev: BlockRevision | undefined = snap.revisions[b.id]; return rev ? [{ id: b.id, markdown: rev.markdown, ...(b.note?.group ? { group: b.note.group } : {}) }] : []; }),
  })).filter((x) => x.items.length);
  const all = items.flatMap((x) => x.items);

  return (
    <section className="qp" aria-label="내 문제 만들기">
      <header className="qp-head">
        <div className="qp-title"><strong>➕ 내 문제 만들기</strong><span className="muted">{scopeTitle} · 항목 {all.length}개</span></div>
        <Button size="small" variant="ghost" aria-label="닫기" onClick={onClose}><X size={16} aria-hidden /></Button>
      </header>
      <div className="mq-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'ai'} className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}>🤖 AI로 만들기</button>
        <button role="tab" aria-selected={tab === 'hand'} className={tab === 'hand' ? 'on' : ''} onClick={() => setTab('hand')}>✍️ 직접 쓰기</button>
      </div>
      {!all.length ? <p className="muted">이 범위에는 필기 항목이 없어요. 목차에서 단원을 골라 주세요.</p>
        : tab === 'ai' ? <ByAi snap={snap} scopeTitle={scopeTitle} items={items} onDone={onClose} />
        : <ByHand snap={snap} items={items} onDone={onClose} />}
      <p className="muted mq-note">만든 문제는 바로 모두에게 "✍️ 내 닉네임"과 함께 보여요. 이상한 문제는 누구나 🚩로 신고할 수 있어요.</p>
    </section>
  );
}

type Scope = { unit: TreeNode; items: { id: Id; markdown: string; group?: string }[] }[];

function useSave(subjectId: Id, onDone: () => void) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    save: async (quizzes: MyQuizInput[]) => {
      setBusy(true);
      try {
        await port.addMyQuizzes(subjectId, quizzes);
        await refresh(subjectId);
        toast(`내 문제 ${quizzes.length}개를 저장했어요. ⚔️에서 풀 수 있어요.`);
        onDone();
      } catch (e) {
        toast(e instanceof Error ? e.message : '저장하지 못했어요.', 'error');
      } finally {
        setBusy(false);
      }
    },
  };
}

function ByAi({ snap, scopeTitle, items, onDone }: { snap: SubjectSnapshot; scopeTitle: string; items: Scope; onDone: () => void }) {
  const [formats, setFormats] = useState<Set<Fmt>>(new Set(FORMATS));
  const [text, setText] = useState('');
  const { busy, save } = useSave(snap.subject.id, onDone);
  const all = items.flatMap((x) => x.items);
  const result = text.trim() ? myQuizzesFromText(text, all) : null;

  async function download() {
    const kinds = FORMATS.filter((f) => formats.has(f)).map((f) => QUIZ_FORMAT_LABEL[f]).join('·');
    const head = [
      `# ${snap.subject.name} · ${scopeTitle} — 내 문제 만들기`,
      '',
      '이 zip의 파일만 보고 `문제.md` 하나를 만들어 **다운로드할 수 있는 파일**로 주세요.',
      `- \`지시서_문제.md\`의 형식을 그대로 따른다. 자료는 \`뼈대.md\`(항목 ${all.length}개).`,
      `- 유형: ${kinds}. 뼈대의 **항목마다 고른 유형을 하나씩** 만든다.`,
      '- 항목 키는 뼈대.md의 `▸` 뒤 8자리 키만 쓴다. 뼈대에 없는 내용은 묻지 않는다.',
      '- 길면 나눠 써도 된다. 마지막에 한 파일로 합쳐 준다.',
    ].join('\n');
    const blob = await makeZip([
      { name: '0_먼저읽기.md', blob: new Blob([head], { type: 'text/markdown' }) },
      { name: '지시서_문제.md', blob: new Blob([guide], { type: 'text/markdown' }) },
      { name: '뼈대.md', blob: new Blob([skeletonText(items.map((x) => ({ label: x.unit.label, items: x.items })))], { type: 'text/markdown' }) },
    ]);
    downloadBlob(blob, `${snap.subject.name}_${scopeTitle}_내문제.zip`.replace(/[\\/:*?"<>|\s]+/g, '_'));
  }

  async function pickFile(file: File) {
    if (/\.zip$/i.test(file.name)) setText((await readResultZip(file)).text ?? '');
    else setText(await file.text());
  }

  return (
    <div className="mq-body">
      <ol className="mq-steps">
        <li>
          <strong>유형 고르고 zip 받기</strong>
          <div className="mq-row">
            {FORMATS.map((f) => (
              <label key={f} className="mq-check"><input type="checkbox" checked={formats.has(f)}
                onChange={(e) => { const n = new Set(formats); if (e.target.checked) n.add(f); else n.delete(f); setFormats(n); }} />{QUIZ_FORMAT_LABEL[f]}</label>
            ))}
          </div>
          <Button variant="primary" disabled={!formats.size} onClick={() => void download()}>📦 zip 받기</Button>
        </li>
        <li><strong>ChatGPT에 zip을 올리고</strong> "0_먼저읽기.md대로 해 줘"</li>
        <li>
          <strong>받은 문제.md 넣기</strong> (파일을 고르거나 글을 붙여 넣기)
          <input type="file" accept=".md,.txt,.zip" aria-label="문제.md 파일" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickFile(f); }} />
          <textarea className="ui-input mq-text" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Q ox | ' + itemKey(all[0]!.id) + '\n지문…\n- [x] O | 해설\n- [ ] X | 해설'} aria-label="문제.md 내용" />
        </li>
      </ol>
      {result && (
        <div className="mq-check-result" role="status">
          <p><b>{result.quizzes.length}</b>문제 저장 가능{result.errors.length ? <> · <span className="mq-bad">고칠 곳 {result.errors.length}개</span></> : ''}</p>
          {result.errors.length > 0 && <ul>{result.errors.slice(0, 8).map((e, i) => <li key={i}>{e.line}째 줄: {e.message}</li>)}</ul>}
          <Button variant="primary" disabled={busy || !result.quizzes.length} onClick={() => void save(result.quizzes)}>
            {busy ? '저장하는 중…' : `${result.quizzes.length}문제 저장${result.errors.length ? ' (고칠 곳은 빼고)' : ''}`}
          </Button>
        </div>
      )}
    </div>
  );
}

function ByHand({ snap, items, onDone }: { snap: SubjectSnapshot; items: Scope; onDone: () => void }) {
  const [format, setFormat] = useState<Fmt>('mc5');
  const [item, setItem] = useState<Id>(items[0]!.items[0]!.id);
  const [question, setQuestion] = useState('');
  const [choices, setChoices] = useState<{ text: string; explanation: string }[]>(() => Array.from({ length: 5 }, () => ({ text: '', explanation: '' })));
  const [answer, setAnswer] = useState(0);
  const [explanation, setExplanation] = useState('');
  const { busy, save } = useSave(snap.subject.id, onDone);

  const n = COUNT[format];
  const list = format === 'ox' ? [{ text: 'O', explanation: choices[0]?.explanation ?? '' }, { text: 'X', explanation: choices[1]?.explanation ?? '' }] : choices.slice(0, n);
  const ready = question.trim() && list.every((c) => c.text.trim() && c.explanation.trim());
  const setChoice = (i: number, patch: Partial<{ text: string; explanation: string }>) =>
    setChoices((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  function submit() {
    const out = list.map((c, i) => ({ text: c.text.trim(), explanation: c.explanation.trim(), ...(i === answer ? {} : { reviewBlockId: item }) }));
    const q: MyQuizInput = { format, question: question.trim(), choices: out, answerIndex: answer, ...(explanation.trim() ? { explanation: explanation.trim() } : {}), blockIds: [item], contentHash: quizHash({ question: question.trim(), choices: out, answerIndex: answer }) };
    void save([q]);
  }

  return (
    <div className="mq-body mq-hand">
      <label>묻는 항목
        <select className="ui-input" value={item} onChange={(e) => setItem(e.target.value)}>
          {items.map((x) => (
            <optgroup key={x.unit.id} label={x.unit.label}>
              {x.items.map((i) => <option key={i.id} value={i.id}>{firstLine(i.markdown).slice(0, 40)}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="mq-row" role="radiogroup" aria-label="유형">
        {FORMATS.map((f) => <label key={f} className="mq-check"><input type="radio" name="mq-format" checked={format === f} onChange={() => { setFormat(f); setAnswer(0); }} />{QUIZ_FORMAT_LABEL[f]}</label>)}
      </div>
      <label>지문<textarea className="ui-input" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} /></label>
      {list.map((c, i) => (
        <div key={i} className="mq-choice">
          <label className="mq-check" title="정답"><input type="radio" name="mq-answer" checked={answer === i} onChange={() => setAnswer(i)} aria-label={`${i + 1}번이 정답`} />{i + 1}</label>
          {format === 'ox' ? <b>{c.text}</b> : <input className="ui-input" value={c.text} onChange={(e) => setChoice(i, { text: e.target.value })} placeholder="선지" aria-label={`${i + 1}번 선지`} />}
          <input className="ui-input" value={c.explanation} onChange={(e) => setChoice(i, { explanation: e.target.value })} placeholder={answer === i ? '왜 맞는지' : '왜 틀렸는지'} aria-label={`${i + 1}번 해설`} />
        </div>
      ))}
      <label>전체 해설 (선택)<textarea className="ui-input" rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} /></label>
      <Button variant="primary" disabled={busy || !ready} onClick={submit}>{busy ? '저장하는 중…' : '이 문제 저장'}</Button>
    </div>
  );
}
