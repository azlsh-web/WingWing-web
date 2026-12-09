import { useEffect, useRef, useState } from 'react';
import type { SubjectSnapshot } from '../../../types/schema';
import { Button } from '../../../ui';
import { explanationChanges } from './content';
import './ExplanationUpdate.css';

export function ExplanationUpdate({ snapshot, apply, saving, failed }: {
  snapshot: SubjectSnapshot; apply: () => void; saving: boolean; failed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  const subject = snapshot.subject.name;
  const chapters = open ? explanationChanges(subject, snapshot.nodes) : [];
  const dates = open ? new Set(snapshot.blocks.flatMap((block) => block.note?.lectureDate ? [block.note.lectureDate] : [])) : null;
  return <div className="explanation-update">
    <Button size="small" onClick={() => setOpen(true)}>과목 업데이트</Button>
    {open && <dialog ref={dialog} aria-label={`${subject} 업데이트 안내`} onClose={() => setOpen(false)}>
      <h2 tabIndex={-1} autoFocus>{subject} 설명 업데이트</h2>
      <div className="explanation-changes" role="region" aria-label="적용 전 변경 내용" tabIndex={0}>
      <p>이 과목에는 교재 원본 {snapshot.materials.filter((m) => m.kind === 'textbook' && m.storagePath).length}개,
        그림 파일 {snapshot.assets.filter((a) => a.storagePath).length}개, 날짜가 기록된 수업 풀이 {dates?.size}회분이 있습니다.</p>
      <ul>
        <li>그림이 연결된 문단에서 바로 그림을 보고 확대할 수 있습니다. 교재 원본이 있는 출처는 누르면 해당 쪽이 열립니다.</li>
        <li>날짜가 있는 풀이는 수업 날짜와 함께 표시됩니다. 펫쌤과 출처 표시를 따로 설정한 적이 없으면 두 가지 모두 펼쳐집니다.</li>
        {chapters.length > 0 && <li>게임 게시판에서 단계 버튼을 넘기던 설명을 한 글로 읽습니다. 다음 예시가 필기와 게시판에 추가됩니다.
          <ul>{chapters.map((change) => <li key={change}>{change}</li>)}</ul></li>}
      </ul>
      </div>
      {failed && <p role="alert">계정에 저장하지 못했어요. 다시 시도해 주세요.</p>}
      <footer>
        <Button disabled={saving} onClick={() => dialog.current?.close()}>나중에</Button>
        <Button variant="primary" disabled={saving} onClick={apply}>{saving ? '적용 중…' : '이 과목에 적용'}</Button>
      </footer>
    </dialog>}
  </div>;
}
