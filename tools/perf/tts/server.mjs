/**
 * 목소리 실험용 로컬 서버: 앱의 supertonic.ts를 그대로(타입만 벗겨) 주고, onnxruntime-web과 모델 파일을 건넨다.
 * ?isolated=1 로 연 페이지에는 COOP/COEP를 붙여 여러 줄(wasm 스레드)을 잴 수 있게 한다. 127.0.0.1에만 연다.
 */
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..', '..');
const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json' };

export function serve(models) {
  const roots = { ort: join(repo, 'node_modules', 'onnxruntime-web', 'dist'), ...models };
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const isolated = url.searchParams.has('isolated') || String(req.headers.referer ?? '').includes('isolated');
    const head = (type) => ({ 'Content-Type': type, 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'same-origin', ...(isolated || url.pathname.startsWith('/ort/') ? { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } : {}) });
    if (url.pathname === '/') { res.writeHead(200, head(TYPES['.html'])); res.end(readFileSync(join(here, 'bench.html'))); return; }
    if (url.pathname === '/code/supertonic.js') {
      res.writeHead(200, head('text/javascript'));
      res.end(stripTypeScriptTypes(readFileSync(join(repo, 'src/features/subject/notes/tts/supertonic.ts'), 'utf8')));
      return;
    }
    const [, root, ...rest] = url.pathname.split('/');
    const dir = roots[root];
    const rel = normalize(rest.join('/'));
    if (!dir || rel.startsWith('..')) { res.writeHead(404); res.end(); return; }
    try {
      const file = join(dir, rel);
      const size = statSync(file).size;
      res.writeHead(200, { ...head(TYPES[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream'), 'Content-Length': size });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}
