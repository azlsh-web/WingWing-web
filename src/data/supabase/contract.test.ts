/**
 * 실제 Supabase 프로젝트에 붙어 mock과 같은 동작을 하는지 확인한다. 진짜 데이터를 만들고 지우므로 직접 켤 때만 돈다:
 *   SUPABASE_CONTRACT=1 npx vitest run src/data/supabase/contract.test.ts
 */
import { describe, expect, it } from 'vitest';
import { buildPrompt, planApply, planFromText } from '../../core';
import type { AppendQuizzesPayload, UpsertSkeletonPayload } from '../../types/schema';
import { PROTOCOL } from '../../types/schema';
import { createSupabasePort } from './index';

// 브라우저 타입만 쓰는 프로젝트라 process는 globalThis에서 꺼낸다
const on = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SUPABASE_CONTRACT === '1';

describe.skipIf(!on)('Supabase 계약', () => {
  it('만들기 → 반영 → 고치기 → 풀기 → 되돌리기 → 남은 못 읽음 → 지우기', async () => {
    const port = createSupabasePort();
    const me = await port.currentUserId();
    expect(me).toMatch(/[0-9a-f-]{36}/);

    const subject = await port.createSubject({ name: `계약 테스트 ${Date.now()}`, schedule: [{ dayOfWeek: 2, startTime: '10:30', endTime: '11:45' }], exams: [{ name: '중간', examType: 'open-book', scopeNodeIds: [] }] });
    try {
      let snap = await port.getSnapshot(subject.id);
      expect(snap.exams).toHaveLength(1);
      expect(snap.subject.schedule[0]?.dayOfWeek).toBe(2);

      // 뼈대 반영
      const sk = buildPrompt({ subjectId: subject.id, action: 'UPSERT_SKELETON', material: { name: 't.pdf', pageCount: 1 } }, snap);
      await port.savePromptRequest(sk.request);
      expect((await port.getPromptRequest(sk.request.requestId))?.action).toBe('UPSERT_SKELETON');
      const skeleton: UpsertSkeletonPayload = {
        protocol: PROTOCOL, requestId: sk.request.requestId, action: 'UPSERT_SKELETON',
        addNodes: [
          { tempId: 'new_1', parentRef: null, kind: 'chapter', label: '1장', oneLineSummary: '장' },
          { tempId: 'new_2', parentRef: 'new_1', kind: 'unit', label: '1.1 단원', oneLineSummary: '단원' },
        ],
        boxes: [{ nodeRef: 'new_2', bridge: { markdown: '설명', mediaKeys: [] }, concept: { markdown: '- ==개념==', mediaKeys: [] } }],
      };
      const job = await port.applyPlan(planApply(skeleton, sk.request, snap));
      snap = await port.getSnapshot(subject.id);
      expect(snap.nodes).toHaveLength(2);
      expect(snap.blocks).toHaveLength(2);
      const unit = snap.nodes.find((n) => n.kind === 'unit')!;
      const concept = snap.blocks.find((b) => b.kind === 'concept')!;
      expect(snap.revisions[concept.id]?.markdown).toBe('- ==개념==');
      expect((await port.listApplyJobs(subject.id))[0]?.id).toBe(job.id);

      // 직접 고치기 · 포스트잇 · 제목
      await port.saveRevision({ blockId: concept.id, draft: { markdown: '고침', mediaKeys: [] }, source: 'user-edit', baseRevisionId: concept.currentRevisionId });
      expect((await port.listRevisions(concept.id)).map((r) => r.source)).toEqual(['user-edit', 'skeleton']);
      await port.createPostit(unit.id, { markdown: '포스트잇', mediaKeys: [] });
      await port.renameNode(unit.id, '1.1 바꾼 단원');

      // 문제 반영 → 풀기 → 메모
      snap = await port.getSnapshot(subject.id);
      const qp = buildPrompt({ subjectId: subject.id, action: 'APPEND_QUIZZES', quizFormat: 'ox' }, snap);
      await port.savePromptRequest(qp.request);
      const quizzes: AppendQuizzesPayload = {
        protocol: PROTOCOL, requestId: qp.request.requestId, action: 'APPEND_QUIZZES',
        items: [{ nodeId: unit.id, quizzes: [{ format: 'ox', source: 'ai', question: '참인가?', choices: [{ text: 'O', explanation: '맞다' }, { text: 'X', explanation: '틀리다' }], answerIndex: 0 }] }],
      };
      const quizJob = await port.applyPlan(planApply(quizzes, qp.request, snap));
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
      expect(snap.nodes.find((n) => n.id === unit.id)?.label).toBe('1.1 바꾼 단원');

      // 되돌리기: 기록이 달린 문제는 은퇴로 남는다
      await port.undoApplyJob(quizJob.id);
      snap = await port.getSnapshot(subject.id);
      expect(snap.quizzes[0]?.retired).toBe(true);

      // 수업 기록
      const lec = await port.saveLectureSession({ subjectId: subject.id, date: '2026-11-10', liveScratchpad: '메모', transcriptText: '' });
      await port.saveLectureSession({ id: lec.id, subjectId: subject.id, date: lec.date, liveScratchpad: '메모2', transcriptText: '전사' });
      snap = await port.getSnapshot(subject.id);
      expect(snap.lectures[0]).toMatchObject({ liveScratchpad: '메모2', transcriptText: '전사' });

      // 구분자 텍스트 반영 → 빈 그림 자리 → 캡처 채우기 → 되돌리기
      snap = await port.getSnapshot(subject.id);
      const text = `===NODE: 2 | 새 장===\n===NODE: 2.1 | 새 단원===\n[IMAGE_SLOT: fig_1 | 그림 (3p)]\n[BRIDGE]\n설명\n[CONCEPT]\n- 개념\n[QUIZ: OX]\nQ: 참?\nIMAGE_REF: fig_1\nANSWER: O`;
      const tp = planFromText(text, snap, 'material');
      if (!tp.ok) throw new Error(JSON.stringify(tp.errors));
      const textJob = await port.applyPlan(tp.plan);
      snap = await port.getSnapshot(subject.id);
      const slot = snap.assets.find((a) => a.storagePath === '')!;
      expect(slot.caption).toBe('그림 (3p)');
      const filled = await port.fillAsset(slot, new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
      expect(filled.storagePath).toBe(`${subject.id}/${slot.id}`);
      expect(await port.getAssetUrl(filled)).toMatch(/^https:/);
      await port.undoApplyJob(textJob.id);
      snap = await port.getSnapshot(subject.id);
      expect(snap.assets).toHaveLength(0);

      // 자료 보관함: 쪽별 글자 + 원본 파일
      const mat = await port.createMaterial({ subjectId: subject.id, name: 'note.txt', kind: 'textbook', pageCount: 1, pages: [{ page: 1, text: '본문' }], file: new Blob(['본문'], { type: 'text/plain' }) });
      expect(mat.pages).toEqual([{ page: 1, text: '본문' }]);
      expect(await port.getMaterialFileUrl(mat)).toMatch(/^https:/);

      // 🪄 마술봉: 날짜 기록 반영 완료 → 되돌리면 다시 대기
      snap = await port.getSnapshot(subject.id);
      const base = planFromText('===NODE: 2 | 장===\n===NODE: 2.1 | 새 단원===\n[CONCEPT]\n- 개념', snap, 'material');
      if (!base.ok) throw new Error(JSON.stringify(base.errors));
      await port.applyPlan(base.plan);
      snap = await port.getSnapshot(subject.id);
      const magic = planFromText('===NODE: 2.1 | 새 단원===\n[CONCEPT]\n- ==강조==', snap, 'lecture', undefined, { lectureSessionId: lec.id });
      if (!magic.ok) throw new Error(JSON.stringify(magic.errors));
      const magicJob = await port.applyPlan(magic.plan);
      expect((await port.getSnapshot(subject.id)).lectures[0]?.appliedAt).toBeTruthy();
      await port.undoApplyJob(magicJob.id);
      expect((await port.getSnapshot(subject.id)).lectures[0]?.appliedAt).toBeUndefined();

      // ⚔️ 덮어쓰기: 기존 문제 은퇴 → 되돌리면 복구
      snap = await port.getSnapshot(subject.id);
      const unit21 = snap.nodes.find((n) => n.label.startsWith('2.1'))!;
      const q1 = planFromText('===NODE: 2.1 | 새 단원===\n[QUIZ: OX]\nQ: 첫 문제\nANSWER: O', snap, 'quiz');
      if (!q1.ok) throw new Error(JSON.stringify(q1.errors));
      await port.applyPlan(q1.plan);
      snap = await port.getSnapshot(subject.id);
      const q2 = planFromText('===NODE: 2.1 | 새 단원===\n[QUIZ: OX]\nQ: 바뀐 문제\nANSWER: X', snap, 'quiz', undefined, { replaceQuizzesIn: [unit21.id] });
      if (!q2.ok) throw new Error(JSON.stringify(q2.errors));
      const overJob = await port.applyPlan(q2.plan);
      expect(overJob.createdIds.retiredQuizzes).toHaveLength(1);
      await port.undoApplyJob(overJob.id);
      snap = await port.getSnapshot(subject.id);
      expect(snap.quizzes.filter((q) => q.nodeId === unit21.id && !q.retired).map((q) => q.question)).toEqual(['첫 문제']);
      await port.deleteMaterial(mat.id);
      await port.deleteLectureSession(lec.id);

      // 다른 사용자(새 익명 로그인)는 내 과목을 못 읽는다
      const other = createSupabasePort();
      expect(await other.currentUserId()).not.toBe(me);
      await expect(other.getSnapshot(subject.id)).rejects.toThrow();
      expect(await other.listSubjects()).toHaveLength(0);
    } finally {
      await port.deleteSubject(subject.id);
    }
    expect((await port.listSubjects()).some((s) => s.id === subject.id)).toBe(false);
  }, 60_000);
});
