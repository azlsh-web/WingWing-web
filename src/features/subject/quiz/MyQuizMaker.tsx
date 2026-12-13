/**
 * ➕ 내 문제 만들기 (문제집 맨 위 [✏️ 내 문제 만들기] · 필터의 [+]). 범위·유형은 문제 고르기에서 받아 온다.
 * 만든 문제는 바로 모두에게 "✍️ 닉네임"과 함께 보이고, 누구나 🚩 신고할 수 있다.
 *   💬 ChatGPT로: 범위의 뼈대 + 지시서를 zip으로 받아 ChatGPT에 → 유형마다 따로 돌려받은 문제_<유형>.md를 넣으면 검사 뒤 저장.
 *     사이트 안 AI가 만들어 주는 게 아니라서 "AI로 만들기"라 부르면 헷갈렸다 (사용자 2026-12-13)
 *   ✍️ 직접: 한 문제씩 지문·선지·정답·해설 (모두일 때만 문제마다 유형을 고른다). 비어 있는 칸은 저장을 누르면 알려 준다
 * 형식·검사는 관리자 워크플로와 같다(core/workflow, tools/workflow/지시서/문제.md).
 */
import { useState, type ReactNode } from 'react';
import { submitOnShortcut } from '../submitShortcut';
import { ArrowLeft } from 'lucide-react';
import guide from '../../../../tools/workflow/지시서/문제.md?raw';
import { hasExamExclusion, isWholeItemExcluded, itemKey, myQuizzesFromText, quizHash, skeletonText } from '../../../core';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { BlockRevision, ContentBlock, Id, MyQuizInput, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button, useToast } from '../../../ui';
import { useSampleMode } from '../../../ui/sample';
import { FEATURES } from '../../../app/features';
import { downloadBlob, makeZip, readZipEntries } from '../magic/zip';
import { handFieldNames, itemLabel, missingHandFields, type HandField } from './myQuizForm';

type Fmt = Exclude<QuizFormat, 'short'>;
const FORMATS: Fmt[] = ['ox', 'mc3', 'mc5'];
const COUNT: Record<Fmt, number> = { ox: 2, mc3: 3, mc5: 5 };
// 돌려받는 파일 이름의 유형 표시 — 이름으로 어느 유형 파일인지 알아보고 섞인 문제를 잡는다
const FILE_TAG: Record<Fmt, string> = { ox: 'OX', mc3: '3지', mc5: '5지' };
const fileName = (f: Fmt) => `문제_${FILE_TAG[f]}.md`;
const tagOf = (name: string) => FORMATS.find((f) => name.toUpperCase().includes(FILE_TAG[f].toUpperCase()));

export function MyQuizMaker({ snap, units, scopeTitle, format, scopeControl, onClose, onSaved }: {
  snap: SubjectSnapshot; units: TreeNode[]; scopeTitle: string;
  /** 문제 고르기 ② 유형. null = 모두 */
  format: QuizFormat | null;
  scopeControl?: ReactNode;
  onClose: () => void;
  /** 저장하고 과목을 다시 불러온 뒤 — 문제집이 방금 만든 문제가 보이게 필터를 넓힌다 */
  onSaved?: (ids: Id[]) => void;
}) {
  // 💬 ChatGPT 탭은 발표판에서 숨김 (app/features.ts, 2026-12-13) — 꺼 두면 ✍️ 직접 쓰기만
  const [tab, setTab] = useState<'ai' | 'hand'>(FEATURES.myQuizChatGpt ? 'ai' : 'hand');
  // 로그인 전 둘러보기: 만든 문제는 이 탭 메모리에만 있다 — 모두에게 보인다고 하지 않는다
  const sample = useSampleMode();
  const fixed: Fmt | null = format && format !== 'short' ? format : null;
  const items = units.map((u) => ({
    unit: u,
    items: snap.blocks.filter((b): b is ContentBlock => b.nodeId === u.id && b.kind === 'concept').sort((a, b) => (a.position < b.position ? -1 : 1))
      .flatMap((b) => { const rev: BlockRevision | undefined = snap.revisions[b.id]; return rev && !isWholeItemExcluded(rev.markdown) ? [{ id: b.id, markdown: rev.markdown, ...(b.note?.group ? { group: b.note.group } : {}) }] : []; }),
  })).filter((x) => x.items.length);
  const all = items.flatMap((x) => x.items);

  return (
    <section className="qp" aria-label="내 문제 만들기">
      <header className="qp-head">
        <Button size="small" variant="ghost" aria-label="문제집으로 돌아가기" onClick={onClose}><ArrowLeft size={16} aria-hidden /></Button>
        <div className="qp-title"><strong>➕ 내 문제 만들기</strong><span className="muted">{scopeTitle} · {fixed ? QUIZ_FORMAT_LABEL[fixed] : '모두'} · 항목 {all.length}개</span></div>
      </header>
      {scopeControl}
      {FEATURES.myQuizChatGpt && <div className="mq-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'ai'} className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}>💬 ChatGPT로 만들기</button>
        <button role="tab" aria-selected={tab === 'hand'} className={tab === 'hand' ? 'on' : ''} onClick={() => setTab('hand')}>✍️ 직접 쓰기</button>
      </div>}
      {!all.length ? <p className="muted">이 범위에는 문제를 만들 수 있는 시험 범위 항목이 없어요.</p>
        : tab === 'ai' && FEATURES.myQuizChatGpt ? <ByAi snap={snap} scopeTitle={scopeTitle} formats={fixed ? [fixed] : FORMATS} items={items} onDone={onClose} onSaved={onSaved} />
        : <ByHand snap={snap} fixed={fixed} items={items} onDone={onClose} onSaved={onSaved} />}
      <p className="muted mq-note">{sample
        ? '샘플에서 만든 문제는 이 탭에만 있고 새로 고치면 사라져요. 로그인하면 내 닉네임과 함께 모두에게 보여요.'
        : '만든 문제는 바로 모두에게 "✍️ 내 닉네임"과 함께 보여요. 이상한 문제는 누구나 🚩로 신고할 수 있어요.'}</p>
    </section>
  );
}

