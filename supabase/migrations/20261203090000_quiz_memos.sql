-- 연습장을 풀 때마다 한 장씩 쌓는다 (2026-12-03 사용자 결정). 예전엔 문제마다 quiz_user_state.feedback_memo 한 칸이라 다시 쓰면 덮어썼다.
-- id는 화면이 만든 UUID — 쓰는 동안 같은 id로 저장하고 [다시 답하기]를 누르면 새 id가 된다.
create table public.quiz_memos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quiz_memos_user_quiz_idx on public.quiz_memos (user_id, quiz_id, created_at);
create index quiz_memos_quiz_idx on public.quiz_memos (quiz_id);

alter table public.quiz_memos enable row level security;
-- 본인 행만. 브라우저는 표에 직접 닿지 않고 서버(service_role)만 읽고 쓴다 — 정책은 두 번째 겹
create policy quiz_memos_own on public.quiz_memos for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on table public.quiz_memos from anon, authenticated;
grant select, insert, update, delete on table public.quiz_memos to service_role;

-- 지금까지 적은 메모 → 첫 장. 원래 칸(feedback_memo)은 지우지 않는다
insert into public.quiz_memos (id, user_id, quiz_id, text, created_at, updated_at)
select md5(user_id::text || quiz_id::text)::uuid, user_id, quiz_id, feedback_memo, updated_at, updated_at
from public.quiz_user_state
where btrim(feedback_memo) <> '' and char_length(feedback_memo) <= 20000;

-- 새 화면이 뜨기 전에 열어 둔 예전 화면은 아직 feedback_memo에 쓴다 → 그것도 같은 첫 장에 담아 하나도 잃지 않는다.
-- 글이 실제로 바뀔 때만 (별표만 저장해도 이 칸이 같이 써져서, 안 막으면 지운 메모가 되살아난다)
create function public.keep_quiz_memo() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.feedback_memo is not distinct from old.feedback_memo then return null; end if;
  if btrim(coalesce(new.feedback_memo, '')) = '' then
    if tg_op = 'UPDATE' then delete from public.quiz_memos where id = md5(new.user_id::text || new.quiz_id::text)::uuid and user_id = new.user_id; end if;
    return null;
  end if;
  insert into public.quiz_memos (id, user_id, quiz_id, text)
  values (md5(new.user_id::text || new.quiz_id::text)::uuid, new.user_id, new.quiz_id, new.feedback_memo)
  on conflict (id) do update set text = excluded.text, updated_at = now()
    where quiz_memos.user_id = excluded.user_id;
  return null;
end $$;
revoke execute on function public.keep_quiz_memo() from public, anon, authenticated;
create trigger keep_quiz_memo after insert or update of feedback_memo on public.quiz_user_state
  for each row execute function public.keep_quiz_memo();

-- 스냅숏에 quiz_memos 한 칸만 더한다 (나머지는 20261113030000과 같다)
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
