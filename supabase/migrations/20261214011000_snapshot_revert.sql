-- 되돌리기 (2026-12-14 00:55): 20261214010000의 CTE 조인판이 운영에서 과목 열기를 30초 넘게 만들어(39 · 95초, 57014) 무한 로딩.
-- 20261203090000_quiz_memos.sql의 get_snapshot을 글자 그대로 다시 만든다. 원인은 따로 재고 다시 낸다.

create or replace function public.get_snapshot(p_subject_id uuid) returns jsonb
language sql stable set search_path = '' as $$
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
        to_jsonb(q) || jsonb_build_object('covered_node_ids', coalesce((
          select jsonb_agg(qn.node_id order by qn.ord) from public.quiz_nodes qn where qn.quiz_id = q.id
        ), '[]'::jsonb))
        order by q.created_at, q.id)
      from public.quizzes q where q.subject_id = s.id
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
