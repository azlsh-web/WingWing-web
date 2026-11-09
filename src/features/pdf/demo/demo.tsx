/* eslint-disable react-refresh/only-export-components -- 진입점 파일 */
/**
 * 개발용 데모 (npm run dev → /src/features/pdf/demo/index.html). 빌드에는 들어가지 않는다.
 * 앱 셸에 붙이기 전에 PDF 열기 → 확인 화면 → 업로드를 mock 데이터로 확인한다.
 */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DataProvider, useData } from '../../../data/DataProvider';
import type { Asset, FigureDraft, Id } from '../../../types/schema';
import { Button } from '../../../ui';
import '../../../ui/tokens.css';
import fixture from '../../../../fixtures/payloads/upsert-skeleton/valid-01-merge.json';
import { FigureReview, type CropItem } from '..';
import './demo.css';

// fixture의 그림 + 대체 경로를 일부러 밟는 예시 (bbox 없음, 픽셀 좌표, 없는 쪽)
const SAMPLE: FigureDraft[] = [
  ...fixture.figures,
  { key: 'fig_2', page: 2, bbox: { x: 0.05, y: 0.2, w: 0.55, h: 0.6 }, caption: '왼쪽 위주 영역' },
  { key: 'fig_3', page: 5, caption: 'bbox 없음 → 페이지 전체' },
  { key: 'fig_4', page: 8, bbox: { x: 120, y: 80, w: 300, h: 200 }, caption: '픽셀 좌표 → 페이지 전체' },
  { key: 'fig_5', page: 99, bbox: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 }, caption: '없는 쪽 → 마지막 쪽 전체' },
  { key: 'fig_6', page: 12, bbox: { x: 0.5, y: 0.1, w: 0.45, h: 0.35 }, caption: '같은 쪽 두 번째 그림' },
];

function Demo() {
  const port = useData();
  const [subjectId, setSubjectId] = useState<Id | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [json, setJson] = useState(() => JSON.stringify(SAMPLE, null, 2));
  const [figures, setFigures] = useState<CropItem[] | null>(null);
  const [result, setResult] = useState<{ asset: Asset; url: string }[]>([]);
  const [error, setError] = useState('');
  const [ticks, setTicks] = useState(0);

  useEffect(() => {
    void port.listSubjects().then((s) => setSubjectId(s[0]?.id ?? null));
  }, [port]);

  // 메인 스레드가 멈추면 이 숫자가 끊긴다 (렌더링 중 화면 멈춤 확인용)
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setTicks((t) => t + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  function start() {
    try {
      const list = JSON.parse(json) as FigureDraft[];
      // mock 저장소는 새로고침 뒤에도 남으므로 실행마다 key를 바꾼다
      const run = Date.now().toString(36);
      setFigures(list.map((f) => ({ ...f, finalKey: `${f.key}_${run}` })));
      setError('');
    } catch (e) {
      setError(`figures JSON 오류: ${String(e)}`);
    }
  }

  async function done(assets: Asset[]) {
    setResult(await Promise.all(assets.map(async (asset) => ({ asset, url: await port.getAssetUrl(asset) }))));
    setFigures(null);
  }

  return (
    <div className="pdf-demo">
      <p className="pdf-demo-ticks" aria-hidden="true">frame {ticks}</p>
      {figures && file && subjectId ? (
        <FigureReview subjectId={subjectId} file={file} figures={figures} onDone={(r) => void done(r.assets)} onCancel={() => setFigures(null)} />
      ) : (
        <>
          <h1>그림 파이프라인 데모</h1>
          <label>
            PDF <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <label className="pdf-demo-json">
            figures (FigureDraft[])
            <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={14} />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button variant="primary" disabled={!file || !subjectId} onClick={start}>
            확인 화면 열기
          </Button>
          {result.length > 0 && (
            <ul className="pdf-demo-result">
              {result.map(({ asset, url }) => (
                <li key={asset.id}>
                  <img src={url} alt={asset.caption ?? asset.key} />
                  <span>
                    {asset.key} · {asset.page}쪽 · {asset.bbox ? 'bbox' : '전체'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider>
      <Demo />
    </DataProvider>
  </StrictMode>,
);