type Scope = { unit: TreeNode; items: { id: Id; markdown: string; group?: string }[] }[];

function useSave(subjectId: Id, onDone: () => void, onSaved?: (ids: Id[]) => void) {
  const port = useData();
  const refresh = useRefreshSubject();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    save: async (quizzes: MyQuizInput[]) => {
      setBusy(true);
      try {
        const ids = await port.addMyQuizzes(subjectId, quizzes);
        await refresh(subjectId);
        // 필터에 안 걸려 안 보이는데 "풀 수 있어요"라고 하지 않게, 문제집이 그 문제를 보이게 한다
        onSaved?.(ids);
        toast(`내 문제 ${quizzes.length}개를 저장했어요. 문제집에서 풀 수 있어요.`);
        onDone();
      } catch (e) {
        toast(e instanceof Error ? e.message : '저장하지 못했어요.', 'error');
      } finally {
        setBusy(false);
      }
    },
  };
}

type Source = { name: string; text: string };

/** 파일마다 검사한다: 형식 검사 + 고르지 않은 유형 + 파일 이름과 다른 유형(문제_OX.md에 5지가 섞임) */
function checkSources(sources: Source[], formats: Fmt[], items: Pick<ContentBlock, 'id'>[]) {
  const quizzes: MyQuizInput[] = [];
  const errors: string[] = [];
  for (const s of sources) {
    const r = myQuizzesFromText(s.text, items);
    errors.push(...r.errors.map((e) => `${s.name} ${e.line}째 줄: ${e.message}`));
    const tag = tagOf(s.name);
    r.quizzes.forEach((q, i) => {
      const f = q.format as Fmt;
      if (!formats.includes(f)) errors.push(`${s.name} ${i + 1}번째 문제: 고르지 않은 유형(${QUIZ_FORMAT_LABEL[f]})이에요`);
      else if (tag && tag !== f) errors.push(`${s.name} ${i + 1}번째 문제: ${FILE_TAG[tag]} 파일에 ${QUIZ_FORMAT_LABEL[f]} 문제가 섞였어요`);
      else quizzes.push(q);
    });
  }
  return { quizzes, errors };
}

