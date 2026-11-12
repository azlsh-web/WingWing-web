/**
 * 실제 Supabase 프로젝트에 붙어 mock과 같은 동작을 하는지 확인한다. 진짜 데이터를 만들고 지우므로 직접 켤 때만 돈다:
 *   SUPABASE_CONTRACT=1 npx vitest run src/data/supabase/contract.test.ts
 */
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { planFromText } from '../../core';
import type { SubjectSnapshot } from '../../types/schema';
import { createSupabasePort } from './index';

// 브라우저 타입만 쓰는 프로젝트라 process는 globalThis에서 꺼낸다
const on = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SUPABASE_CONTRACT === '1';

/** 익명 계정 하나로 포트를 만든다 (앱은 더 이상 익명 로그인을 하지 않는다).
 *  ⚠ 쓰기를 관리자만으로 좁힌 뒤(supabase/migrations/20261112050000_admin_writes.sql)에는 익명 계정이 과목을 못 만든다 */
async function anonPort() {
  const sb = createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string, { auth: { persistSession: false } });
  const { error } = await sb.auth.signInAnonymously();
  if (error) throw error;
  return createSupabasePort(sb);
}

const plan = (text: string, snap: SubjectSnapshot, mode: 'auto' | 'material' | 'lecture' | 'quiz', opts = {}) => {
  const r = planFromText(text, snap, mode, undefined, opts);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.plan;
};

