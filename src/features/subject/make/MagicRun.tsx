// [확인용 — 커밋하지 않음] 사이트와 같은 코드(글자 뽑기 → 자료 저장 → 할 일 → 가공 zip)로 실제 파일의 zip을 만든다.
// 사람 대신 헤드리스 Chrome이 파일을 넣는다. 결과: window.__runs (zip마다 목록) + 다운로드
import { createMockPort, memoryStore } from '../../../data/mock/mockPort';
import { extractFile } from '../magic/extract';
import { makeZip, downloadBlob } from '../magic/zip';
import { canvasBlob, renderPage } from './pdfpages';
import { assignShorts } from './process';
import { buildReadZip } from './readzip';
import { nextTask } from './todo';
import { emptyProcessed, type Processed, type Workbench } from './workbench';
import type { Material, MaterialKind } from '../../../types/schema';

const port = createMockPort({ store: memoryStore() });
const log = (t: string) => { document.getElementById('log')!.textContent += t + '\n'; };
document.getElementById('root')!.innerHTML = '<input id="files" type="file" multiple><select id="kind"><option>slides</option><option>textbook</option><option>past-exam</option><option>other</option></select><button id="go">실행</button><pre id="log"></pre>';
const w = window as unknown as { __runs: unknown[]; __done: boolean };
w.__runs = [];

document.getElementById('go')!.onclick = async () => {
  const subjectId = 'oss';
  const files = [...(document.getElementById('files') as HTMLInputElement).files!].sort((a, b) => a.name.localeCompare(b.name));
  const kind = (document.getElementById('kind') as HTMLSelectElement).value as MaterialKind;
  const materials: Material[] = [];
  for (const f of files) {
    const { pageCount, pages } = await extractFile(f);
    materials.push(await port.createMaterial({ subjectId, name: f.name, kind, pageCount, pages, file: f }));
    log(`넣음 ${f.name} ${pageCount}쪽`);
  }
  let p: Processed = assignShorts(emptyProcessed(), materials);
  for (let run = 1; run <= 5; run++) {
    const wb: Workbench = { processed: p, results: {}, runs: [], applied: {} };
    const t = nextTask({ materials, wb, lectures: [] });
    if (!t || t.kind !== '가공') { log(`할 일: ${t?.kind ?? '없음'}`); break; }
    const plan = buildReadZip({ subject: '오픈소스SW입문', run, asks: t.asks, materials, processed: p });
    const out = Object.entries(plan.texts).map(([name, text]) => ({ name, blob: new Blob([text]) }));
    for (const pg of plan.pages) {
      const m = materials.find((x) => x.id === pg.materialId)!;
      out.push({ name: pg.path, blob: await canvasBlob(await renderPage(port, m, pg.pdfPage), 'image/jpeg') });
    }
    const zip = await makeZip(out);
    downloadBlob(zip, `오픈소스SW입문_가공_${run}.zip`);
    w.__runs.push({ run, asks: t.asks.map((a) => ({ name: materials.find((m) => m.id === a.materialId)!.name, short: p.materials[a.materialId]!.short, pages: a.pdfPages })), files: out.map((o) => [o.name, o.blob.size]), readme: plan.texts['README.md'], zipBytes: zip.size });
    log(`zip ${run}: ${out.length}개 파일, ${(zip.size / 1e6).toFixed(1)}MB`);
    // 이 zip을 다 받았다고 치고 다음 할 일
    const readPages = { ...(p.readPages ?? {}) };
    for (const a of t.asks) if (a.pdfPages) readPages[a.materialId] = [...(readPages[a.materialId] ?? []), ...a.pdfPages];
    p = { ...p, readPages, readIds: [...p.readIds, ...t.asks.filter((a) => !a.pdfPages).map((a) => a.materialId)] };
  }
  w.__done = true;
};
