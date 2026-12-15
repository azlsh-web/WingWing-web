/**
 * 🎧 미리 만든 소리 목록 — make.mjs가 만든 <열쇠>.ogg 이름에서 앞 16자만 모아 tts/<과목 id>.json으로.
 * 앱(remoteAudio.ts)은 이 목록에 있는 문장만 Storage에 묻는다. 전체 열쇠(글자의 SHA-256)는 목록에 없어 파일 주소를 목록만으로 알 수 없다.
 * node tools/tts-pregen/manifest.mjs <outDir> <과목 id>  →  <outDir>/../<과목 id>.json
 */
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [dir, subjectId] = process.argv.slice(2);
const keys = readdirSync(dir).filter((f) => /^[0-9a-f]{64}\.ogg$/.test(f)).map((f) => f.slice(0, 16));
const out = join(dirname(resolve(dir)), `${subjectId}.json`);
writeFileSync(out, JSON.stringify({ v: 1, keys: [...new Set(keys)].sort() }));
console.log(out, keys.length);
