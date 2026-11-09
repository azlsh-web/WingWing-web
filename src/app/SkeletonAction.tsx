/**
 * "원본 자료(강의노트) 추가" 흐름 조립 (Lead, 통합).
 * PDF 고르기 → 브라우저가 쪽마다 글자와 그림 위치를 읽어 프롬프트에 넣음(사용자는 AI에 PDF를 다시 첨부하지 않는다)
 * → 프롬프트 복사 → 사용자가 AI에 붙여넣기 → 답 붙여넣기
 * → 생성하기: AI가 준 그림 위치(쪽+bbox)대로 브라우저에서 PDF를 자동으로 잘라 올리고 반영.
 * 사용자가 그림 영역을 고르는 화면은 두지 않는다. 원본 PDF는 서버에 올리지 않는다.
 */
import { useRef } from 'react';
import { useData } from '../data/DataProvider';
import { AIRoundTrip } from '../features/ai-roundtrip';
import { cropFigures, loadPdf, uploadFigures } from '../features/pdf';
import type { ApplyPlan, Id, MaterialContent, PromptInput } from '../types/schema';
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

export function SkeletonAction({ subjectId, label, variant, hint }: { subjectId: Id; label: string; variant: 'primary' | 'default'; hint?: string }) {
  const port = useData();
  const toast = useToast();
  // 프롬프트를 복사할 때 고른 PDF. 붙여넣은 뒤 그림을 자를 때 다시 쓴다
  const source = useRef<{ file: File; materialId: Id; figures: MaterialContent['figures'] } | null>(null);
  // 업로드가 중간에 실패해 다시 누르면 이미 올린 그림은 건너뛴다
  const uploaded = useRef(new Set<string>());

  async function prepare(): Promise<PromptInput | null> {
    const file = await pickPdf();
    if (!file) return null;
    let pageCount: number;
    let content: MaterialContent | undefined;
    try {
      const doc = await loadPdf(file);
      pageCount = doc.pageCount;
      try { content = await doc.extract(); }
      catch { content = undefined; } // 글자를 못 읽으면 예전처럼 AI에 PDF 첨부를 부탁하는 프롬프트로
      finally { doc.close(); }
    } catch {
      toast('PDF를 열지 못했습니다. 암호가 걸렸거나 손상된 파일인지 확인해 주세요.', 'error');
      return null;
    }
    // 글자가 거의 없으면(스캔본) 본문을 넣어도 소용없으니 PDF 첨부 방식으로
    const chars = content?.pages.reduce((n, p) => n + p.text.length, 0) ?? 0;
    if (content && chars < pageCount * 20) content = undefined;
    if (!content) toast('이 PDF는 글자를 읽지 못했어요. AI 사이트에 PDF를 함께 첨부해 주세요.', 'error');
    const material = await port.createMaterial({ subjectId, name: file.name, kind: 'slides', pageCount });
    source.current = { file, materialId: material.id, figures: content?.figures ?? [] };
    uploaded.current = new Set();
    return { subjectId, action: 'UPSERT_SKELETON', material: { id: material.id, name: file.name, pageCount, content } };
  }

  async function beforeApply(plan: ApplyPlan): Promise<boolean> {
    if (plan.figures.length === 0) return true;
    if (!source.current) {
      // 새로고침 등으로 PDF를 잃었다: 글은 반영하고 그림 자리는 비워 둔다
      toast('PDF를 다시 고르지 않아 그림 없이 반영합니다.', 'error');
      return true;
    }
    const { file, materialId, figures } = source.current;
    // 후보 그림은 AI가 옮겨 적은 숫자 대신 PDF에서 잰 위치를 쓴다
    const measured = new Map(figures.map((f) => [f.key, f]));
    const items = plan.figures.map((f) => {
      const m = measured.get(f.key);
      return m ? { ...f, page: m.page, bbox: m.bbox } : f;
    });
    try {
      const doc = await loadPdf(file);
      try {
        const cropped = await cropFigures(doc, items);
        await uploadFigures(port, { subjectId, materialId, figures: cropped, skipKeys: uploaded.current, onUploaded: (a) => uploaded.current.add(a.key) });
      } finally {
        doc.close();
      }
      return true;
    } catch {
      toast('그림을 잘라 넣지 못했어요. 다시 눌러 주세요.', 'error');
      return false;
    }
  }

  return <AIRoundTrip input={{ subjectId, action: 'UPSERT_SKELETON' }} label={label} hint={hint} variant={variant} prepare={prepare} beforeApply={beforeApply} />;
}
