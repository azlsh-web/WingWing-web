/**
 * ▶ 이어서 API (server/src/routes/subjects.routes.ts의 /:id/resume) — 사람 · 과목 · 유형마다 고른 값 · 풀던 자리.
 * 이어서만 쓰는 요청이라 공용 services/api.ts의 subjectAPI에 넣지 않고 데이터 통로 옆에 둔다(같은 요청 함수를 쓴다).
 */
import api from '../../services/api';
import type { Id } from '../../types/schema';
import type { QuizResumePatch, QuizResumeRow, ResumeFormat } from '../port';
import { fromRow, fromRows } from './rows';

type Row = Record<string, unknown>;
type Data<T> = { data: T };

export const resumeAPI = {
  list: async (subjectId: Id) => fromRows<QuizResumeRow>((await api.get<Data<Row[]>>(`/api/subjects/${subjectId}/resume`)).data),
  // run: null(다 풀었음)도 보내야 하니 undefined인 칸만 뺀다
  save: async (subjectId: Id, format: ResumeFormat, { pick, run }: QuizResumePatch) =>
    fromRow<QuizResumeRow>((await api.put<Data<Row>>(`/api/subjects/${subjectId}/resume/${format}`, {
      ...(pick !== undefined && { pick }),
      ...(run !== undefined && { run }),
    })).data),
};
