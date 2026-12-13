/**
 * 생명과학 두 과목의 get_snapshot(학생이 과목을 열 때 받는 것) 시간과 크기를 잰다. 읽기만 한다.
 * node --env-file=… server/node_modules/tsx/dist/cli.mjs tools/workflow/ww3_snaptime.ts [횟수]
 */
import { getSupabase } from '../../server/src/config/supabase';
import { runAs } from '../../server/src/services/content.service';
import { profileResponse } from '../../server/src/types/auth.types';
import type { ProfileRow } from '../../server/src/types/database.types';

const db = getSupabase();
const times = Number(process.argv[2] ?? 2);

async function main() {
  const { data, error } = await db.from('subjects').select('id,name,owner_id').eq('term_year', 2026).eq('term_season', 'fall').in('name', ['생명과학 NEW', '생명과학']);
  if (error || !data) throw Error('과목을 찾을 수 없습니다.');
  for (const s of data) {
    const p = await db.from('profiles').select('*').eq('id', s.owner_id).single();
    const user = profileResponse(p.data as ProfileRow, true, true);
    for (let i = 0; i < times; i++) {
      const t0 = Date.now();
      try {
        const raw = await runAs(user, 'get_snapshot', { p_subject_id: s.id });
        const size = JSON.stringify(raw).length;
        const q = (raw as { quizzes?: unknown[] }).quizzes?.length ?? -1;
        console.log(JSON.stringify({ 과목: s.name, 초: (Date.now() - t0) / 1000, 크기MB: +(size / 1e6).toFixed(2), 문제: q }));
      } catch (e) {
        console.log(JSON.stringify({ 과목: s.name, 초: (Date.now() - t0) / 1000, 실패: e instanceof Error ? e.message : '?' }));
      }
    }
  }
}
void main();
