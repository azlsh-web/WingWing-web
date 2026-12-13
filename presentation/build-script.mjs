// slides.js → SCRIPT.md (읽는 대본 한 벌). 대본은 slides.js 한 곳에서만 고치고 이걸 다시 돌린다.
//   node presentation/build-script.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const window = {};
new Function('window', readFileSync(join(here, 'slides.js'), 'utf8'))(window);
const T = window.TALK;
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const secName = (k) => T.sections.find((x) => x.key === k)?.name ?? '';

let at = 0;
const rows = [];
const parts = [];
let lastSec = '';
T.slides.forEach((s, i) => {
  const screen = s.shots
    ? `시연 ${s.shots.map((x, k) => `${k + 1}) \`${x.shot}\``).join(' → ')} (PC + 폰)${s.login ? ' · 로그인 필요' : ''}`
    : s.kind === 'live' ? `실제 사이트 주소 (${T.site.replace('https://', '')})` : `글 장 (${s.kind})`;
  const chip = s.course ? `\n> 수업: ${s.course}` : '';
  rows.push(`| ${i + 1} | ${mmss(at)} | ${s.dur}초 | ${s.title} | ${s.course ?? ''} | ${screen} |`);
  if (s.sec !== lastSec) { parts.push(`\n## ${secName(s.sec)}\n`); lastSec = s.sec; }
  parts.push(`### ${i + 1}. ${s.title}  ·  ${mmss(at)}–${mmss(at + s.dur)} (${s.dur}초)\n\n> 화면: ${screen}${chip}\n\n${s.script.trim()}\n${T.magic && s.noMagic?.script ? `\n> 🪄 마술봉을 사이트에서 빼면 이 문장으로: ${s.noMagic.script.trim()}\n` : ''}`);
  at += s.dur;
});

const syl = T.slides.map((s) => s.script.replace(/\[[^\]]*\]/g, '')).join('').replace(/[^가-힣A-Za-z0-9]/g, '').length;
const md = `# ${T.title} — 발표 대본

실전웹서비스개발 기말 발표 (2026-12-14) · 이상혁
사이트: ${T.site} · ${T.repos.map(([k, u]) => `${k}: ${u}`).join(' · ')}

- 계획 시간 합계 **${mmss(at)}** (장마다 dur의 합). 대본 글자 수 약 ${syl.toLocaleString()}자 → 보통 속도(초당 5.5자)로 읽으면 약 ${Math.round(syl / 5.5 / 6) / 10}분, 나머지는 화면을 보여 주며 쉬는 시간.
- 한 문장으로 남길 말: **${T.message}**
- \`[→]\` 그 자리에서 →를 눌러 다음 장면으로. \`[실제 사이트]\` 녹화가 안 나오거나 질문에 답할 때만 실제 사이트로 바꾸는 자리. 둘 다 읽지 않는다.
- 질문 · 평가는 디스코드의 발표자 스레드에서 받는다(마무리 장에서 안내).
- 장마다 "수업"은 어느 강의 내용인지다. 강의 페이지별 근거는 \`LECTURES.md\`.
- 이 파일은 \`presentation/slides.js\`에서 만든다. 대본을 고치면 \`node presentation/build-script.mjs\`.

## 시간표

| # | 시작 | 길이 | 장 | 수업 | 화면 |
|---|---|---|---|---|---|
${rows.join('\n')}
${parts.join('\n')}`;
writeFileSync(join(here, 'SCRIPT.md'), md);
console.log(`SCRIPT.md: ${T.slides.length}장, ${mmss(at)}, ${syl}자`);
