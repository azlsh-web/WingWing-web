import { z } from 'zod';
import { checkUpload, readResult } from '../../../core';
import { figureFileName, makeZip, readZipEntries } from '../magic/zip';
import type { OfflineResult } from './OfflineMake';
import { OFFLINE_PETS } from './offlineGeneration';

const manifestSchema = z.object({
  format: z.literal('wingwing/offline/1'),
  chapter: z.string().regex(/^\d+장$/),
  title: z.string().trim().min(1),
  figures: z.array(z.object({
    key: z.string().regex(/^offline-\d+-\d+$/),
    number: z.string().regex(/^\d+\.\d+$/),
    name: z.string().min(1),
    path: z.string().regex(/^그림\/offline-\d+-\d+\.(?:png|jpg|webp|gif)$/),
  })),
});

const RESULTS = ['뼈대.md', ...Object.values(OFFLINE_PETS), '문제.md'];
const MANIFEST = '로컬생성.json';
const NOTES = '원본/강의노트.md';

export function packOfflineDraft(result: OfflineResult, subject: string) {
  const { draft, sources } = result;
  const figures = sources.figures.filter((figure) => draft.figures.some((used) => used.key === figure.key))
    .map(({ key, file, number, name }) => {
      const type = checkUpload(file, 'image');
      return { key, number, name, file, path: `그림/${figureFileName(key, new Blob([], { type }))}` };
    });
  const manifest = { format: 'wingwing/offline/1', chapter: draft.chapter, title: draft.title, figures: figures.map(({ key, number, name, path }) => ({ key, number, name, path })) };
  return makeZip([
    ...Object.entries(draft.files).map(([name, text]) => ({ name: `${draft.chapter}/${name}`, blob: new Blob([text]) })),
    ...figures.map(({ path, file }) => ({ name: path, blob: file })),
    { name: MANIFEST, blob: new Blob([JSON.stringify(manifest, null, 2)]) },
    { name: NOTES, blob: new Blob([sources.notes]) },
    { name: '검사.json', blob: new Blob([JSON.stringify({ 과목: subject, 장: draft.chapter, ...draft.report }, null, 2)]) },
  ]);
}

export async function openOfflineDraft(file: File): Promise<OfflineResult> {
  if (!/\.zip$/i.test(file.name) || file.size > 45 * 1024 * 1024) throw new Error('45MB 이하의 로컬 생성 ZIP을 골라 주세요.');
  const contents = await readZipEntries(file);
  const entries = new Map(contents.map(({ name, blob }) => [name, blob]));
  if (entries.size !== contents.length) throw new Error('ZIP 안에 같은 이름의 파일이 있어요.');
  async function getText(name: string): Promise<string> {
    const blob = entries.get(name);
    if (!blob) throw new Error(`ZIP에 ${name} 파일이 없어요.`);
    return blob.text();
  }
  const manifest = manifestSchema.safeParse(JSON.parse(await getText(MANIFEST)));
  if (!manifest.success) throw new Error('WingWing 로컬 생성 ZIP의 정보가 올바르지 않아요.');
  const { chapter, title, figures } = manifest.data;
  const filePaths = await Promise.all(RESULTS.map(async (name) => [ name, await getText(`${chapter}/${name}`) ] as const));
  const files = Object.fromEntries(filePaths);
  const notes = await getText(NOTES);
  if (!notes.trim()) throw new Error('ZIP의 원본 강의노트가 비어 있어요.');
  checkUpload(entries.get(NOTES)!, 'material', '강의노트.md');
  if (new Set(figures.map((f) => f.key)).size !== figures.length) throw new Error('ZIP의 그림 키가 겹쳐요.');
  const sources = figures.map(({ key, number, name, path }) => {
    const image = entries.get(path);
    if (!image) throw new Error(`ZIP에서 그림 ${number}을 찾지 못했어요.`);
    const type = checkUpload(image, 'image', path);
    return { key, number, name, file: new File([image], path.split('/').at(-1)!, { type }) };
  });
  const pets = { ttak: files[OFFLINE_PETS.ttak], dajeong: files[OFFLINE_PETS.dajeong], yaya: files[OFFLINE_PETS.yaya] };
  const { parsed, report } = readResult({ skeleton: files['뼈대.md']!, pets, quizzes: files['문제.md'] }, {
    materials: { 노트: { from: 1, through: 1 } }, figures: figures.map((f) => f.key), lectureDates: [],
  });
  if (parsed.chapters.length !== 1 || !parsed.chapters[0]!.label.startsWith(`${chapter} `) || parsed.chapters[0]!.label !== title) {
    throw new Error('ZIP의 장 제목과 목차가 일치하지 않아요.');
  }
  return { draft: { chapter, title, files, report, figures }, sources: { notes, noteName: '강의노트.md', evidence: [], figures: sources } };
}
