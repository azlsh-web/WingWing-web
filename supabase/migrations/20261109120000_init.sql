-- WingWing 스키마 v1 (src/types/schema.ts SCHEMA_VERSION = 1)
-- 소유: D2. 근거: docs/ARCHITECTURE_REVIEW.md §6
--
-- 원칙
-- - 열 이름은 schema.ts 필드의 snake_case. 행↔타입 변환은 src/data/supabase/rows.ts 한 곳에서 한다.
-- - 병합 규칙은 SQL에 없다. src/core/apply.ts(planApply)가 만든 행을 apply_plan()이 한 트랜잭션으로 넣기만 한다.
-- - 함수는 security invoker가 기본이다(RLS가 그대로 걸린다). RLS 도우미와 "남의 풀이 기록 유무" 확인만 definer.
-- - 정렬 키(position)는 fractional index라 바이트 순서로 비교해야 한다 → collate "C".

-- ───────────────────────────────────────────────────────────
-- 1. 과목 · 시험
-- ───────────────────────────────────────────────────────────

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  term_start date,
  term_end date,
  schedule jsonb not null default '[]'::jsonb, -- ClassSlot[] (camelCase 그대로)
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  forked_from_subject_id uuid references public.subjects (id) on delete set null,
  created_at timestamptz not null default now()
);
create index subjects_owner_idx on public.subjects (owner_id);
create index subjects_forked_from_idx on public.subjects (forked_from_subject_id);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  name text not null,
  date timestamptz,
  location text,
  exam_type text not null default 'undecided' check (exam_type in ('open-book', 'closed-book', 'undecided')),
  scope_node_ids uuid[] not null default '{}', -- 노드가 지워져도 시험은 남으므로 FK 없음
  created_at timestamptz not null default now()
);
create index exams_subject_idx on public.exams (subject_id);

-- ───────────────────────────────────────────────────────────
-- 2. 목차 트리 (평평한 행)
-- ───────────────────────────────────────────────────────────

create table public.nodes (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  parent_id uuid references public.nodes (id) on delete cascade,
  position text collate "C" not null,
  kind text not null check (kind in ('chapter', 'section', 'subsection', 'unit')),
  label text not null,
  one_line_summary text,
  created_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create index nodes_tree_idx on public.nodes (subject_id, parent_id, position);
create index nodes_parent_idx on public.nodes (parent_id);

-- ───────────────────────────────────────────────────────────
-- 3. 자료 · 그림
-- ───────────────────────────────────────────────────────────

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('slides', 'textbook', 'past-exam', 'other')),
  page_count integer not null check (page_count >= 0),
  created_at timestamptz not null default now()
);
create index materials_subject_idx on public.materials (subject_id);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  key text not null,
  storage_path text not null, -- Storage 버킷 assets 안의 경로 "<subject_id>/<asset_id>"
  caption text,
  material_id uuid references public.materials (id) on delete set null,
  page integer check (page >= 1),
  bbox jsonb, -- BBox {x,y,w,h} 정규화 좌표
  created_at timestamptz not null default now(),
  unique (subject_id, key)
);
create index assets_material_idx on public.assets (material_id);

-- ───────────────────────────────────────────────────────────
-- 4. 리치 콘텐츠 — 블록과 리비전은 서로를 가리킨다(현재 리비전 ↔ 소속 블록)
-- ───────────────────────────────────────────────────────────

create table public.content_blocks (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references public.nodes (id) on delete cascade,
  kind text not null check (kind in ('bridge', 'concept', 'postit')),
  position text collate "C" not null,
  current_revision_id uuid not null, -- FK는 block_revisions 뒤에 deferrable로 건다
  created_at timestamptz not null default now()
);
create index content_blocks_node_idx on public.content_blocks (node_id, position);

