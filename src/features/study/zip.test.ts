import { describe, expect, it } from 'vitest';
import { collectFigures, makeZip, readZip } from './zip';

describe('그림 zip', () => {
  it('만든 zip을 다시 읽으면 이름·내용이 그대로다 (한글 이름 포함)', async () => {
    const png = new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], { type: 'image/png' });
    const zip = await makeZip([{ name: 'fig_1.png', blob: png }, { name: '세포_그림.png', blob: png }]);
    const files = await readZip(zip);
    expect(files.map((f) => f.name)).toEqual(['fig_1.png', '세포_그림.png']);
    expect([...new Uint8Array(await files[0]!.blob.arrayBuffer())]).toEqual([137, 80, 78, 71, 1, 2, 3]);
    const figs = await collectFigures([new File([zip], 'a.zip', { type: 'application/zip' })]);
    expect([...figs.keys()]).toEqual(['fig_1', '세포_그림']);
  });
});
