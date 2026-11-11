import { describe, expect, it } from 'vitest';
import { makeBundle, readResultZip, returnGuide } from './bundle';
import { makeZip, readZipEntries } from './zip';

describe('AI와 주고받는 zip', () => {
  it('보내는 zip: 지시서.md가 맨 앞, 자료는 칸 이름 폴더에', async () => {
    const zip = await makeBundle('지시서 본문', [{ path: '자료/교재/생명과학.pdf', blob: new Blob(['%PDF']) }]);
    const names = (await readZipEntries(zip)).map((e) => e.name);
    expect(names).toEqual(['지시서.md', '자료/교재/생명과학.pdf']);
  });

  it('받은 결과: answer.txt와 figures/ 그림을 읽는다', async () => {
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const zip = await makeZip([
      { name: '결과/answer.txt', blob: new Blob(['===NODE: 1 | 장===']) },
      { name: '결과/figures/fig_1.png', blob: png },
      { name: '결과/메모.txt', blob: new Blob(['다른 글']) },
    ]);
    const r = await readResultZip(zip);
    expect(r.text).toBe('===NODE: 1 | 장===');
    expect([...r.figures.keys()]).toEqual(['fig_1']);
  });

  it('결과 형식 안내는 zip(answer.txt)과 글 답 둘 다 알려 준다', () => {
    const g = returnGuide(true);
    expect(g).toContain('answer.txt');
    expect(g).toContain('figures/fig_번호.png');
    expect(g).toContain('그림/ 폴더');
    expect(g).not.toMatch(/\n\n\n/);
  });
});
