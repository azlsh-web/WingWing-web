/**
 * 보관함 파일 처리 대기열 — 창(마술봉)을 닫아도 글자 추출·저장이 계속된다.
 * 화면 트리와 상관없이 모듈 안에서 돌고, 화면은 useUploads()로 진행 상황만 구독한다.
 * 브라우저 탭을 닫거나 새로고침하면 멈추므로 그때는 경고를 띄운다.
 */
import { useSyncExternalStore } from 'react';
import type { DataPort } from '../../../data/port';
import type { Id, MaterialKind } from '../../../types/schema';
import { extractFile } from './extract';
import { splitPdf, type PdfPart } from './pdfsplit';

export type UploadJob = {
  id: string;
  subjectId: Id;
  name: string;
  kind: MaterialKind;
  status: 'waiting' | 'reading' | 'splitting' | 'saving' | 'done' | 'error';
  page?: number;
  total?: number;
  note?: string; // "원본이 커서 글자만 저장" 같은 안내
  error?: string;
};

let jobs: UploadJob[] = [];
const listeners = new Set<() => void>();
let queue: Promise<void> = Promise.resolve();

function set(id: string, patch: Partial<UploadJob>) {
  jobs = jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));
  listeners.forEach((l) => l());
  guardUnload();
}

function guardUnload() {
  const busy = jobs.some((j) => j.status === 'waiting' || j.status === 'reading' || j.status === 'splitting' || j.status === 'saving');
  window.onbeforeunload = busy ? () => '파일을 아직 읽는 중이에요. 나가면 멈춰요.' : null;
}

/** 원본 파일 하나 보관 상한 (Supabase 무료 플랜 50MB) — 넘는 PDF는 쪽 범위 조각으로 나눠 저장 */
const MAX_ORIGINAL = 45 * 1024 * 1024;

/** 파일들을 대기열에 넣는다. 하나씩 차례로 글자를 뽑아 저장하고, 끝날 때마다 화면을 새로 고친다 */
export function enqueueMaterials(port: DataPort, refresh: (subjectId: Id) => Promise<unknown>, subjectId: Id, kind: MaterialKind, files: File[]) {
  for (const file of files) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    jobs = [...jobs, { id, subjectId, name: file.name, kind, status: 'waiting' }];
    listeners.forEach((l) => l());
    queue = queue.then(async () => {
      try {
        set(id, { status: 'reading', page: 0 });
        const { pageCount, pages } = await extractFile(file, (page, total) => set(id, { page, total }));
        const mb = Math.round(file.size / 1024 / 1024);
        let parts: PdfPart[] | undefined;
        let note: string | undefined;
        if (file.size > MAX_ORIGINAL) {
          if (/\.pdf$/i.test(file.name)) {
            set(id, { status: 'splitting', page: 0, total: pageCount });
            try { parts = await splitPdf(file, undefined, (page, total) => set(id, { page, total })); note = `원본이 ${mb}MB라 ${parts.length}조각으로 나눠 저장했어요`; }
            catch { note = `원본(${mb}MB)을 나누지 못해 글자만 저장했어요`; }
          } else note = `원본이 ${mb}MB라 글자만 저장했어요`;
        }
        set(id, { status: 'saving' });
        await port.createMaterial({ subjectId, name: file.name, kind, pageCount, pages, ...(parts ? { parts } : file.size <= MAX_ORIGINAL ? { file } : {}) });
        await refresh(subjectId);
        set(id, { status: 'done', note });
      } catch (e) {
        set(id, { status: 'error', error: e instanceof Error ? e.message : '넣지 못했어요' });
      }
    });
  }
  guardUnload();
}

export function dismissUpload(id: string) {
  jobs = jobs.filter((j) => j.id !== id);
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
const snapshot = () => jobs;

/** 이 과목의 처리 중·끝난 작업 */
export function useUploads(subjectId: Id): UploadJob[] {
  const all = useSyncExternalStore(subscribe, snapshot);
  return all.filter((j) => j.subjectId === subjectId);
}