create table public.block_revisions (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.content_blocks (id) on delete cascade,
  markdown text not null,
  media_keys text[] not null default '{}',
  source text not null check (source in ('skeleton', 'lecture', 'user-edit', 'restore')),
  base_revision_id uuid, -- 되돌리기로 지워질 수 있어 FK 없음 (이력 표시용)
  apply_job_id uuid,     -- 적용 기록이 먼저 지워질 수 있어 FK 없음
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index block_revisions_block_idx on public.block_revisions (block_id, created_at desc);

-- 블록과 첫 리비전을 같은 트랜잭션에 넣으므로 커밋 때 확인한다
alter table public.content_blocks
  add constraint content_blocks_current_revision_fk
  foreign key (current_revision_id) references public.block_revisions (id)
  deferrable initially deferred;

-- ───────────────────────────────────────────────────────────
-- 5. 수업 기록 — 전사본은 공개 과목이어도 소유자만 (RLS 참고)
-- ───────────────────────────────────────────────────────────

create table public.lecture_sessions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  date date not null,
  live_scratchpad text not null default '',
  transcript_text text not null default '',
  applied_at timestamptz,
  created_at timestamptz not null default now()
);
create index lecture_sessions_subject_idx on public.lecture_sessions (subject_id, date);

-- ───────────────────────────────────────────────────────────
-- 6. 문제 — 콘텐츠
-- ───────────────────────────────────────────────────────────

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  -- 노드를 지워도 기록이 달린 문제는 retired로 남아야 하므로 FK를 걸지 않는다 (mock과 같은 동작)
  node_id uuid not null,
  format text not null check (format in ('ox', 'mc3', 'mc5', 'short')),
  source text not null check (source in ('ai', 'past-exam')),
  past_exam_label text,
  question text not null,
  asset_key text,
  choices jsonb not null default '[]'::jsonb, -- QuizChoice[] 항상 함께 읽는다
  answer_index integer,
  accepted_answers text[],
  explanation text,
  content_hash text not null,
  retired boolean not null default false,
  created_at timestamptz not null default now(),
  check ((format = 'short') = (answer_index is null))
);
create index quizzes_subject_idx on public.quizzes (subject_id);
create index quizzes_node_idx on public.quizzes (node_id);
create index quizzes_hash_idx on public.quizzes (subject_id, content_hash);

-- Quiz.coveredNodeIds. ord는 배열 순서를 그대로 돌려주기 위한 것
create table public.quiz_nodes (
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  node_id uuid not null, -- quizzes.node_id와 같은 이유로 FK 없음
  ord smallint not null,
  primary key (quiz_id, node_id)
);
create index quiz_nodes_node_idx on public.quiz_nodes (node_id);

-- ───────────────────────────────────────────────────────────
-- 7. 문제 — 사용자 기록 (append-only)
-- ───────────────────────────────────────────────────────────

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  selected_choice integer,
  is_correct boolean not null,
  at timestamptz not null default now(),
  content_hash text not null
);
create index quiz_attempts_user_at_idx on public.quiz_attempts (user_id, at);
create index quiz_attempts_user_quiz_idx on public.quiz_attempts (user_id, quiz_id, at desc);
create index quiz_attempts_quiz_idx on public.quiz_attempts (quiz_id);

create table public.quiz_user_state (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  bookmarked boolean not null default false,
  feedback_memo text,
  updated_at timestamptz not null default now(),
  primary key (user_id, quiz_id)
);
create index quiz_user_state_quiz_idx on public.quiz_user_state (quiz_id);

-- ───────────────────────────────────────────────────────────
-- 8. AI 왕복 — 프롬프트 요청 · 적용 기록
-- ───────────────────────────────────────────────────────────

create table public.prompt_requests (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  request_id text not null,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  action text not null check (action in ('UPSERT_SKELETON', 'UPGRADE_FROM_LECTURE', 'APPEND_QUIZZES')),
  scope_node_ids uuid[] not null default '{}',
  base_revision_ids jsonb not null default '{}'::jsonb, -- Record<blockId, revisionId>
  lecture_session_id uuid,
  material_id uuid,
  created_at timestamptz not null default now(),
  primary key (owner_id, request_id)
);
create index prompt_requests_subject_idx on public.prompt_requests (subject_id);