function ByAi({ snap, scopeTitle, formats, items, onDone, onSaved }: { snap: SubjectSnapshot; scopeTitle: string; formats: Fmt[]; items: Scope; onDone: () => void; onSaved?: (ids: Id[]) => void }) {
  const [files, setFiles] = useState<Source[]>([]);
  const [text, setText] = useState('');
  const { busy, save } = useSave(snap.subject.id, onDone, onSaved);
  const all = items.flatMap((x) => x.items);
  const sources = [...files, ...(text.trim() ? [{ name: '붙여 넣은 글', text }] : [])];
  const result = sources.length ? checkSources(sources, formats, all) : null;
  const kinds = formats.map((f) => QUIZ_FORMAT_LABEL[f]).join('·');

  async function download() {
    const head = [
      `# ${snap.subject.name} · ${scopeTitle} — 내 문제 만들기`,
      '',
      `이 zip의 파일만 보고 유형마다 따로 ${formats.map((f) => `\`${fileName(f)}\``).join(', ')} 파일을 만들어 **다운로드할 수 있는 파일**로 주세요.`,
      `- \`지시서_문제.md\`의 형식을 그대로 따른다. 자료는 \`뼈대.md\`(항목 ${all.length}개).`,
      `- 유형: ${kinds}. 뼈대에서 **시험 범위에 해당하는 항목마다 이 유형을 하나씩** 만든다. 일부가 시험 제외된 항목은 시험 범위에 해당하는 내용만 묻는다.`,
      '- 한 파일에는 그 유형 문제만 넣는다 (`문제_OX.md`에는 `Q ox`만).',
      ...(formats.length > 1 ? ['- 파일이 여러 개면 zip 하나로 묶어 줘도 된다.'] : []),
      '- 항목 키는 뼈대.md의 `▸` 뒤 8자리 키만 쓴다. 뼈대에 없는 내용은 묻지 않는다.',
      '- 길면 나눠 써도 된다. 마지막에 유형마다 한 파일로 합쳐 준다.',
    ].join('\n');
    const blob = await makeZip([
      { name: '0_먼저읽기.md', blob: new Blob([head], { type: 'text/markdown' }) },
      { name: '지시서_문제.md', blob: new Blob([guide], { type: 'text/markdown' }) },
      { name: '뼈대.md', blob: new Blob([skeletonText(items.map((x) => ({ label: x.unit.label, items: x.items })))], { type: 'text/markdown' }) },
    ]);
    downloadBlob(blob, `${snap.subject.name}_${scopeTitle}_내문제.zip`.replace(/[\\/:*?"<>|\s]+/g, '_'));
  }

  // .md 여러 개, 또는 그것들을 묶은 zip — 우리가 준 안내 파일은 빼고 읽는다
  async function pickFiles(list: FileList) {
    const out: Source[] = [];
    for (const file of [...list]) {
      if (/\.zip$/i.test(file.name)) {
        for (const e of await readZipEntries(file)) {
          if (/\.(md|txt)$/i.test(e.name) && !/지시서|뼈대|먼저읽기/.test(e.name)) out.push({ name: e.name.split('/').pop()!, text: await e.blob.text() });
        }
      } else out.push({ name: file.name, text: await file.text() });
    }
    setFiles(out);
  }

  return (
    <div className="mq-body">
      <p className="muted mq-guide">zip을 받아 ChatGPT에 올리면 문제 파일을 만들어 줘요. 그 파일을 여기에 넣어 저장해요.</p>
      <ol className="mq-steps">
        <li>
          <strong>zip 받기</strong> <span className="muted">{kinds} · 항목마다 하나씩</span>
          <Button variant="primary" onClick={() => void download()}>📦 zip 받기</Button>
        </li>
        <li><strong>ChatGPT에 zip을 올리고</strong> "0_먼저읽기.md대로 해 줘"</li>
        <li>
          <strong>받은 {formats.map(fileName).join(' · ')} 넣기</strong> (파일 여러 개나 zip을 한 번에, 또는 글을 붙여 넣기)
          <input type="file" multiple accept=".md,.txt,.zip" aria-label="문제 파일" onChange={(e) => { if (e.target.files?.length) void pickFiles(e.target.files); }} />
          {files.length > 0 && <p className="muted">{files.map((f) => f.name).join(' · ')}</p>}
          <textarea className="ui-input mq-text" rows={6} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => submitOnShortcut(e, () => { if (!busy && result?.quizzes.length) void save(result.quizzes); })} placeholder={`Q ${formats[0]} | ${itemKey(all[0]!.id)}\n지문…`} aria-label="문제 내용 붙여 넣기" />
        </li>
      </ol>
      {result && (
        <div className="mq-check-result" role="status">
          <p><b>{result.quizzes.length}</b>문제 저장 가능{result.errors.length ? <> · <span className="mq-bad">고칠 곳 {result.errors.length}개</span></> : ''}</p>
          {result.errors.length > 0 && <ul>{result.errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}</ul>}
          <Button variant="primary" disabled={busy || !result.quizzes.length} onClick={() => void save(result.quizzes)}>
            {busy ? '저장하는 중…' : `${result.quizzes.length}문제 저장${result.errors.length ? ' (고칠 곳은 빼고)' : ''}`}
          </Button>
        </div>
      )}
    </div>
  );
}

