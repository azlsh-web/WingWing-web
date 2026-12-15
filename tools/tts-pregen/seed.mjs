/**
 * 사이트 데이터(supabase db query 결과)를 로컬 앱(bio 모드)의 목 DB "생명과학 NEW" 자리에 넣는다 — lines.mjs · check.mjs가 같이 쓴다.
 */
import { readFileSync } from 'node:fs';

export const NEW_ID = '00000000-0000-4000-8000-100000000003'; // mockPort의 "생명과학 NEW" 자리
const DOT = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const rows = (f) => { const t = readFileSync(f, 'utf8'); return JSON.parse(t.slice(t.indexOf('{'))).rows; };

function load(nodesFile, blocksFile, assetsFile) {
  const nodes = rows(nodesFile).map((n) => ({ id: n.id, subjectId: NEW_ID, parentId: n.parent_id, position: n.position, kind: n.kind, label: n.label }));
  const blocks = [], revisions = [];
  for (const b of rows(blocksFile)) {
    blocks.push({ id: b.id, nodeId: b.node_id, kind: b.kind, position: b.position, currentRevisionId: b.current_revision_id,
      ...(b.anchor_block_id ? { anchorBlockId: b.anchor_block_id } : {}), ...(b.note ? { note: b.note } : {}), ...(b.item_key ? { itemKey: b.item_key } : {}) });
    revisions.push({ id: b.current_revision_id, blockId: b.id, markdown: b.markdown, mediaKeys: b.media_keys ?? [], source: b.source, createdAt: '' });
  }
  // 그림: 사이트에 파일이 있는 자리는 1px 그림으로 — 화면 모양(글자 없음)이 사이트와 같게. 빈 자리는 사이트처럼 "[그림 없음]"
  const assets = rows(assetsFile).map((a) => ({ id: a.id, subjectId: NEW_ID, key: a.key, storagePath: a.filled ? DOT : '' }));
  return { nodes, blocks, revisions, assets };
}

/** 목 DB를 씨앗(seed.ts)으로 새로 만들고 생명과학 NEW 자리에 사이트 데이터를 넣는다 (목 DB는 처음 쓸 때까지 저장되지 않아 기다릴 것이 없다) */
export async function seed(page, origin, nodesFile, blocksFile, assetsFile) {
  const data = load(nodesFile, blocksFile, assetsFile);
  await page.goto(origin);
  await page.evaluate(async ({ NEW_ID, nodes, blocks, revisions, assets }) => {
    const { indexedDbStore } = await import('/src/data/mock/mockPort.ts');
    const { createSeed } = await import('/src/data/mock/seed.ts');
    const db = { version: 1, ...createSeed(), jobs: [] };
    db.subjects.unshift({ ...db.subjects[0], id: NEW_ID, name: '생명과학 NEW' });
    db.nodes.push(...nodes);
    db.blocks.push(...blocks);
    db.revisions.push(...revisions);
    db.assets = (db.assets ?? []).concat(assets);
    await indexedDbStore.set('wingwing:mock:v1', db);
    localStorage.setItem('wingwing:show-notes', '1'); // 펫쌤 켬 — 설명이 화면에 있어야 읽는다
  }, { NEW_ID, ...data });
}
