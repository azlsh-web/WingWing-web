-- 과목 열기(get_snapshot)를 빠르게 (2026-12-14, handoff/D-perf.md 1단계). 출력은 글자까지 같다.
--
-- 문제: covered_node_ids를 문제마다 따로 찾았다(문제 2,433개면 2,433번). 운영에서 DB 시간의 절반쯤.
-- 방법: 이 과목의 quiz_nodes를 한 번에 모아(cov) 문제에 왼쪽 조인한다. 그 밖의 칸 · 순서 · 거르기는 20261203090000 그대로.
--   (하위 질의에서 cov를 읽게 하면 Postgres가 다시 문제마다 계산하도록 펼쳐 버려서, 조인으로 붙인다.)
-- 되돌리기: 20261203090000_quiz_memos.sql의 get_snapshot을 새 migration에 그대로 다시 만든다.

create or replace function public.get_snapshot(p_subject_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  -- 문제마다 quiz_nodes를 따로 찾지 않고 이 과목 것을 한 번에 모은다
  with cov as (
    select qn.quiz_id, jsonb_agg(qn.node_id order by qn.ord) as ids
    from public.quiz_nodes qn join public.quizzes cq on cq.id = qn.quiz_id
    where cq.subject_id = p_subject_id
    group by qn.quiz_id
  )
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
        to_jsonb(q) || jsonb_build_object('covered_node_ids', coalesce(cov.ids, '[]'::jsonb))
        order by q.created_at, q.id)
      from public.quizzes q left join cov on cov.quiz_id = q.id
      where q.subject_id = s.id
        -- 공식 문제(author 없음) + 모두에게 공유된 문제 + 내가 만든 문제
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
    'lectures', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.date, l.created_at) from public.lecture_sessions l where l.subject_id = s.id
    ), '[]'::jsonb),
    'class_events', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.date, c.created_at) from public.class_events c where c.subject_id = s.id
    ), '[]'::jsonb)
  )
  from public.subjects s
  where s.id = p_subject_id;
$$;

notify pgrst, 'reload schema';
