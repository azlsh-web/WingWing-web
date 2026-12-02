/* eslint-disable react-refresh/only-export-components -- 그림 붙이기 훅과 부품을 한 파일에 둔다 */
/**
 * 그림 붙이기: 캡처(Win+Shift+S) 후 Ctrl+V, 또는 이미지 파일 끌어다 놓기.
 * - useImageDrop: 개념 Box·포스트잇 어디서나 붙이면 새 그림을 만들어 그 블록 위에 더한다
 */
import { useState, type ClipboardEvent, type DragEvent } from 'react';
import { checkUpload } from '../../core';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { Asset, BlockRevision, Id } from '../../types/schema';
import { Figure, useToast } from '../../ui';
import { useSubjectView } from './notes/view';

/** 클립보드·끌어놓기에서 이미지 파일 하나 꺼내기 */
function imageFrom(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const f of Array.from(data.files)) if (f.type.startsWith('image/')) return f;
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}

/** 붙여넣기·끌어놓기 핸들러. 이미지가 아니면 아무것도 하지 않아 글 붙여넣기는 그대로 된다 */
export function useImageDrop(onImage: (file: File) => Promise<void>) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function take(file: File | null) {
    if (!file || busy) return;
    setBusy(true);
    try { checkUpload(file, 'image'); await onImage(file); } // 형식·크기가 틀리면 올리기 전에 바로 알린다
    catch (e) { toast(e instanceof Error ? e.message : '그림을 올리지 못했어요.', 'error'); }
    finally { setBusy(false); }
  }
  return {
    over,
    busy,
    handlers: {
      // 안쪽(빈 그림 자리)이 받은 그림을 바깥(개념 Box)이 한 번 더 받지 않게 전파를 멈춘다
      onPaste: (e: ClipboardEvent) => { const f = imageFrom(e.clipboardData); if (f) { e.preventDefault(); e.stopPropagation(); void take(f); } },
      onDragOver: (e: DragEvent) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); e.stopPropagation(); setOver(true); } },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => { setOver(false); const f = imageFrom(e.dataTransfer); if (f) { e.preventDefault(); e.stopPropagation(); void take(f); } },
    },
    pick: (file: File | null) => void take(file),
  };
}

/** 블록(개념 Box·포스트잇)에 새 그림을 더한다: 그림을 올리고 mediaKeys에 붙인 새 리비전을 쌓는다 */
export function useAddImageToBlock(subjectId: Id, rev: BlockRevision | undefined) {
  const port = useData();
  const refresh = useRefreshSubject();
  const { canEdit, readOnly, mine } = useSubjectView();
  const drop = useImageDrop(async (f) => {
    if (!rev) throw new Error('그림을 붙일 블록이 없어요.');
    const key = `img_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    await port.uploadAsset({ subjectId, key, blob: f, caption: f.name === 'image.png' ? '캡처' : f.name });
    // 그림은 과목(공식)에 붙는다 — 내가 고쳐 보는 글이 공식 글로 새어 나가지 않게 원래 글로 저장
    await port.saveRevision({ blockId: rev.blockId, draft: { markdown: mine?.officialText(rev.blockId) ?? rev.markdown, mediaKeys: [...rev.mediaKeys, key] }, source: 'user-edit', baseRevisionId: rev.id });
    await refresh(subjectId);
  });
  // 열람자는 관리자가 만든 내용을 고칠 수 없다 — 붙여넣기·끌어놓기를 아예 받지 않는다 (글 붙여넣기는 그대로). 컨닝 중(읽기 전용)엔 주인도
  return canEdit && !readOnly ? drop : { ...drop, handlers: {} };
}

/** mediaKeys를 그린다. 그림은 🪄 ③에서 답과 함께 넣으므로 빈 자리는 2열에 보이지 않는다 */
export function MediaList({ keys, assets, urls }: { keys: string[]; assets: Asset[]; urls: Map<string, string> }) {
  if (!keys.length) return null;
  return (
    <div className="read-media">
      {keys.map((k) => {
        const url = urls.get(k);
        const asset = assets.find((a) => a.key === k);
        if (url) return <Figure key={k} src={url} alt={asset?.caption ?? ''} />;
        // 채운 그림인데 URL을 아직 못 받았으면 그 자리에 빛 상자만 둔다
        if (asset?.storagePath) return <div key={k} className="img-loading ui-skel" aria-hidden />;
        return null;
      })}
    </div>
  );
}
