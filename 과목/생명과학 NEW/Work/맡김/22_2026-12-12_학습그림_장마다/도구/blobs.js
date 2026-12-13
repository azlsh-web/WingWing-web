(async () => {
  const SRC = __SRC__;   // null이면 목록만, 아니면 그 src 그림을 꺼낸다 (순서 번호는 스크롤 뒤 바뀌어서 못 씀)
  const rs = [...document.querySelectorAll('model-response')];
  if (SRC === null) {
    for (const im of document.querySelectorAll('model-response img')) { im.scrollIntoView({ block: 'center' }); await new Promise(x => setTimeout(x, 120)); }
    for (let i = 0; i < 30; i++) {
      const pending = [...document.querySelectorAll('model-response img')].filter(im => im.src.startsWith('blob:') && !im.naturalWidth);
      if (!pending.length) break;
      pending.forEach(im => im.scrollIntoView({ block: 'center' }));
      await new Promise(x => setTimeout(x, 500));
    }
  }
  const re = /\bi\d+-[a-z]\d+-\d+\b/g; const re1 = /\bi\d+-[a-z]\d+-\d+\b/; const items = [];
  // 답마다 글 속 이름과 그림을 나온 순서대로 적는다
  const seqs = rs.map(r => {
    const seq = []; const w = document.createTreeWalker(r, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) { for (const m of n.textContent.match(re) || []) seq.push({ n: m }); }
      else if (n.tagName === 'IMG' && /^blob:|googleusercontent\.com\/(gg|rd-gg)\//.test(n.src) && !/gstatic/.test(n.src)) seq.push({ el: n });
    }
    return seq;
  });
  const uniq = a => a.filter((x, i) => a.indexOf(x) === i);
  seqs.forEach((seq, k) => {
    let last = null; const unnamed = []; let firstUn = -1;
    seq.forEach((t, j) => {
      if (t.n) { last = t.n; return; }
      // 그림 설명(alt)에 이름이 있으면 그게 실제로 그린 그림이다
      const a = (t.el.alt || '').match(re1);
      const it = { k, name: a ? a[0] : last, el: t.el }; items.push(it);
      if (!it.name) { unnamed.push(it); if (firstUn < 0) firstUn = j; }
    });
    if (!unnamed.length) return;
    // 그림을 먼저 몰아 보이고 이름을 뒤에(또는 다음 답에) 적은 경우: 개수가 같을 때만 순서대로 짝짓는다
    let after = uniq(seq.slice(firstUn).filter(t => t.n).map(t => t.n));
    const nx = seqs[k + 1];
    if (!after.length && nx && !nx.some(t => t.el)) after = uniq(nx.filter(t => t.n).map(t => t.n));
    if (after.length === unnamed.length) unnamed.forEach((it, i) => { it.name = after[i]; });
  });
  if (SRC === null) return JSON.stringify(items.map((x, i) => ({ i, k: x.k, name: x.name, w: x.el.naturalWidth, blob: x.el.src.startsWith('blob:'), src: x.el.src })));
  const it = items.find(x => x.el.src === SRC);
  if (!it) return JSON.stringify({ err: 'src 없음' });
  const img = it.el;
  if (!img.complete || !img.naturalWidth) { img.scrollIntoView({ block: 'center' }); await img.decode(); }
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  const u = c.toDataURL('image/png');
  return JSON.stringify({ name: it.name, w: c.width, h: c.height, b64: u.slice(u.indexOf(',') + 1) });
})()