create table public.ai_apply_jobs (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  request_id text not null,
  action text not null check (action in ('UPSERT_SKELETON', 'UPGRADE_FROM_LECTURE', 'APPEND_QUIZZES')),
  payload jsonb not null,     -- AIMappingPayload 원문
  created_ids jsonb not null, -- {nodes, blocks, revisions, quizzes, assets}
  applied_at timestamptz not null default now(),
  undone_at timestamptz
);
create index ai_apply_jobs_subject_idx on public.ai_apply_jobs (subject_id, applied_at desc);
-- 같은 답변을 두 번 적용하지 않는다 (되돌린 것은 다시 적용 가능)
create unique index ai_apply_jobs_once_idx on public.ai_apply_jobs (subject_id, request_id) where undone_at is null;

-- ───────────────────────────────────────────────────────────
-- 9. 무결성 트리거 — unit 아래 자식 금지, 내용은 unit에만
-- ───────────────────────────────────────────────────────────

create function public.nodes_check_tree() returns trigger
language plpgsql set search_path = '' as $$
declare
  p record;
begin
  if new.parent_id is not null then
    select kind, subject_id into p from public.nodes where id = new.parent_id;
    if found and p.kind = 'unit' then
      raise exception '끝단(unit) 아래에는 노드를 붙일 수 없습니다.' using errcode = 'check_violation';
    end if;
    if found and p.subject_id <> new.subject_id then
      raise exception '다른 과목의 노드 아래에는 붙일 수 없습니다.' using errcode = 'check_violation';
    end if;
  end if;
  if new.kind = 'unit' and tg_op = 'UPDATE' and old.kind <> 'unit'
     and exists (select 1 from public.nodes where parent_id = new.id) then
    raise exception '자식이 있는 노드는 끝단(unit)으로 바꿀 수 없습니다.' using errcode = 'check_violation';
  end if;
  if new.kind <> 'unit' and tg_op = 'UPDATE' and old.kind = 'unit'
     and exists (select 1 from public.content_blocks where node_id = new.id) then
    raise exception '내용이 있는 끝단(unit)은 다른 종류로 바꿀 수 없습니다.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger nodes_check_tree
  before insert or update of parent_id, kind, subject_id on public.nodes
  for each row execute function public.nodes_check_tree();

create function public.content_blocks_check_unit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.nodes where id = new.node_id and kind = 'unit') then
    raise exception '내용은 끝단(unit)에만 붙일 수 있습니다.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger content_blocks_check_unit
  before insert or update of node_id on public.content_blocks
  for each row execute function public.content_blocks_check_unit();

-- ───────────────────────────────────────────────────────────
-- 10. RLS 도우미 (definer: 정책 안에서 subjects를 다시 RLS로 걸면 재귀가 된다)
-- ───────────────────────────────────────────────────────────

create function public.is_subject_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subjects where id = sid and owner_id = auth.uid());
$$;

create function public.can_read_subject(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subjects
    where id = sid and (owner_id = auth.uid() or visibility = 'public')
  );
$$;

