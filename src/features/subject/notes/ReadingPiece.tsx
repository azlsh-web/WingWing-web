import { useState } from 'react';
import { pageLabel } from '../../../core';
import type { Asset, BlockRevision, Material } from '../../../types/schema';
import { Markdown, useToast } from '../../../ui';
import { MediaList } from '../images';
import { LearningContent } from './LearningContent';
import { PageViewer, type PageTarget } from './PageViewer';

export function ReadingPiece({ rev, assets, materials, urls, showSources, concept }: {
  rev: BlockRevision; assets: Asset[]; materials: Material[]; urls: Map<string, string>; showSources?: boolean; concept?: boolean; bridge?: boolean;
}) {
  const [open, setOpen] = useState<PageTarget | null>(null);
  const toast = useToast();
  // 본문에 자리가 지정된 그림은 해당 문단에서, 따로 붙인 그림은 본문 아래에서 읽는다.
  const inline = new Set(Array.from(rev.markdown.matchAll(/!\[[^\]]*\]\(fig:([^)\s]+)\)/g), (m) => m[1]));
  const Content = concept ? LearningContent : Markdown;
  return <>
    <div data-mark-block={rev.blockId}><Content markdown={rev.markdown} resolveAsset={(key) => urls.get(key)} /></div>
    <MediaList keys={rev.mediaKeys.filter((key) => !inline.has(key))} assets={assets} urls={urls} />
    {showSources && !!rev.sources?.length && <div className="read-src" aria-label="출처">
      {rev.sources.map((source, i) => {
        const material = materials.find((m) => m.id === source.materialId);
        const label = `${material?.name.replace(/\.[a-z0-9]+$/i, '') ?? '자료'} ${pageLabel(source.from, source.through)}`;
        if (material?.storagePath) {
          return <button key={i} type="button" onClick={(e) => { e.stopPropagation(); setOpen({ material, from: source.from, through: source.through }); }}>{label}</button>;
        }
        // 원본 파일이 없는 자료(둘러보기 예시 · 원본을 올리지 않은 자료)도 눌리게 두고, 왜 못 여는지 한 줄로 (2026-12-13: 눌러도 카드 테두리만 생겼다)
        const why = material ? '이 자료는 원본 파일이 없어 쪽을 열 수 없어요.' : '이 출처 자료를 찾지 못해 쪽을 열 수 없어요.';
        return <button key={i} type="button" className="no-file" aria-disabled="true" title={why}
          onClick={(e) => { e.stopPropagation(); toast(why); }}>{label}</button>;
      })}
    </div>}
    {open && <PageViewer target={open} onClose={() => setOpen(null)} />}
  </>;
}
