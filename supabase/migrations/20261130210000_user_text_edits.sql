-- 내 화면 글 (2026-11-30): 남의 과목 글을 내 화면에서만 고친다 — 사용자 기록이라 콘텐츠(리비전)와 따로 둔다.
-- 과목 주인의 ✏️는 지금처럼 공식 글(리비전)을 고치고, 다른 사람은 이 표에 자기 것만 쌓는다.
-- 블록 글(markdown) 또는 목차 이름(label) 중 하나. 원래 글이 바뀌어도 내 것은 그대로, 블록·노드가 지워지면 함께 사라진다.
create table public.user_text_edits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  block_id uuid references public.content_blocks (id) on delete cascade,
  node_id uuid references public.nodes (id) on delete cascade,
  text text not null check (char_length(text) <= 200000),
  updated_at timestamptz not null default now(),
  check ((block_id is null) <> (node_id is null))
);
create unique index user_text_edits_block_uq on public.user_text_edits (user_id, block_id) where block_id is not null;
create unique index user_text_edits_node_uq on public.user_text_edits (user_id, node_id) where node_id is not null;
create index user_text_edits_user_subject_idx on public.user_text_edits (user_id, subject_id);

alter table public.user_text_edits enable row level security;
create policy user_text_edits_own on public.user_text_edits for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_read_subject(subject_id));