create function public.node_subject(nid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select subject_id from public.nodes where id = nid;
$$;

create function public.block_subject(bid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select n.subject_id from public.content_blocks b join public.nodes n on n.id = b.node_id where b.id = bid;
$$;

create function public.quiz_subject(qid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select subject_id from public.quizzes where id = qid;
$$;

/** 다른 사용자의 기록도 센다 — RLS로는 내 기록만 보여서 남의 기록이 달린 문제를 지울 뻔한다 */
create function public.quiz_has_attempts(qid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quiz_attempts where quiz_id = qid);
$$;

/** Storage 경로 "<subject_id>/..."의 첫 폴더. uuid가 아니면 null(→ 정책 거부) */
create function public.storage_path_subject(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when split_part(path, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(path, '/', 1)::uuid
  end;
$$;

-- ───────────────────────────────────────────────────────────
-- 11. RLS — 콘텐츠는 소유자만 쓰고, 공개 과목은 누구나(로그인한 사용자) 읽기만
-- ───────────────────────────────────────────────────────────

alter table public.subjects enable row level security;
alter table public.exams enable row level security;
alter table public.nodes enable row level security;
alter table public.materials enable row level security;
alter table public.assets enable row level security;
alter table public.content_blocks enable row level security;
alter table public.block_revisions enable row level security;
alter table public.lecture_sessions enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_nodes enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_user_state enable row level security;
alter table public.prompt_requests enable row level security;
alter table public.ai_apply_jobs enable row level security;

-- subjects
create policy subjects_read on public.subjects for select to authenticated
  using (owner_id = (select auth.uid()) or visibility = 'public');
create policy subjects_insert on public.subjects for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy subjects_update on public.subjects for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy subjects_delete on public.subjects for delete to authenticated
  using (owner_id = (select auth.uid()));

-- 과목에 직접 달린 콘텐츠: exams, nodes, materials, assets, quizzes
create policy exams_read on public.exams for select to authenticated using (public.can_read_subject(subject_id));
create policy exams_write on public.exams for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

create policy nodes_read on public.nodes for select to authenticated using (public.can_read_subject(subject_id));
create policy nodes_write on public.nodes for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

create policy materials_read on public.materials for select to authenticated using (public.can_read_subject(subject_id));
create policy materials_write on public.materials for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

create policy assets_read on public.assets for select to authenticated using (public.can_read_subject(subject_id));
create policy assets_write on public.assets for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

create policy quizzes_read on public.quizzes for select to authenticated using (public.can_read_subject(subject_id));
create policy quizzes_write on public.quizzes for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

-- 노드·블록·문제를 거쳐 과목에 닿는 것
create policy content_blocks_read on public.content_blocks for select to authenticated
  using (public.can_read_subject(public.node_subject(node_id)));
create policy content_blocks_write on public.content_blocks for all to authenticated
  using (public.is_subject_owner(public.node_subject(node_id)))
  with check (public.is_subject_owner(public.node_subject(node_id)));

create policy block_revisions_read on public.block_revisions for select to authenticated
  using (public.can_read_subject(public.block_subject(block_id)));
create policy block_revisions_write on public.block_revisions for all to authenticated
  using (public.is_subject_owner(public.block_subject(block_id)))
  with check (public.is_subject_owner(public.block_subject(block_id)));

create policy quiz_nodes_read on public.quiz_nodes for select to authenticated
  using (public.can_read_subject(public.quiz_subject(quiz_id)));
create policy quiz_nodes_write on public.quiz_nodes for all to authenticated
  using (public.is_subject_owner(public.quiz_subject(quiz_id)))
  with check (public.is_subject_owner(public.quiz_subject(quiz_id)));

-- 수업 기록: 공개 과목이어도 소유자만 (읽기 정책을 따로 두지 않는다)
create policy lecture_sessions_owner on public.lecture_sessions for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

-- 사용자 기록: 본인 것만. 시도는 고치거나 지우지 않는다(update·delete 정책 없음)
create policy quiz_attempts_read on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy quiz_attempts_insert on public.quiz_attempts for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_read_subject(public.quiz_subject(quiz_id)));

create policy quiz_user_state_own on public.quiz_user_state for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_read_subject(public.quiz_subject(quiz_id)));

-- AI 왕복: 과목 소유자만
create policy prompt_requests_own on public.prompt_requests for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and public.is_subject_owner(subject_id));

create policy ai_apply_jobs_owner on public.ai_apply_jobs for all to authenticated
  using (public.is_subject_owner(subject_id)) with check (public.is_subject_owner(subject_id));

-- ───────────────────────────────────────────────────────────
-- 12. RPC — 여러 행을 한 트랜잭션으로 (모두 security invoker → RLS 적용)
-- ───────────────────────────────────────────────────────────

/** 과목 하나를 그리는 데 필요한 전부 (SubjectSnapshot). 못 읽는 과목이면 null */
create function public.get_snapshot(p_subject_id uuid) returns jsonb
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
      select jsonb_agg(to_jsonb(m) order by m.created_at, m.id) from public.materials m where m.subject_id = s.id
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
    ), '[]'::jsonb)
  )
  from public.subjects s
  where s.id = p_subject_id;
$$;

