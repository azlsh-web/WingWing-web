/**
 * ⚔️ 문제 도전 — 누를 때마다 고른 범위의 "새 문제"를 그 자리에서 만든다.
 * 범위(여러 개) 고르기 → 📋 프롬프트 복사(단원 내용 + 기출 경향 + 기존 문제 목록: 겹치지 않게) → AI → 답 붙여넣기
 * → 반영하면 방금 만든 문제를 바로 푼다. 예전 문제는 📒 오답노트에서 본다.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { buildTextPrompt, planFromText, promptFigures, quizUnits, unitsInScope, type TextIssue, type TextSummary } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { Id, SubjectSnapshot, TreeNode } from '../../types/schema';
import { Button } from '../../ui';
import { AiLinks, PasteBox, copyText } from './paste';
import { downloadBlob, figureFileName, makeZip } from './zip';

const FORMATS = ['OX', '3지선다', '5지선다', '단답'];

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
  const existing = snap.quizzes.filter((q) => !q.retired && quizUnits(q).some((id) => unitIds.has(id))).length;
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
    // 기출을 앞에 두어 출제 경향을 먼저 보게 한다
    const materials = [...pastExams, ...snap.materials.filter((m) => m.kind !== 'past-exam')].map((m) => ({ name: m.name, kind: m.kind, pages: m.pages ?? [] }));
    const input = { mode: 'quiz' as const, scopeNodeIds: scopeIds.length ? scopeIds : undefined, quizMode: 'append' as const, quizFormats: [format], materials };
    const text = buildTextPrompt(input, snap);
    setPrompt(text);
    setCopied((await copyText(text)) ? 'yes' : 'manual');
    // 범위의 그림은 글로 복사할 수 없어서 zip으로 내려받게 한다 (AI 대화에 함께 첨부)
    if (figures.length) {
      try {
        const files = await Promise.all(figures.map(async (a) => {
          const blob = await (await fetch(await port.getAssetUrl(a))).blob();
          return { name: figureFileName(a.key, blob), blob };
        }));
        downloadBlob(await makeZip(files), `그림_${snap.subject.name}.zip`);
        setFigNote(`🖼 그림 ${files.length}개를 zip으로 내려받았어요. AI 대화에 프롬프트와 함께 첨부하세요.`);
      } catch {
        setFigNote('그림을 내려받지 못했어요. 그림 없이도 문제는 만들 수 있어요.');
      }
    }
  }
  const figures = promptFigures(snap, { mode: 'quiz', scopeNodeIds: scopeIds.length ? scopeIds : undefined, quizMode: 'append' });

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
      onSolve(r.plan.quizzes.map((q) => q.id));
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
        <h4><span>2</span>프롬프트 복사</h4>
        <div className="ch-formats" role="radiogroup" aria-label="문제 유형">
          {FORMATS.map((f) => (
            <button key={f} role="radio" aria-checked={format === f} onClick={() => { setFormat(f); setCopied('no'); }}>{f}</button>
          ))}
        </div>
        <p className="ch-plan">
          {units.length
            ? <>단원 <strong>{units.length}개</strong>의 개념 Box 항목마다 하나씩, <strong>모든 개념을 빠짐없이</strong> {format} 문제로 만들어요. {figures.length > 0 && <>그림 {figures.length}개도 zip으로 함께 내려받아 그림 문제도 내고, </>}이미 있는 문제 {existing}개와 겹치지 않게 하고{pastExams.length > 0 && <>, 기출 {pastExams.length}개의 출제 경향을 따라요</>}.</>
            : '범위를 하나 이상 골라 주세요.'}
        </p>
        <div className="ai-copy">
          <Button variant={copied === 'no' ? 'primary' : 'default'} disabled={!units.length} onClick={() => void copy()}>📋 {copied === 'no' ? '프롬프트 복사' : '다시 복사'}</Button>
          {copied === 'yes' && <span className="ai-copied">복사했어요. AI를 열어 Ctrl+V</span>}
        </div>
        {copied !== 'no' && figNote && <p className="ch-plan" role="status">{figNote}</p>}
        {copied !== 'no' && <AiLinks />}
        {copied === 'manual' && <textarea className="ui-input ai-prompt" readOnly rows={4} value={prompt} onFocus={(e) => e.currentTarget.select()} aria-label="복사할 프롬프트" />}
      </div>

      <div className="ch-step">
        <h4><span>3</span>답 붙여넣기</h4>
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
