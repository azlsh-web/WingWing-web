/**
 * DataPort의 Express API 구현 (D1 1단계).
 * - 열람(과목 목록·스냅숏·그림/원본 주소)과 자기 기록(풀이·메모·펜)은 Express API로 간다.
 * - 관리자 쓰기(과목 만들기·🪄 반영·편집…)는 2단계에서 API로 옮긴다. 그때까지는 관리자만 기존 Supabase 포트로 직접 쓴다.
 *   열람자가 부르면 서버까지 가지 않고 바로 막는다 (서버·RLS도 어차피 막는다).
 */
import type { Role } from '../../types/auth';
import type { Asset, Id, QuizAttempt, QuizUserState, Subject, TextMark } from '../../types/schema';
import type { DataPort } from '../port';
import { snapshotFromRaw } from '../supabase';
import type { Api } from './api';

const URL_TTL_MS = 55 * 60 * 1000; // 서버 서명 URL은 1시간 → 조금 일찍 새로 받는다

export const READ_ONLY_MESSAGE = '열람 계정은 내용을 고칠 수 없어요. 풀이·펜 표시만 저장돼요.';

/** API로 옮긴 메서드 (나머지는 관리자 전용 → base) */
type ApiMethods =
  | 'currentUserId'
  | 'listSubjects'
  | 'getSnapshot'
  | 'getAssetUrl'
  | 'getMaterialFileUrl'
  | 'listMarks'
  | 'addMark'
  | 'deleteMarks'
  | 'addAttempt'
  | 'saveQuizUserState';

export function createHttpPort(opts: { api: Api; base: DataPort; role: () => Role | null }): DataPort {
  const { api, base, role } = opts;
  const urlCache = new Map<string, { url: string; at: number }>();

  async function signed(subjectId: Id, path: string, download?: string): Promise<string> {
    const key = `${path}|${download ?? ''}`;
    const hit = urlCache.get(key);
    if (hit && Date.now() - hit.at < URL_TTL_MS) return hit.url;
    const url = await api.signedUrl(subjectId, path, download).catch(() => '');
    if (url) urlCache.set(key, { url, at: Date.now() });
    return url;
  }

  const viaApi: Pick<DataPort, ApiMethods> = {
    currentUserId: () => base.currentUserId(),
    listSubjects: () => api.listSubjects<Subject>(),
    getSnapshot: async (subjectId) => snapshotFromRaw(await api.snapshot(subjectId)),
    async getAssetUrl(asset: Asset) {
      if (!asset.storagePath) return '';
      if (asset.storagePath.startsWith('data:')) return asset.storagePath;
      return signed(asset.subjectId, asset.storagePath);
    },
    async getMaterialFileUrl(material, part = 0) {
      if (!material.storagePath) return '';
      const path = material.fileParts?.length ? `${material.storagePath}.${part + 1}` : material.storagePath;
      return signed(material.subjectId, path, material.name);
    },
    listMarks: (subjectId) => api.listMarks<TextMark>(subjectId),
    addMark: (input) => api.addMark<TextMark>(input.subjectId, input),
    deleteMarks: async (ids) => {
      if (ids.length) await api.deleteMarks(ids);
    },
    addAttempt: (input) => api.addAttempt<QuizAttempt>(input),
    saveQuizUserState: ({ quizId, ...rest }) => api.saveQuizState<QuizUserState>(quizId, rest),
  };

  // 관리자 전용: 열람자면 바로 막고, 관리자면 기존 포트로 (2단계에서 API로 옮긴다)
  const adminOnly: Record<string, unknown> = {};
  for (const key of METHODS) {
    const fn = base[key] as (...a: unknown[]) => Promise<unknown>;
    adminOnly[key] = (...args: unknown[]) => (role() === 'admin' ? fn.apply(base, args) : Promise.reject(new Error(READ_ONLY_MESSAGE)));
  }

  return { ...(adminOnly as unknown as DataPort), ...viaApi };
}

/** DataPort의 모든 메서드 이름 — 빠지면 tsc가 잡는다 */
const METHOD_MAP: Record<keyof DataPort, true> = {
  currentUserId: true, listSubjects: true, createSubject: true, updateSubject: true, deleteSubject: true, saveExam: true, deleteExam: true,
  reorderSubjects: true, saveClassEvent: true, deleteClassEvent: true, getSnapshot: true, renameNode: true, deleteNode: true,
  saveRevision: true, listRevisions: true, createPostit: true, deleteBlock: true, createMaterial: true, getMaterialPages: true,
  deleteMaterial: true, getMaterialFileUrl: true, uploadAsset: true, fillAsset: true, getAssetUrl: true, listMarks: true, addMark: true,
  deleteMarks: true, retireQuiz: true, addAttempt: true, saveQuizUserState: true, saveLectureSession: true, deleteLectureSession: true,
  applyPlan: true, undoApplyJob: true, listApplyJobs: true,
};
const METHODS = Object.keys(METHOD_MAP) as (keyof DataPort)[];