/** 퀴즈 정리: 누구든 기록이 있으면 은퇴, 없으면 삭제 (mock removeQuizzes와 같다) */
create function public.remove_quizzes(p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.quizzes set retired = true where id = any (p_ids) and public.quiz_has_attempts(id);
  delete from public.quizzes where id = any (p_ids) and not public.quiz_has_attempts(id);
$$;

/** 노드와 그 아래 전부. 블록·리비전은 cascade, 문제는 remove_quizzes 규칙 */
create function public.delete_node(p_node_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  ids uuid[];
begin
  with recursive sub as (
    select id from public.nodes where id = p_node_id
    union
    select n.id from public.nodes n join sub on n.parent_id = sub.id
  )
  select array_agg(id) into ids from sub;
  if ids is null then
    raise exception '노드을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  perform public.remove_quizzes(array(select id from public.quizzes where node_id = any (ids)));
  delete from public.nodes where id = p_node_id; -- 자식은 cascade
end $$;

/** 새 리비전을 쌓고 현재 리비전 포인터를 옮긴다 */
create function public.save_revision(
  p_block_id uuid, p_markdown text, p_media_keys text[], p_source text, p_base_revision_id uuid
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  rev public.block_revisions;
begin
  if not exists (select 1 from public.content_blocks where id = p_block_id) then
    raise exception '블록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  insert into public.block_revisions (block_id, markdown, media_keys, source, base_revision_id)
  values (p_block_id, p_markdown, coalesce(p_media_keys, '{}'), p_source, p_base_revision_id)
  returning * into rev;
  update public.content_blocks set current_revision_id = rev.id where id = p_block_id;
  return to_jsonb(rev);
end $$;

/** 포스트잇: 블록 + 첫 리비전. 위치는 같은 unit의 마지막 블록 뒤 (mock과 같은 `<last>z`) */
create function public.create_postit(p_node_id uuid, p_markdown text, p_media_keys text[]) returns jsonb
language plpgsql set search_path = '' as $$
declare
  k text;
  last_pos text;
  block_id uuid := gen_random_uuid();
  rev_id uuid := gen_random_uuid();
  blk public.content_blocks;
begin
  select kind into k from public.nodes where id = p_node_id;
  if not found then
    raise exception '노드을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  if k <> 'unit' then
    raise exception '포스트잇은 끝단(unit)에만 붙일 수 있습니다.' using errcode = 'check_violation';
  end if;
  select max(position) into last_pos from public.content_blocks where node_id = p_node_id;
  insert into public.content_blocks (id, node_id, kind, position, current_revision_id)
  values (block_id, p_node_id, 'postit', coalesce(last_pos, 'a') || 'z', rev_id)
  returning * into blk;
  insert into public.block_revisions (id, block_id, markdown, media_keys, source)
  values (rev_id, block_id, p_markdown, coalesce(p_media_keys, '{}'), 'user-edit');
  return to_jsonb(blk);
end $$;

/**
 * ApplyPlan(행 목록, snake_case)을 한 트랜잭션으로 넣는다. 병합 판단은 하지 않는다 — planApply가 이미 했다.
 * p: { job, nodes[], summary_updates[], blocks[], revisions[], block_pointers[], quizzes[], figure_keys[], lecture_applied_id }
 * 돌려주는 값: 저장된 ai_apply_jobs 행 (created_ids.assets는 여기서 채운다)
 */
create function public.apply_plan(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  j jsonb := p -> 'job';
  sid uuid := (p -> 'job' ->> 'subject_id')::uuid;
  asset_ids jsonb;
  saved public.ai_apply_jobs;
  q jsonb;
begin
  if not public.is_subject_owner(sid) then
    raise exception '과목을(를) 찾지 못했습니다.' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.ai_apply_jobs
    where subject_id = sid and request_id = j ->> 'request_id' and undone_at is null
  ) then
    raise exception '이미 적용한 답변입니다.' using errcode = 'unique_violation';
  end if;

  -- 노드: planApply는 부모를 자식보다 먼저 둔다. 순서대로 넣어야 트리거가 새 부모를 본다
  insert into public.nodes (id, subject_id, parent_id, position, kind, label, one_line_summary)
  select r.id, r.subject_id, r.parent_id, r.position, r.kind, r.label, r.one_line_summary
  from jsonb_array_elements(coalesce(p -> 'nodes', '[]'::jsonb)) with ordinality as e(v, i)
  cross join lateral jsonb_populate_record(null::public.nodes, e.v) as r
  order by e.i;

  update public.nodes n set one_line_summary = u.one_line_summary
  from jsonb_to_recordset(coalesce(p -> 'summary_updates', '[]'::jsonb)) as u(node_id uuid, one_line_summary text)
  where n.id = u.node_id and n.subject_id = sid;

  insert into public.content_blocks (id, node_id, kind, position, current_revision_id)
  select r.id, r.node_id, r.kind, r.position, r.current_revision_id
  from jsonb_populate_recordset(null::public.content_blocks, coalesce(p -> 'blocks', '[]'::jsonb)) as r;

  insert into public.block_revisions (id, block_id, markdown, media_keys, source, base_revision_id, apply_job_id, created_at)
  select r.id, r.block_id, r.markdown, coalesce(r.media_keys, '{}'), r.source, r.base_revision_id, r.apply_job_id,
         coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.block_revisions, coalesce(p -> 'revisions', '[]'::jsonb)) as r;

  update public.content_blocks b set current_revision_id = u.current_revision_id
  from jsonb_to_recordset(coalesce(p -> 'block_pointers', '[]'::jsonb)) as u(block_id uuid, current_revision_id uuid)
  where b.id = u.block_id;
  -- 기존 블록 포인터가 하나라도 빠지면 반쯤 적용된 상태가 된다
  if (select count(*) from jsonb_array_elements(coalesce(p -> 'block_pointers', '[]'::jsonb)) x
      where not exists (select 1 from public.content_blocks b where b.id = (x ->> 'block_id')::uuid)) > 0 then
    raise exception '블록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;

  insert into public.quizzes (id, subject_id, node_id, format, source, past_exam_label, question, asset_key,
                              choices, answer_index, accepted_answers, explanation, content_hash, retired, created_at)
  select r.id, r.subject_id, r.node_id, r.format, r.source, r.past_exam_label, r.question, r.asset_key,
         coalesce(r.choices, '[]'::jsonb), r.answer_index, r.accepted_answers, r.explanation, r.content_hash,
         coalesce(r.retired, false), coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.quizzes, coalesce(p -> 'quizzes', '[]'::jsonb)) as r;

  for q in select * from jsonb_array_elements(coalesce(p -> 'quizzes', '[]'::jsonb)) loop
    insert into public.quiz_nodes (quiz_id, node_id, ord)
    select (q ->> 'id')::uuid, c.node_id::uuid, (c.i - 1)::smallint
    from jsonb_array_elements_text(coalesce(q -> 'covered_node_ids', '[]'::jsonb)) with ordinality as c(node_id, i);
  end loop;

  -- 호출하는 쪽이 미리 올린 그림을 이 적용 기록에 묶는다 (되돌리면 함께 지운다)
  select coalesce(jsonb_agg(a.id), '[]'::jsonb) into asset_ids
  from public.assets a
  where a.subject_id = sid
    and a.key in (select jsonb_array_elements_text(coalesce(p -> 'figure_keys', '[]'::jsonb)));

  if p ->> 'lecture_applied_id' is not null then
    update public.lecture_sessions set applied_at = (j ->> 'applied_at')::timestamptz
    where id = (p ->> 'lecture_applied_id')::uuid and subject_id = sid;
    if not found then
      raise exception '수업 기록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
    end if;
  end if;

  insert into public.ai_apply_jobs (id, subject_id, request_id, action, payload, created_ids, applied_at)
  values (
    (j ->> 'id')::uuid, sid, j ->> 'request_id', j ->> 'action', j -> 'payload',
    jsonb_set(coalesce(j -> 'created_ids', '{}'::jsonb), '{assets}', asset_ids),
    coalesce((j ->> 'applied_at')::timestamptz, now())
  )
  returning * into saved;
  return to_jsonb(saved);
end $$;

/**
 * 적용 하나를 통째로 되돌린다 (mock undoApplyJob과 같은 순서).
 * 돌려주는 값: 지운 그림의 Storage 경로 — Storage 파일은 SQL에서 지울 수 없어 호출하는 쪽이 지운다.
 */
create function public.undo_apply_job(p_job_id uuid) returns text[]
language plpgsql set search_path = '' as $$
declare
  job public.ai_apply_jobs;
  c jsonb;
  node_ids uuid[];
  block_ids uuid[];
  rev_ids uuid[];
  quiz_ids uuid[];
  asset_ids uuid[];
  paths text[];
begin
  select * into job from public.ai_apply_jobs where id = p_job_id for update;
  if not found then
    raise exception '적용 기록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  if job.undone_at is not null then
    return '{}';
  end if;
  c := job.created_ids;
  node_ids := array(select jsonb_array_elements_text(coalesce(c -> 'nodes', '[]'::jsonb))::uuid);
  block_ids := array(select jsonb_array_elements_text(coalesce(c -> 'blocks', '[]'::jsonb))::uuid);
  rev_ids := array(select jsonb_array_elements_text(coalesce(c -> 'revisions', '[]'::jsonb))::uuid);
  quiz_ids := array(select jsonb_array_elements_text(coalesce(c -> 'quizzes', '[]'::jsonb))::uuid);
  asset_ids := array(select jsonb_array_elements_text(coalesce(c -> 'assets', '[]'::jsonb))::uuid);

  -- 기존 블록에 올린 리비전은 이전 리비전으로 포인터를 되돌린다
  update public.content_blocks b set current_revision_id = r.base_revision_id
  from public.block_revisions r
  where r.id = any (rev_ids) and not (r.block_id = any (block_ids))
    and b.id = r.block_id and b.current_revision_id = r.id and r.base_revision_id is not null;

  delete from public.block_revisions where id = any (rev_ids) and not (block_id = any (block_ids));
  delete from public.content_blocks where id = any (block_ids); -- 리비전은 cascade
  delete from public.nodes where id = any (node_ids);          -- 자식·블록은 cascade
  perform public.remove_quizzes(quiz_ids);

  select coalesce(array_agg(storage_path), '{}') into paths from public.assets where id = any (asset_ids);
  delete from public.assets where id = any (asset_ids);

  if job.action = 'UPGRADE_FROM_LECTURE' and job.payload ->> 'lectureSessionId' is not null then
    update public.lecture_sessions set applied_at = null
    where id = (job.payload ->> 'lectureSessionId')::uuid and subject_id = job.subject_id;
  end if;

  update public.ai_apply_jobs set undone_at = now() where id = p_job_id;
  return paths;
end $$;

-- ───────────────────────────────────────────────────────────
-- 13. 권한 — 익명 로그인 사용자도 authenticated 역할이다. anon(로그인 전)은 아무것도 못 한다
-- ───────────────────────────────────────────────────────────

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.get_snapshot(uuid),
  public.delete_node(uuid),
  public.save_revision(uuid, text, text[], text, uuid),
  public.create_postit(uuid, text, text[]),
  public.apply_plan(jsonb),
  public.undo_apply_job(uuid),
  public.is_subject_owner(uuid),
  public.can_read_subject(uuid),
  public.node_subject(uuid),
  public.block_subject(uuid),
  public.quiz_subject(uuid),
  public.quiz_has_attempts(uuid),
  public.storage_path_subject(text),
  public.remove_quizzes(uuid[])
to authenticated;

-- ───────────────────────────────────────────────────────────
-- 14. Storage — 비공개 버킷 assets. 경로 "<subject_id>/<asset_id>", URL은 서명해서 만든다
-- ───────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assets', 'assets', false, 10485760, array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/svg+xml'])
on conflict (id) do nothing;

create policy assets_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'assets' and public.can_read_subject(public.storage_path_subject(name)));
create policy assets_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'assets' and public.is_subject_owner(public.storage_path_subject(name)));
create policy assets_objects_update on storage.objects for update to authenticated
  using (bucket_id = 'assets' and public.is_subject_owner(public.storage_path_subject(name)))
  with check (bucket_id = 'assets' and public.is_subject_owner(public.storage_path_subject(name)));
create policy assets_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'assets' and public.is_subject_owner(public.storage_path_subject(name)));
