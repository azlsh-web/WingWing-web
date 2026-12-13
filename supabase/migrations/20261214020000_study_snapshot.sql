-- 과목을 두 번에 나눠 받기 (2026-12-14, handoff/D-perf.md 2단계).
--
-- 과목 화면은 글 · 목차 · 내 기록을 먼저 그리고(get_study_snapshot), 문제 본문은 그 뒤에 받는다(get_quiz_bodies).
-- 큰 과목은 문제 본문(지문 · 선지 · 해설)이 스냅숏의 절반 가까이라 첫 화면이 그만큼 늦었다.
--
-- get_snapshot은 그대로 둔다(🪄 · 관리 · 개발자 화면, 나눠 받기가 실패했을 때의 대체).
-- 본문은 지금 운영의 get_snapshot(20261214011000 = 20261203090000)과 같은 모양이다.
-- get_snapshot의 칸 · 거르기를 고치면 여기도 함께 고친다 — server/tests/migrations.postgres.ts가 어긋남을 잡는다.
--   - quizzes: 화면이 본문 없이 필요한 칸만 (숙련도 · 문제집 묶음 · 시험 범위)
--   - lectures: 비운다 (과목 화면이 쓰지 않고, 녹음 전사본이 크다)
-- 되돌리기: 화면의 SPLIT_QUIZ_BODIES(src/app/features.ts)를 끄면 이 두 함수는 불리지 않는다.

-- work_mem 64MB: get_snapshot과 같은 까닭 (20261214012000 — jsonb_agg 정렬이 디스크 임시 파일로 넘치지 않게)
create or replace function public.get_study_snapshot(p_subject_id uuid) returns jsonb
language sql stable set search_path = '' set work_mem = '64MB' as $$
  select jsonb_build_object(
    'subject', to_jsonb(s),
    'exams', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at, e.id) from public.exams e where e.subject_id = s.id
    ), '[]'::jsonb),
    'nodes', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.position, n.id) from public.nodes n where n.subject_id = s.id
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.node_id, b.position, b.id)
      from public.content_blocks b join public.nodes n on n.id = b.node_id
      where n.subject_id = s.id
    ), '[]'::jsonb),
    'revisions', coalesce((
      select jsonb_agg(to_jsonb(r))
      from public.content_blocks b
      join public.nodes n on n.id = b.node_id
      join public.block_revisions r on r.id = b.current_revision_id
      where n.subject_id = s.id
    ), '[]'::jsonb),
    'assets', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.created_at, a.id) from public.assets a where a.subject_id = s.id
    ), '[]'::jsonb),
    'materials', coalesce((
      select jsonb_agg(to_jsonb(m) - 'pages' order by m.created_at, m.id) from public.materials m where m.subject_id = s.id
    ), '[]'::jsonb),
    'quizzes', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', q.id, 'subject_id', q.subject_id, 'node_id', q.node_id, 'format', q.format, 'source', q.source,
          'past_exam_label', q.past_exam_label, 'book', q.book, 'author_id', q.author_id, 'share', q.share,
          'retired', q.retired, 'content_hash', q.content_hash, 'block_ids', q.block_ids, 'created_at', q.created_at,
          'covered_node_ids', coalesce((
            select jsonb_agg(qn.node_id order by qn.ord) from public.quiz_nodes qn where qn.quiz_id = q.id
          ), '[]'::jsonb))
        order by q.created_at, q.id)
      from public.quizzes q where q.subject_id = s.id
        and (q.author_id is null or q.share = 'shared' or q.author_id = auth.uid())
    ), '[]'::jsonb),
    'attempts', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.at, t.id)
      from public.quiz_attempts t join public.quizzes q on q.id = t.quiz_id
      where q.subject_id = s.id and t.user_id = auth.uid()
    ), '[]'::jsonb),
    'quiz_states', coalesce((
      select jsonb_agg(to_jsonb(u) order by u.updated_at)
      from public.quiz_user_state u join public.quizzes q on q.id = u.quiz_id
      where q.subject_id = s.id and u.user_id = auth.uid()
    ), '[]'::jsonb),
    'quiz_memos', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at, m.id)
      from public.quiz_memos m join public.quizzes q on q.id = m.quiz_id
      where q.subject_id = s.id and m.user_id = auth.uid()
    ), '[]'::jsonb),
    'lectures', '[]'::jsonb,
    'class_events', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.date, c.created_at) from public.class_events c where c.subject_id = s.id
    ), '[]'::jsonb)
  )
  from public.subjects s
  where s.id = p_subject_id;