describe.skipIf(!on)('Supabase 계약', () => {
  it('보관함 → 🦴 → 고치기·포스트잇 → 그림 자리 → 문제·풀이 → 🪄 → 덮어쓰기 → 되돌리기 → 남은 못 읽음 → 지우기', async () => {
    const port = await anonPort();
    const me = await port.currentUserId();
    expect(me).toMatch(/[0-9a-f-]{36}/);

    const subject = await port.createSubject({ name: `계약 테스트 ${Date.now()}`, schedule: [{ dayOfWeek: 2, startTime: '10:30', endTime: '11:45' }], exams: [{ name: '중간', examType: 'open-book', scopeNodeIds: [] }] });
    try {
      let snap = await port.getSnapshot(subject.id);
      expect(snap.exams).toHaveLength(1);
      expect(snap.subject.schedule[0]?.dayOfWeek).toBe(2);

      // 학기·과목 정보·순서, 달력(휴강·보강), 녹음 알림
      await port.updateSubject(subject.id, { termYear: 2026, termSeason: 'fall', code: 'BIO111', section: 'X333-3', professor: '교수' });
      await port.reorderSubjects([subject.id]);
      const cancel = await port.saveClassEvent({ subjectId: subject.id, date: '2026-11-12', kind: 'cancel' });
      await port.saveClassEvent({ subjectId: subject.id, date: '2026-11-14', kind: 'extra', startTime: '09:00', endTime: '10:15' });
      const rec = await port.saveLectureSession({ subjectId: subject.id, date: '2026-11-10', liveScratchpad: '', transcriptText: '', recording: 'started' });
      snap = await port.getSnapshot(subject.id);
      expect(snap.subject).toMatchObject({ termYear: 2026, termSeason: 'fall', code: 'BIO111', sortOrder: 0 });
      expect(snap.classEvents.map((e) => e.kind).sort()).toEqual(['cancel', 'extra']);
      expect(snap.classEvents.find((e) => e.kind === 'extra')).toMatchObject({ startTime: '09:00', endTime: '10:15' });
      expect(snap.lectures.find((l) => l.id === rec.id)?.recording).toBe('started');
      await port.deleteClassEvent(cancel.id);
      await port.deleteLectureSession(rec.id);
      expect((await port.getSnapshot(subject.id)).classEvents).toHaveLength(1);

      // 보관함: 쪽별 글자 + 원본, 날짜별 기록
      const mat = await port.createMaterial({ subjectId: subject.id, name: 'note.txt', kind: 'textbook', pageCount: 1, pages: [{ page: 1, text: '본문' }], file: new Blob(['본문'], { type: 'text/plain' }) });
      expect(await port.getMaterialPages(mat.id)).toEqual([{ page: 1, text: '본문' }]);
      expect(await port.getMaterialFileUrl(mat)).toMatch(/^https:/);
      const lec = await port.saveLectureSession({ subjectId: subject.id, date: '2026-11-10', liveScratchpad: '메모', transcriptText: '' });
      await port.saveLectureSession({ id: lec.id, subjectId: subject.id, date: lec.date, liveScratchpad: '메모2', transcriptText: '전사' });

      // 🦴 뼈대: 장·단원·내용·그림 자리·문제
      const job = await port.applyPlan(plan(
        '===NODE: 1 | 장===\n===NODE: 1.1 | 단원===\n[IMAGE_SLOT: fig_1 | 그림 (3p)]\n[BRIDGE]\n설명\n[CONCEPT]\n- ==개념==\n[QUIZ: OX]\nQ: 참인가?\nIMAGE_REF: fig_1\nANSWER: O',
        snap, 'material'));
      snap = await port.getSnapshot(subject.id);
      expect(snap.nodes).toHaveLength(2);
      expect(snap.blocks).toHaveLength(2);
      const unit = snap.nodes.find((n) => n.kind === 'unit')!;
      const concept = snap.blocks.find((b) => b.kind === 'concept')!;
      expect(snap.revisions[concept.id]?.markdown).toBe('- ==개념==');
      expect((await port.listApplyJobs(subject.id))[0]?.id).toBe(job.id);

      // 펜툴 표시(사용자 기록): 넣기 → 읽기 → 지우기
      const mark = await port.addMark({ subjectId: subject.id, blockId: concept.id, quote: '개념', occurrence: 0, style: 'highlight', color: 'yellow' });
      expect((await port.listMarks(subject.id)).map((m) => m.id)).toEqual([mark.id]);
      await port.deleteMarks([mark.id]);
      expect(await port.listMarks(subject.id)).toEqual([]);

      // 그림 자리 채우기
      const slot = snap.assets.find((a) => a.storagePath === '')!;
      expect(slot.caption).toBe('그림 (3p)');
      const filled = await port.fillAsset(slot, new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
      expect(filled.storagePath).toBe(`${subject.id}/${slot.id}`);
      expect(await port.getAssetUrl(filled)).toMatch(/^https:/);

      // 직접 고치기 · 포스트잇 · 제목
      await port.saveRevision({ blockId: concept.id, draft: { markdown: '고침', mediaKeys: [] }, source: 'user-edit', baseRevisionId: concept.currentRevisionId });
      expect((await port.listRevisions(concept.id)).map((r) => r.source)).toEqual(['user-edit', 'skeleton']);
      await port.createPostit(unit.id, { markdown: '포스트잇', mediaKeys: [] });
      await port.renameNode(unit.id, '1.1 바꾼 단원');

      // 풀이·메모
      snap = await port.getSnapshot(subject.id);
      const quiz = snap.quizzes[0]!;
      expect(quiz.coveredNodeIds).toContain(unit.id);
      await port.addAttempt({ quizId: quiz.id, selectedChoice: 1, isCorrect: false, contentHash: quiz.contentHash });
      await port.saveQuizUserState({ quizId: quiz.id, feedbackMemo: '헷갈림' });
      await port.saveQuizUserState({ quizId: quiz.id, bookmarked: true });
      snap = await port.getSnapshot(subject.id);
      expect(snap.attempts).toHaveLength(1);
      expect(snap.quizStates[0]).toMatchObject({ bookmarked: true, feedbackMemo: '헷갈림' });
      expect(snap.blocks.filter((b) => b.kind === 'postit')).toHaveLength(1);
      expect(snap.lectures[0]).toMatchObject({ liveScratchpad: '메모2', transcriptText: '전사' });

      // 🪄 설명 보충: 그날 기록 반영 완료 → 되돌리면 다시 대기
      const magicJob = await port.applyPlan(plan('===NODE: 1.1 | 단원===\n[CONCEPT]\n- ==강조==', snap, 'lecture', { lectureSessionId: lec.id }));
      expect((await port.getSnapshot(subject.id)).lectures[0]?.appliedAt).toBeTruthy();
      await port.undoApplyJob(magicJob.id);
      expect((await port.getSnapshot(subject.id)).lectures[0]?.appliedAt).toBeUndefined();

      // ⚔️ 덮어쓰기: 기존 문제 은퇴 → 되돌리면 복구
      snap = await port.getSnapshot(subject.id);
      const overJob = await port.applyPlan(plan('===NODE: 1.1 | 단원===\n[QUIZ: OX]\nQ: 바뀐 문제\nANSWER: X', snap, 'quiz', { replaceQuizzesIn: [unit.id] }));
      expect(overJob.createdIds.retiredQuizzes).toHaveLength(1);
      await port.undoApplyJob(overJob.id);
      snap = await port.getSnapshot(subject.id);
      expect(snap.quizzes.filter((q) => !q.retired).map((q) => q.question)).toEqual(['참인가?']);

      // 🦴 되돌리기: 기록이 달린 문제는 은퇴로 남고, 그림 자리는 지워진다
      await port.undoApplyJob(job.id);
      snap = await port.getSnapshot(subject.id);
      expect(snap.nodes).toHaveLength(0);
      expect(snap.assets).toHaveLength(0);
      expect(snap.quizzes[0]?.retired).toBe(true);

      // 📋 한 번에: 담긴 강의노트·수업 기록 반영 완료 → 되돌리면 다시 대기
      snap = await port.getSnapshot(subject.id);
      const oneJob = await port.applyPlan(plan('===NODE: 2 | 새 장===\n===NODE: 2.1 | 새 단원===\n[CONCEPT]\n- 내용', snap, 'auto', { materialIds: [mat.id], lectureSessionIds: [lec.id] }));
      snap = await port.getSnapshot(subject.id);
      expect(snap.materials[0]?.appliedAt).toBeTruthy();
      expect(snap.lectures[0]?.appliedAt).toBeTruthy();
      await port.undoApplyJob(oneJob.id);
      snap = await port.getSnapshot(subject.id);
      expect(snap.materials[0]?.appliedAt).toBeUndefined();
      expect(snap.lectures[0]?.appliedAt).toBeUndefined();

      await port.deleteMaterial(mat.id);
      await port.deleteLectureSession(lec.id);

      // 다른 사용자(새 익명 로그인)는 내 과목을 못 읽는다
      const other = await anonPort();
      expect(await other.currentUserId()).not.toBe(me);
      await expect(other.getSnapshot(subject.id)).rejects.toThrow();
      expect(await other.listSubjects()).toHaveLength(0);
    } finally {
      await port.deleteSubject(subject.id);
    }
    expect((await port.listSubjects()).some((s) => s.id === subject.id)).toBe(false);
  }, 90_000);
});
