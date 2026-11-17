// node --test tools/eclass-saver/plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJobs, clean } from './plan.js';

const item = (over) => ({
  term: '2026학년 2학기',
  course: '컴퓨터비젼',
  folders: ['강의노트'],
  title: 'CV-05 Edges.pdf',
  handler: 'resource/x-bb-file',
  kind: '강의자료',
  modified: '2026-11-10T03:00:00.000Z',
  files: [{ key: 'att:1', name: 'CV-05 Edges.pdf', url: 'u1' }],
  links: [],
  ...over,
});

test('학기/과목/종류/eclass 폴더/파일 순서로 저장한다', () => {
  const { jobs } = buildJobs([item()], {});
  assert.equal(jobs[0].path, 'eclass/2026학년 2학기/컴퓨터비젼/강의자료/강의노트/CV-05 Edges.pdf');
});

test('이미 받은 것은 다시 받지 않는다', () => {
  const { jobs } = buildJobs([item()], { 'att:1': 'eclass/x.pdf' });
  assert.equal(jobs.length, 0);
});

test('같은 자리에 새 파일이 오면 수정 날짜를 붙여 따로 둔다', () => {
  const seen = { 'att:1': 'eclass/2026학년 2학기/컴퓨터비젼/강의자료/강의노트/CV-05 Edges.pdf' };
  const { jobs } = buildJobs([item({ files: [{ key: 'att:2', name: 'CV-05 Edges.pdf', url: 'u2' }] })], seen);
  assert.equal(jobs[0].path, 'eclass/2026학년 2학기/컴퓨터비젼/강의자료/강의노트/CV-05 Edges (11-10 수정).pdf');
});

test('문서 항목은 제목 폴더로 묶고 ultraDocumentBody는 폴더로 만들지 않는다', () => {
  const doc = buildJobs([item({ handler: 'resource/x-bb-document', title: '1주차 자료' })], {}).jobs[0];
  assert.equal(doc.path, 'eclass/2026학년 2학기/컴퓨터비젼/강의자료/강의노트/1주차 자료/CV-05 Edges.pdf');
  const body = buildJobs([item({ handler: 'resource/x-bb-document', title: 'ultraDocumentBody' })], {}).jobs[0];
  assert.equal(body.path, 'eclass/2026학년 2학기/컴퓨터비젼/강의자료/강의노트/CV-05 Edges.pdf');
});

test('Windows가 거부하는 글자를 바꾼다', () => {
  assert.equal(clean('과제 (12/9 23:59)? '), '과제 (12_9 23_59)_');
  assert.equal(clean('con'), '_con');
  assert.equal(clean('끝점...'), '끝점');
});

test('링크는 과목마다 링크.txt 하나로 모은다', () => {
  const { linkFiles } = buildJobs(
    [item({ kind: '링크', files: [], title: 'AI 타임즈', links: [{ title: 'AI 타임즈', url: 'https://a' }] })],
    {},
  );
  assert.equal(linkFiles[0].path, 'eclass/2026학년 2학기/컴퓨터비젼/링크.txt');
  assert.equal(linkFiles[0].text, '강의노트\n  AI 타임즈\n  https://a\n');
});