$$;

-- 문제 본문 — 누구에게 보이는지는 get_snapshot과 같다. id로 맞춰 붙인다(순서 없음)
create or replace function public.get_quiz_bodies(p_subject_id uuid) returns jsonb
language sql stable set search_path = '' set work_mem = '64MB' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'content_hash', q.content_hash, 'question', q.question, 'asset_key', q.asset_key, 'choices', q.choices,
    'answer_index', q.answer_index, 'accepted_answers', q.accepted_answers, 'explanation', q.explanation)), '[]'::jsonb)
  from public.quizzes q
  where q.subject_id = p_subject_id
    and (q.author_id is null or q.share = 'shared' or q.author_id = auth.uid());
$$;

-- 서버(run_as_user)만 부른다 — run_as_user가 security definer라 따로 실행 권한을 줄 곳이 없다
revoke execute on function public.get_study_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.get_study_snapshot(uuid) to service_role;
revoke execute on function public.get_quiz_bodies(uuid) from public, anon, authenticated;
grant execute on function public.get_quiz_bodies(uuid) to service_role;

-- run_as_user: 부를 수 있는 함수에 둘을 더한다 (본문은 20261112020000 그대로)
create or replace function public.run_as_user(p_user_id uuid, p_fn text, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fn regprocedure;
  ret regtype;
  arg_sql text;
  result jsonb;
begin
  -- 부를 수 있는 함수만 (새 함수를 서버에서 쓰려면 여기와 server/src/routes에 더한다)
  if p_fn not in ('get_snapshot', 'get_study_snapshot', 'get_quiz_bodies', 'apply_plan', 'undo_apply_job', 'delete_node', 'save_revision', 'create_postit') then
    raise exception '부를 수 없는 함수입니다: %', p_fn using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception '사용자 id가 없습니다' using errcode = '22023';
  end if;

  select p.oid::regprocedure, p.prorettype::regtype into fn, ret
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = p_fn;

  -- auth.uid()가 이 사용자를 가리키게 (트랜잭션 안에서만)
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);

  -- 인자: jsonb 키 이름 = 함수 인자 이름. 배열은 jsonb 배열에서, 나머지는 글자에서 바꾼다
  select string_agg(
           format('%I => %s', a.name,
             case
               when a.typ = 'jsonb'::regtype then format('$1 -> %L', a.name)
               when t.typcategory = 'A' then format('array(select jsonb_array_elements_text($1 -> %L))::%s', a.name, a.typ::regtype)
               else format('($1 ->> %L)::%s', a.name, a.typ::regtype)
             end),
           ', ' order by a.ord)
    into arg_sql
  from pg_proc p
  cross join lateral unnest(p.proargnames, p.proargtypes::oid[]) with ordinality as a(name, typ, ord)
  join pg_type t on t.oid = a.typ
  where p.oid = fn;

  if ret = 'void'::regtype then
    execute format('select %s(%s)', fn::oid::regproc, coalesce(arg_sql, '')) using p_args;
    return null;
  end if;
  execute format('select to_jsonb(%s(%s))', fn::oid::regproc, coalesce(arg_sql, '')) into result using p_args;
  return result;
end $$;

revoke execute on function public.run_as_user(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.run_as_user(uuid, text, jsonb) to service_role;

notify pgrst, 'reload schema';
