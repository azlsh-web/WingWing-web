-- ✏️ 내 버전 (2026-12-02 사용자 결정): 누구 과목이든 ✏️는 내 화면 글만 고치고, 고칠 때마다 내 버전으로 쌓인다.
-- user_text_edits = 지금 내가 보는 글(자리마다 하나), 이 표 = 지금까지 저장한 글 전부(한 자리에 최근 100개). 공식 글(리비전)은 건드리지 않는다.
create table public.user_text_edit_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  block_id uuid references public.content_blocks (id) on delete cascade,
  node_id uuid references public.nodes (id) on delete cascade,
  text text not null check (char_length(text) <= 200000),
  created_at timestamptz not null default now(),
  check ((block_id is null) <> (node_id is null))
);
create index user_text_edit_versions_block_idx on public.user_text_edit_versions (user_id, block_id, created_at desc) where block_id is not null;
create index user_text_edit_versions_node_idx on public.user_text_edit_versions (user_id, node_id, created_at desc) where node_id is not null;

alter table public.user_text_edit_versions enable row level security;
-- 본인 것만 읽는다. 쓰는 것은 아래 트리거(서버 service_role)뿐
create policy user_text_edit_versions_own on public.user_text_edit_versions for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on table public.user_text_edit_versions from anon, authenticated;
grant select, insert, update, delete on table public.user_text_edit_versions to service_role;

-- 저장과 기록이 따로 놀지 않게 DB가 같은 트랜잭션에서 남긴다. 바로 앞 버전과 같은 글은 또 쌓지 않는다
create function public.keep_text_edit_version() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.text is not distinct from (
    select v.text from public.user_text_edit_versions v
    where v.user_id = new.user_id and v.block_id is not distinct from new.block_id and v.node_id is not distinct from new.node_id
    order by v.created_at desc limit 1
  ) then return null; end if;
  insert into public.user_text_edit_versions (user_id, subject_id, block_id, node_id, text, created_at)
  values (new.user_id, new.subject_id, new.block_id, new.node_id, new.text, clock_timestamp());
  delete from public.user_text_edit_versions where id in (
    select v.id from public.user_text_edit_versions v
    where v.user_id = new.user_id and v.block_id is not distinct from new.block_id and v.node_id is not distinct from new.node_id
    order by v.created_at desc offset 100
  );
  return null;
end $$;
revoke execute on function public.keep_text_edit_version() from public, anon, authenticated;
create trigger keep_text_edit_version after insert or update of text on public.user_text_edits
  for each row execute function public.keep_text_edit_version();

-- 주인이 지금까지 공식 글을 고치며 쌓은 예전 글 → 주인의 버전으로 (🕘에서 계속 꺼낼 수 있게). 지금 공식 글은 '원래 글'로 보인다
insert into public.user_text_edit_versions (user_id, subject_id, block_id, text, created_at)
select s.owner_id, s.id, r.block_id, r.markdown, r.created_at
from public.block_revisions r
join public.content_blocks b on b.id = r.block_id and b.current_revision_id <> r.id and b.kind <> 'postit'
join public.nodes n on n.id = b.node_id
join public.subjects s on s.id = n.subject_id
where char_length(r.markdown) <= 200000;
-- 이미 내 화면에 고쳐 둔 글 → 첫 버전
insert into public.user_text_edit_versions (user_id, subject_id, block_id, node_id, text, created_at)
select user_id, subject_id, block_id, node_id, text, updated_at from public.user_text_edits;

notify pgrst, 'reload schema';
