import { useState } from 'react';
import { submitOnShortcut } from '../submitShortcut';
import { Button, TreeCheck } from '../../../ui';
import type { TreeNode } from '../../../types/schema';
import { defaultLearningPlan, MAKE_PARTS, selectedChapters, type LearningPlan, type MakePart } from './generation';
import { byChapter, type Workbench } from './workbench';
import './LearningEditor.css';

export function LearningEditor({ wb, disabled, onSave, onAddChapter, onConnect }: { wb: Workbench; disabled: boolean; onSave: (plan: LearningPlan) => void; onAddChapter: (title: string) => void; onConnect: () => void }) {
  const [draft, setDraft] = useState(() => wb.learning ?? defaultLearningPlan());
  const [parts, setParts] = useState<MakePart[]>([...MAKE_PARTS]);
  const [title, setTitle] = useState('프로젝트 안내');
  const selected = draft.chapters ?? selectedChapters(wb);
  const tree: TreeNode[] = Object.entries(wb.processed.chapters).sort(([a], [b]) => byChapter(a, b)).map(([c, ch], i) => ({ id: c, subjectId: '', parentId: null, kind: 'chapter', label: `${c} ${ch.title}`, position: String(i), children: [] }));
  const save = (revise: boolean) => {
    const pending = { ...wb.learning?.pending };
    if (revise) for (const c of selected) pending[c] = [...parts];
    onSave({ ...draft, chapters: selected, pending });
  };
  return (
    <section className="le-panel" aria-labelledby="le-heading">
      <h2 id="le-heading">만들 범위와 학습 피드백</h2>
      <p className="muted">선택한 장에서 빠진 것만 만들어요. 이미 만든 내용을 고치려면 아래에서 종류를 고르고 개선을 요청해요.</p>
      <fieldset disabled={disabled}>
        <legend>이번에 다룰 장</legend>
        <Button onClick={onConnect}>사이트의 기존 내용·글 자료 연결</Button>
        <TreeCheck tree={tree} value={selected} onChange={(chapters) => setDraft({ ...draft, chapters })} label="만들 장 선택" />
        <label className="le-check"><input type="checkbox" checked={draft.includeLectures} onChange={(e) => setDraft({ ...draft, includeLectures: e.target.checked })} />선택한 장의 새 수업 블록도 만들기</label>
        <label className="le-feedback">다음 생성에도 계속 적용할 피드백
          <textarea rows={5} value={draft.feedback} onChange={(e) => setDraft({ ...draft, feedback: e.target.value })}
            onKeyDown={(e) => submitOnShortcut(e, () => { if (!disabled) save(false); })} placeholder="예: 코드를 입력하는 이유, 옵션과 인자의 뜻, 출력 각 줄의 의미를 설명하고 앞 실습의 결과에서 다음 실습으로 이어 주세요." />
        </label>
        <div className="le-actions"><Button onClick={() => save(false)}>범위·피드백 저장</Button></div>
        <fieldset>
          <legend>이미 만든 내용도 개선하기</legend>
          <div className="le-parts">{MAKE_PARTS.map((p) => <label key={p}><input type="checkbox" checked={parts.includes(p)} onChange={(e) => setParts(e.target.checked ? MAKE_PARTS.filter((x) => parts.includes(x) || x === p) : parts.filter((x) => x !== p))} />{p === '개념' ? '기본 뼈대' : p === '설명' ? '보충 설명' : '문제'}</label>)}</div>
          <p className="muted">기존 항목과 필기 연결은 유지해요. 새 문제는 바뀐 문제를 은퇴시킨 뒤 추가하고 이전 풀이 기록은 보관해요.</p>
          <Button disabled={!selected.length || !parts.length || !draft.feedback.trim()} onClick={() => save(true)}>피드백으로 선택한 내용 다시 만들기</Button>
        </fieldset>
        <details>
          <summary>프로젝트·과제 등을 별도 장으로 정리</summary>
          <p className="muted">저장된 수업 전사본을 근거로 새 장을 만들어요. 피드백에 정리할 주제와 구분 기준을 적어 주세요.</p>
          <label>새 장 제목<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <Button disabled={!title.trim()} onClick={() => onAddChapter(title.trim())}>수업 기록으로 별도 장 준비</Button>
        </details>
      </fieldset>
      {Object.keys(wb.learning?.pending ?? {}).length > 0 && <p role="status">개선 대기: {Object.entries(wb.learning!.pending).map(([c, ps]) => `${c} ${ps.join('·')}`).join(' / ')}</p>}
      {wb.runs.some((r) => r.result) && <details><summary>이전 생성·검사 기록</summary><ul>{wb.runs.filter((r) => r.result).slice(-5).reverse().map((r) => <li key={r.n}>{r.n}번 · {r.plan} · {r.guides}<br />{r.result}</li>)}</ul></details>}
    </section>
  );
}
