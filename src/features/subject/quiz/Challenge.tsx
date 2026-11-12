/**
 * ⚔️ 문제 도전 — 누를 때마다 고른 범위의 "새 문제"를 그 자리에서 만든다.
 * 범위(여러 개) 고르기 → 📦 zip 받기(지시서 + 그림 + 기출 원본, 기존 문제와 겹치지 않게) → AI → 결과 zip 넣기
 * → 반영하면 방금 만든 문제를 바로 푼다. 예전 문제는 📒 오답노트에서 본다.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { buildTextPrompt, planFromText, promptFigures, quizUnits, unitsInScope, type TextIssue, type TextSummary } from '../../../core';
import { useData, useRefreshSubject } from '../../../data/DataProvider';
import type { Id, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { Button } from '../../../ui';
import { AiLinks, PasteBox, copyText } from '../magic/paste';
import { downloadBlob, figureFileName } from '../magic/zip';
import { KIND_FOLDER, ONE_LINER, makeBundle, returnGuide, type BundleFile } from '../magic/bundle';

const FORMATS = ['OX', '3지선다', '5지선다'];

export function Challenge({ snap, tree, initialScope, onSolve, onClose }: {
  snap: SubjectSnapshot;
  tree: TreeNode[];
  initialScope: Id[];
  onSolve: (quizIds: Id[]) => void;
  onClose: () => void;
}) {
  const port = useData();
  const refresh = useRefreshSubject();
  const [scope, setScope] = useState<Set<Id>>(() => new Set(initialScope));
  const [format, setFormat] = useState('5지선다');
  const [copied, setCopied] = useState<'no' | 'yes' | 'manual'>('no');
  const [prompt, setPrompt] = useState('');
  const [errors, setErrors] = useState<TextIssue[]>([]);
  const [ready, setReady] = useState<{ text: string; summary: TextSummary; warnings: TextIssue[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [figNote, setFigNote] = useState('');

  const scopeIds = [...scope];
  const units = useMemo(() => unitsInScope(tree, scope.size ? [...scope] : undefined), [tree, scope]);
  const unitIds = new Set(units.map((u) => u.id));
  const rangeQuizzes = snap.quizzes.filter((q) => !q.retired && quizUnits(q).some((id) => unitIds.has(id)));
  const existing = rangeQuizzes.length;
  // 단원마다 문제 수 — 없는 단원만 만들지, 범위 전체를 새로 만들지 고른다
  const quizCount = new Map<Id, number>();
  for (const q of snap.quizzes) if (!q.retired) for (const id of quizUnits(q)) quizCount.set(id, (quizCount.get(id) ?? 0) + 1);
  const missingUnits = units.filter((u) => !quizCount.get(u.id));
  const [howPick, setHow] = useState<'missing' | 'all' | null>(null);
  const how = howPick === 'missing' && missingUnits.length ? 'missing' : howPick ?? (missingUnits.length ? 'missing' : 'all');
  const pastExams = snap.materials.filter((m) => m.kind === 'past-exam');

  // 위 단계를 고르면 아래가 모두 함께 골라지고, 아래를 하나 빼면 위의 체크도 풀린다
  const descendants = (n: TreeNode): Id[] => [n.id, ...n.children.flatMap(descendants)];
  const parentOf = new Map<Id, TreeNode>();
  const walk = (n: TreeNode) => n.children.forEach((c) => { parentOf.set(c.id, n); walk(c); });
  tree.forEach(walk);
  function toggle(node: TreeNode) {
    const n = new Set(scope);
    const on = !n.has(node.id);
    for (const id of descendants(node)) { if (on) n.add(id); else n.delete(id); }
    // 형제가 모두 골라지면 부모도, 하나라도 빠지면 부모는 해제
    let p = parentOf.get(node.id);
    while (p) {
      if (p.children.every((c) => n.has(c.id))) n.add(p.id); else n.delete(p.id);
      p = parentOf.get(p.id);
    }
    setScope(n);
    setCopied('no');
  }

  async function copy() {
    // zip: 지시서 + 범위의 그림(그림/) + 기출 원본(자료/기출/). 기출을 앞에 두어 출제 경향을 먼저 보게 한다
    const materials = [...pastExams, ...snap.materials.filter((m) => m.kind !== 'past-exam')].map((m) => ({ name: m.name, kind: m.kind, pages: m.pages ?? [] }));
    const input = { mode: 'quiz' as const, scopeNodeIds: scopeIds.length ? scopeIds : undefined, quizMode: how === 'missing' ? 'empty' as const : 'append' as const, quizFormats: [format], materials };
    const files: BundleFile[] = [];
    let missing = 0;
    for (const a of figures) {
      try { const blob = await (await fetch(await port.getAssetUrl(a))).blob(); files.push({ path: `그림/${figureFileName(a.key, blob)}`, blob }); }
      catch { missing++; }
    }
    for (const m of pastExams) {
      try { const url = await port.getMaterialFileUrl(m); if (url) files.push({ path: `자료/${KIND_FOLDER[m.kind]}/${m.name}`, blob: await (await fetch(url)).blob() }); }
      catch { /* 원본이 없으면 지시서 글자로만 */ }
    }
    const text = buildTextPrompt(input, snap) + returnGuide(figures.length > 0);
    const name = `${snap.subject.name}_문제_${new Date().toISOString().slice(0, 10)}.zip`;
    downloadBlob(await makeBundle(text, files), name);
    setPrompt(text);
    setFigNote(`⬇️ ${name}을 받았어요 (지시서${files.length ? ` + 파일 ${files.length}개` : ''}${missing ? `, 그림 ${missing}개는 못 담음` : ''}). AI를 열어 zip을 첨부하고 Ctrl+V(한 줄)하세요.`);
    setCopied((await copyText(ONE_LINER)) ? 'yes' : 'manual');
  }
  const figures = promptFigures(snap, { mode: 'quiz', scopeNodeIds: scopeIds.length ? scopeIds : undefined, quizMode: how === 'missing' ? 'empty' : 'append' });

  function check(text: string) {
    setReady(null);
    if (!text.trim()) { setErrors([]); return; }
    const r = planFromText(text, snap, 'quiz');
    if (!r.ok) { setErrors(r.errors); return; }
    setErrors([]);
    const warnings = [...r.warnings];
    if (r.summary.quizzes === 0) warnings.push({ line: 0, message: '새 문제가 하나도 없어요(전부 기존 문제와 같거나 비어 있어요).' });
    setReady({ text, summary: r.summary, warnings });
  }

  async function apply() {
    if (!ready || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const r = planFromText(ready.text, await port.getSnapshot(snap.subject.id), 'quiz');
      if (!r.ok) { setErrors(r.errors); setReady(null); return; }
      await port.applyPlan(r.plan);
      await refresh(snap.subject.id);
      const fresh = r.plan.quizzes.map((q) => q.id);
      onSolve(how === 'missing' ? [...rangeQuizzes.map((q) => q.id), ...fresh] : fresh);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '반영하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  // 범위 고르기: 장·절·단원 체크 (위를 고르면 그 아래 전체)
  const renderTree = (nodes: TreeNode[], depth = 0): ReactNode => nodes.map((n) => (
    <li key={n.id}>
      <label style={{ paddingLeft: depth * 14 }}>
        <input type="checkbox" checked={scope.has(n.id)} ref={(el) => { if (el) el.indeterminate = !scope.has(n.id) && descendants(n).some((id) => scope.has(id)); }} onChange={() => toggle(n)} />
        <span className={n.kind === 'unit' ? '' : 'ch-group'}>{n.label}</span>
        {n.kind === 'unit' && <em className={`ch-count ${quizCount.get(n.id) ? '' : 'none'}`}>{quizCount.get(n.id) ? `문제 ${quizCount.get(n.id)}` : '없음'}</em>}
      </label>
      {n.kind !== 'unit' && n.children.length > 0 && <ul>{renderTree(n.children, depth + 1)}</ul>}
    </li>
  ));

  return (
    <section className="qp ch" aria-label="문제 도전">
      <header className="qp-head">
        <div className="qp-title"><strong>⚔️ 문제 도전</strong><span className="muted">고른 범위의 새 문제를 지금 만들어 풀어요</span></div>
        <Button size="small" variant="ghost" aria-label="닫기" onClick={onClose}><X size={16} aria-hidden /></Button>
      </header>

      <div className="ch-step">
        <h4><span>1</span>범위 고르기 <em>여러 개 골라도 돼요</em></h4>
        <ul className="ch-tree">{renderTree(tree)}</ul>
      </div>

      <div className="ch-step">
        <h4><span>2</span>zip 받기</h4>
        {units.length > 0 && (
          <div className="ch-formats ch-how" role="radiogroup" aria-label="만들 범위">
            {missingUnits.length > 0 && <button role="radio" aria-checked={how === 'missing'} onClick={() => { setHow('missing'); setCopied('no'); }}>없는 단원만 만들기 ({missingUnits.length})</button>}
            <button role="radio" aria-checked={how === 'all'} onClick={() => { setHow('all'); setCopied('no'); }}>전부 새로 만들기 ({units.length})</button>
          </div>
        )}
        <div className="ch-formats" role="radiogroup" aria-label="문제 유형">
          {FORMATS.map((f) => (
            <button key={f} role="radio" aria-checked={format === f} onClick={() => { setFormat(f); setCopied('no'); }}>{f}</button>
          ))}
        </div>
        <p className="ch-plan">
          {units.length
            ? how === 'missing'
              ? <>문제가 없는 단원 <strong>{missingUnits.length}개</strong>({missingUnits.map((u) => u.label.split(' ')[0]).join(', ')})의 개념 항목마다 하나씩 {format} 문제를 만들고, 다 되면 <strong>범위 전체 {units.length}단원</strong>(있던 문제 {existing}개 포함)을 풀어요.{figures.length > 0 && <> 그림 {figures.length}개도 zip에 담아요.</>}</>
              : <>단원 <strong>{units.length}개</strong>의 개념 항목마다 하나씩, <strong>모든 개념을 빠짐없이</strong> 새 {format} 문제로 만들어 그것만 풀어요. {figures.length > 0 && <>그림 {figures.length}개도 zip에 담고, </>}이미 있는 문제 {existing}개와 겹치지 않게 하고{pastExams.length > 0 && <>, 기출 {pastExams.length}개의 출제 경향을 따라요</>}.</>
            : '범위를 하나 이상 골라 주세요.'}
        </p>
        <div className="ai-copy">
          <Button variant={copied === 'no' ? 'primary' : 'default'} disabled={!units.length} onClick={() => void copy()}>📦 {copied === 'no' ? 'zip 받기' : '다시 받기'}</Button>
        </div>
        {copied !== 'no' && figNote && <p className="ch-plan" role="status">{figNote}</p>}
        {copied !== 'no' && <AiLinks />}
        {copied === 'manual' && <textarea className="ui-input ai-prompt" readOnly rows={2} value={ONE_LINER} onFocus={(e) => e.currentTarget.select()} aria-label="AI에 붙일 한 줄" />}
        {copied !== 'no' && <button className="ai-again" onClick={() => void copyText(prompt)}>zip을 올릴 수 없는 AI라면: 지시서 전문을 글로 복사</button>}
      </div>

      <div className="ch-step">
        <h4><span>3</span>결과 넣기 <em>결과 zip을 끌어다 놓아요</em></h4>
        <PasteBox
          onCheck={check}
          ready={!!ready}
          errors={errors}
          busy={busy}
          applyLabel={`✨ 새 문제 ${ready?.summary.quizzes ?? 0}개 반영하고 바로 풀기`}
          onApply={() => void apply()}
          onReset={() => { setReady(null); setErrors([]); }}
          summary={ready ? `문제 ${ready.summary.quizzes}개` : undefined}
          warnings={ready?.warnings}
        />
        {notice && <p className="ai-errors" role="alert">{notice}</p>}
      </div>
    </section>
  );
}