function ByHand({ snap, fixed, items, onDone, onSaved }: { snap: SubjectSnapshot; fixed: Fmt | null; items: Scope; onDone: () => void; onSaved?: (ids: Id[]) => void }) {
  const [picked, setPicked] = useState<Fmt>('mc5');
  const format = fixed ?? picked;
  const [pickedItem, setItem] = useState<Id>(items[0]!.items[0]!.id);
  const item = items.some((group) => group.items.some((i) => i.id === pickedItem)) ? pickedItem : '';
  const [question, setQuestion] = useState('');
  const [choices, setChoices] = useState<{ text: string; explanation: string }[]>(() => Array.from({ length: 5 }, () => ({ text: '', explanation: '' })));
  const [answer, setAnswer] = useState(0);
  const [explanation, setExplanation] = useState('');
  // 저장을 한 번 누른 뒤부터 빈 칸을 표시한다 (처음부터 빨갛게 칠하지 않게)
  const [tried, setTried] = useState(false);
  const { busy, save } = useSave(snap.subject.id, onDone, onSaved);

  const n = COUNT[format];
  const list = format === 'ox' ? [{ text: 'O', explanation: choices[0]?.explanation ?? '' }, { text: 'X', explanation: choices[1]?.explanation ?? '' }] : choices.slice(0, n);
  const questionExcluded = hasExamExclusion(question);
  const missing = missingHandFields({ item, question, choices: list, ox: format === 'ox' });
  const empty = (field: HandField) => tried && missing.includes(field);
  const setChoice = (i: number, patch: Partial<{ text: string; explanation: string }>) =>
    setChoices((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  function submit() {
    if (busy) return;
    if (missing.length || questionExcluded) { setTried(true); return; }
    const out = list.map((c, i) => ({ text: c.text.trim(), explanation: c.explanation.trim(), ...(i === answer ? {} : { reviewBlockId: item }) }));
    const q: MyQuizInput = { format, question: question.trim(), choices: out, answerIndex: answer, ...(explanation.trim() ? { explanation: explanation.trim() } : {}), blockIds: [item], contentHash: quizHash({ question: question.trim(), choices: out, answerIndex: answer }) };
    void save([q]);
  }

  return (
    <div className="mq-body mq-hand">
      <label>묻는 항목
        <select className={`ui-input${empty('item') ? ' mq-empty' : ''}`} aria-invalid={empty('item') || undefined} value={item} onChange={(e) => setItem(e.target.value)}>
          {!item && <option value="" disabled>시험 범위에서 다시 골라 주세요.</option>}
          {items.map((x) => (
            <optgroup key={x.unit.id} label={x.unit.label}>
              {x.items.map((i) => <option key={i.id} value={i.id}>{itemLabel(i.markdown) || '(글 없는 항목)'}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {/* 유형은 ②에서 정했다. 모두일 때만 이 문제의 유형을 고른다 */}
      {!fixed && <div className="mq-row" role="radiogroup" aria-label="유형">
        {FORMATS.map((f) => <label key={f} className="mq-check"><input type="radio" name="mq-format" checked={format === f} onChange={() => { setPicked(f); setAnswer(0); }} />{QUIZ_FORMAT_LABEL[f]}</label>)}
      </div>}
      <label>지문<textarea className={`ui-input${empty('question') ? ' mq-empty' : ''}`} aria-invalid={empty('question') || undefined} rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => submitOnShortcut(e, submit)} /></label>
      {questionExcluded && <p className="muted" role="status">시험 제외 범위를 묻는 문제는 저장할 수 없어요.</p>}
      <p className="muted mq-guide">선지마다 해설을 한 줄씩 써 주세요. 정답은 왜 맞는지, 나머지는 왜 틀렸는지 쓰면 돼요.</p>
      {list.map((c, i) => (
        <div key={i} className="mq-choice">
          <label className="mq-check" title="정답"><input type="radio" name="mq-answer" checked={answer === i} onChange={() => setAnswer(i)} aria-label={`${i + 1}번이 정답`} />{i + 1}</label>
          {format === 'ox' ? <b>{c.text}</b> : <input className={`ui-input${empty(`c${i}`) ? ' mq-empty' : ''}`} aria-invalid={empty(`c${i}`) || undefined} value={c.text} onChange={(e) => setChoice(i, { text: e.target.value })} placeholder="선지" aria-label={`${i + 1}번 선지`} />}
          <input className={`ui-input${empty(`x${i}`) ? ' mq-empty' : ''}`} aria-invalid={empty(`x${i}`) || undefined} value={c.explanation} onChange={(e) => setChoice(i, { explanation: e.target.value })} placeholder={answer === i ? '왜 맞는지' : '왜 틀렸는지'} aria-label={`${i + 1}번 해설`} />
        </div>
      ))}
      <label>전체 해설 (선택)<textarea className="ui-input" rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} onKeyDown={(e) => submitOnShortcut(e, submit)} /></label>
      {tried && missing.length > 0 && <p className="mq-bad" role="alert">비어 있는 칸을 채워 주세요: {handFieldNames(missing)}</p>}
      <Button variant="primary" disabled={busy} onClick={submit}>{busy ? '저장하는 중…' : '이 문제 저장'}</Button>
    </div>
  );
}
