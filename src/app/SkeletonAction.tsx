/**
 * "강의노트로 뼈대 만들기" 흐름 조립 (Lead, 통합).
 * PDF 고르기 → 쪽 수 읽기·자료 등록 → 프롬프트 복사 → 붙여넣기 → (그림이 있으면) 영역 확인·업로드 → 반영.
 * ai-roundtrip과 pdf feature를 함께 쓰므로 feature가 아니라 앱 셸에 둔다.
 */
import { useEffect, useRef, useState } from 'react';
import { useData } from '../data/DataProvider';
import { AIRoundTrip } from '../features/ai-roundtrip';
import { FigureReview, loadPdf } from '../features/pdf';
import type { ApplyPlan, Id, PromptInput } from '../types/schema';
import { useToast } from '../ui';

function pickPdf(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

type Review = { plan: ApplyPlan; file: File; materialId: Id; resolve: (ok: boolean) => void };

export function SkeletonAction({ subjectId, label, variant, hint }: { subjectId: Id; label: string; variant: 'primary' | 'default'; hint?: string }) {
  const port = useData();
  const toast = useToast();
  // 프롬프트를 복사할 때 고른 PDF. 붙여넣은 뒤 그림을 자를 때 다시 쓴다(서버에 올리지 않음)
  const source = useRef<{ file: File; materialId: Id } | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (review && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [review]);

  async function prepare(): Promise<PromptInput | null> {
    const file = await pickPdf();
    if (!file) return null;
    let pageCount: number;
    try {
      const doc = await loadPdf(file);
      pageCount = doc.pageCount;
      doc.close();
    } catch {
      toast('PDF를 열지 못했습니다. 암호가 걸렸거나 손상된 파일인지 확인해 주세요.', 'error');
      return null;
    }
    const material = await port.createMaterial({ subjectId, name: file.name, kind: 'slides', pageCount });
    source.current = { file, materialId: material.id };
    return { subjectId, action: 'UPSERT_SKELETON', material: { id: material.id, name: file.name, pageCount } };
  }

  function beforeApply(plan: ApplyPlan): Promise<boolean> {
    if (plan.figures.length === 0) return Promise.resolve(true);
    if (!source.current) {
      // 새로고침 등으로 PDF를 잃었다: 글은 반영하고 그림은 비워 둔다
      toast('PDF를 다시 고르지 않아 그림 없이 반영합니다.', 'error');
      return Promise.resolve(true);
    }
    const { file, materialId } = source.current;
    return new Promise((resolve) => setReview({ plan, file, materialId, resolve }));
  }

  function finish(ok: boolean) {
    review?.resolve(ok);
    setReview(null);
    dialog.current?.close();
  }

  return (
    <>
      <AIRoundTrip input={{ subjectId, action: 'UPSERT_SKELETON' }} label={label} hint={hint} variant={variant} prepare={prepare} beforeApply={beforeApply} />
      {review && (
        <dialog ref={dialog} className="app-figure-dialog" aria-label="그림 영역 확인" onCancel={(e) => { e.preventDefault(); finish(false); }}>
          <FigureReview
            subjectId={subjectId}
            file={review.file}
            figures={review.plan.figures}
            materialId={review.materialId}
            onDone={() => finish(true)}
            onCancel={() => finish(false)}
          />
        </dialog>
      )}
    </>
  );
}
