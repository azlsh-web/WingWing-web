-- 학기·과목 정보·순서, 달력(휴강·보강·시간 변경), 녹음 알림 (2026-11-11)
alter table public.subjects add column if not exists term_year integer;
alter table public.subjects add column if not exists term_season text check (term_season in ('spring', 'summer', 'fall', 'winter'));
alter table public.subjects add column if not exists code text;
alter table public.subjects add column if not exists section text;
alter table public.subjects add column if not exists professor text;
alter table public.subjects add column if not exists sort_order integer;
-- term_start · term_end는 처음부터 있던 열 → 계절학기 첫·마지막 수업일에 쓴다

create table if not exists public.class_events (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('cancel', 'extra', 'change')),
  start_time text,
  end_time text,
  created_at timestamptz not null default now()
);
create index if not exists class_events_subject_idx on public.class_events (subject_id, date);
alter table public.class_events enable row level security;
-- 달력은 과목 주인만 읽고 쓴다
create policy class_events_own on public.class_events for all to authenticated
  using (exists (select 1 from public.subjects s where s.id = subject_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.subjects s where s.id = subject_id and s.owner_id = (select auth.uid())));

alter table public.lecture_sessions add column if not exists recording text check (recording in ('started', 'none'));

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
