/* eslint-disable react-refresh/only-export-components -- 그림 붙이기 훅과 부품을 한 파일에 둔다 */
/**
 * 그림 붙이기: 캡처(Win+Shift+S) 후 Ctrl+V, 또는 이미지 파일 끌어다 놓기.
 * - ImageSlot: AI가 정해 둔 빈 그림 자리 [IMAGE_SLOT] — 붙이면 그 자리(Asset)를 채운다
 * - useImageDrop: 개념 Box·포스트잇 어디서나 붙이면 새 그림을 만들어 그 블록 위에 더한다
 */
import { useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { useData, useRefreshSubject } from '../../data/DataProvider';
import type { Asset, BlockRevision, Id } from '../../types/schema';
import { useToast } from '../../ui';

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
    try { await onImage(file); }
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

/** 빈 그림 자리. 눌러서 고른 뒤 Ctrl+V, 끌어놓기, 또는 파일 고르기 */
export function ImageSlot({ asset, caption, subjectId, slotKey }: { asset?: Asset; caption: string; subjectId: Id; slotKey: string }) {
  const port = useData();
  const refresh = useRefreshSubject();
  const file = useRef<HTMLInputElement>(null);
  const drop = useImageDrop(async (f) => {
    // 자리(Asset 행)가 있으면 채우고, 없으면(예전 데이터) 같은 키로 새로 만든다
    if (asset) await port.fillAsset(asset, f);
    else await port.uploadAsset({ subjectId, key: slotKey, blob: f, caption });
    await refresh(subjectId);
  });
  return (
    <div
      className={`img-slot ${drop.over ? 'over' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={`${caption} 그림 붙이기`}
      {...drop.handlers}
      onClick={(e) => { e.stopPropagation(); e.currentTarget.focus(); }}
      onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') file.current?.click(); }}
    >
      <ImagePlus size={20} aria-hidden />
      <span className="img-slot-text">
        {drop.busy ? '올리는 중…' : <>여기에 <strong>‘{caption}’</strong> 캡처를 <kbd>Ctrl</kbd>+<kbd>V</kbd> 하거나 끌어다 놓으세요</>}
      </span>
      <button type="button" className="img-slot-pick" onClick={(e) => { e.stopPropagation(); file.current?.click(); }}>파일 고르기</button>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => drop.pick(e.target.files?.[0] ?? null)} />
    </div>
  );
}

/** 블록(개념 Box·포스트잇)에 새 그림을 더한다: 그림을 올리고 mediaKeys에 붙인 새 리비전을 쌓는다 */
export function useAddImageToBlock(subjectId: Id, rev: BlockRevision | undefined) {
  const port = useData();
  const refresh = useRefreshSubject();
  return useImageDrop(async (f) => {
    if (!rev) throw new Error('그림을 붙일 블록이 없어요.');
    const key = `img_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    await port.uploadAsset({ subjectId, key, blob: f, caption: f.name === 'image.png' ? '캡처' : f.name });
    await port.saveRevision({ blockId: rev.blockId, draft: { markdown: rev.markdown, mediaKeys: [...rev.mediaKeys, key] }, source: 'user-edit', baseRevisionId: rev.id });
    await refresh(subjectId);
  });
}

/** mediaKeys를 그린다: 채워진 그림은 이미지로, 빈 자리는 ImageSlot으로 */
export function MediaList({ keys, assets, urls, subjectId }: { keys: string[]; assets: Asset[]; urls: Map<string, string>; subjectId: Id }) {
  if (!keys.length) return null;
  return (
    <div className="read-media">
      {keys.map((k) => {
        const url = urls.get(k);
        const asset = assets.find((a) => a.key === k);
        if (url) return <img key={k} src={url} alt={asset?.caption ?? ''} loading="lazy" />;
        // 채운 그림인데 URL을 아직 못 받았으면 잠시 비워 둔다
        if (asset?.storagePath) return <div key={k} className="img-loading" />;
        return <ImageSlot key={k} asset={asset} caption={asset?.caption ?? k} subjectId={subjectId} slotKey={k} />;
      })}
    </div>
  );
}
