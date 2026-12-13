/**
 * 👁 이 사람으로 보기 (관리자): 그 사람이 보는 화면을 읽기 전용으로 그린다.
 * 기본 통로를 감싸서 — 스냅숏(그 사람의 풀이·별표·만든 문제)·펜·포스트잇은 관리자 API로 그 사람 것을 읽고,
 * 과목 목록은 그 사람에게 보이는 것(공개 과목)만, 쓰기는 모두 막는다. 중첩 DataProvider로 끼운다(App).
 */
import { adminAPI } from '../../services/api';
import type { Id, Subject, TextEdit, TextMark, UserNote } from '../../types/schema';
import type { DataPort } from '../port';
import { fromRows } from './rows';
import { snapshotFromRaw } from './snapshot';

export const VIEW_ONLY_MESSAGE = '보기 전용이에요. 다른 사람의 화면을 보는 중이라 바꿀 수 없어요.';

/** 고칠 수 없는 읽기 함수만 그대로 둔다 */
const READS = new Set<keyof DataPort>(['listPresence', 'listPublicSubjects', 'getAssetUrl', 'getNoteImageUrl', 'getMaterialFileUrl', 'getMaterialPages', 'listApplyJobs', 'keptOnReapply', 'listQuizRequests', 'listQuizReports', 'getBilling']);

export function viewAsPort(base: DataPort, who: { id: Id }): DataPort {
  const getSnapshot = async (subjectId: Id) => snapshotFromRaw(await adminAPI.snapshotAs(who.id, subjectId));
  const own: Partial<DataPort> = {
    currentUserId: async () => who.id,
    listSubjects: async () => (await base.listSubjects()).filter((s) => (s as Subject & { published?: boolean }).published === true),
    getSnapshot,
    // 나눠 받기도 그 사람 것으로 — 본문까지 한 번에 온 것을 그대로 쓴다 (DataProvider)
    getStudySnapshot: getSnapshot,
    getQuizBodies: async (subjectId) => (await getSnapshot(subjectId)).quizzes,
    // 수업 기록은 주인 것이라 비운다 (관리자 것이 섞이지 않게)
    listSubjectCalendars: async () => (await base.listSubjectCalendars())
      .filter((c) => (c.subject as Subject & { published?: boolean }).published === true)
      .map((c) => ({ ...c, lectures: [] })),
    listMarks: async (subjectId) => fromRows<TextMark>(await adminAPI.recordsAs('marks', who.id, subjectId)),
    listNotes: async (subjectId) => fromRows<UserNote>(await adminAPI.recordsAs('notes', who.id, subjectId)),
    listTextEdits: async (subjectId) => fromRows<TextEdit>(await adminAPI.recordsAs('edits', who.id, subjectId)),
    reportPresence: () => {}, // 관리자의 접속을 그 사람 것으로 적지 않는다
  };
  return new Proxy(base, {
    get(target, key: string) {
      if (key in own) return own[key as keyof DataPort];
      const value = target[key as keyof DataPort];
      if (typeof value !== 'function' || READS.has(key as keyof DataPort)) return value;
      return () => Promise.reject(new Error(VIEW_ONLY_MESSAGE));
    },
  });
}
