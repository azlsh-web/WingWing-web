import { useState } from 'react';
import { pageLabel } from '../../../core';
import type { Asset, BlockRevision, Material } from '../../../types/schema';
import { Markdown } from '../../../ui';
import { MediaList } from '../images';
import { useSubjectView } from './view';
import { LearningContent } from './LearningContent';
import { PageViewer, type PageTarget } from './PageViewer';

export function ReadingPiece({ rev, assets, materials, urls, showSources, concept, bridge }: {
  rev: BlockRevision; assets: Asset[]; materials: Material[]; urls: Map<string, string>; showSources?: boolean; concept?: boolean; bridge?: boolean;
}) {
  const { revised } = useSubjectView();
  const [open, setOpen] = useState<PageTarget | null>(null);
  // 본문에 자리가 지정된 그림은 해당 문단에서, 따로 붙인 그림은 본문 아래에서 읽는다.
  const inline = new Set(Array.from(rev.markdown.matchAll(/!\[[^\]]*\]\(fig:([^)\s]+)\)/g), (m) => m[1]));
  const Content = concept ? LearningContent : Markdown;
  const text = !revised && (concept || bridge) && rev.mediaKeys.length
    ? rev.markdown.replace(/!\[[^\]]*\]\(fig:([^)\s]+)\)/g, (match, key: string) => rev.mediaKeys.includes(key) ? '' : match)
    : rev.markdown;
  return <>
    {!revised && concept && <MediaList keys={rev.mediaKeys} assets={assets} urls={urls} />}
    <div data-mark-block={rev.blockId}><Content markdown={text} resolveAsset={(key) => urls.get(key)} /></div>
    {revised && <MediaList keys={rev.mediaKeys.filter((key) => !inline.has(key))} assets={assets} urls={urls} />}
    {showSources && !!rev.sources?.length && <div className="read-src" aria-label="출처">
      {rev.sources.map((source, i) => {
        const material = materials.find((m) => m.id === source.materialId);
        const label = `${material?.name.replace(/\.[a-z0-9]+$/i, '') ?? '자료'} ${pageLabel(source.from, source.through)}`;
        return material?.storagePath
          ? <button key={i} type="button" onClick={(e) => { e.stopPropagation(); setOpen({ material, from: source.from, through: source.through }); }}>{label}</button>
          : <span key={i}>{label}</span>;
      })}
    </div>}
    {open && <PageViewer target={open} onClose={() => setOpen(null)} />}
  </>;
}
