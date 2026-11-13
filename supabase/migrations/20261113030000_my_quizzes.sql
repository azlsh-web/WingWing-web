-- 내가 만드는 문제 (2026-11-13, 지도 "★ 다음 설계" ②)
-- quizzes에 만든 사람·공유 상태 두 칸. 공식 문제(관리자 워크플로)는 author_id 없음 · share = shared.
-- 친구가 만든 문제는 private로 들어가고, 공유 신청(requested) → 관리자 승인(shared)이면 모두에게 보인다.
-- get_snapshot은 사용자마다: 공식 + shared + 내가 만든 것만.
alter table public.quizzes add column if not exists author_id uuid references public.profiles(id) on delete cascade;
alter table public.quizzes add column if not exists share text not null default 'shared'
  check (share in ('private', 'requested', 'shared', 'rejected'));
create index if not exists quizzes_author_idx on public.quizzes (author_id) where author_id is not null;
create index if not exists quizzes_requested_idx on public.quizzes (subject_id) where share = 'requested';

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
