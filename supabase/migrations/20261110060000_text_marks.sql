-- 펜툴 표시(형광펜·밑줄) — 사용자 기록. 콘텐츠와 따로 둔다 (2026-11-10)
create table public.text_marks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  block_id uuid not null references public.content_blocks (id) on delete cascade,
  quote text not null check (char_length(quote) between 1 and 2000),
  occurrence integer not null default 0 check (occurrence >= 0),
  style text not null check (style in ('highlight', 'underline')),
  color text not null check (color in ('yellow', 'green', 'blue', 'pink')),
  created_at timestamptz not null default now()
);
create index text_marks_user_subject_idx on public.text_marks (user_id, subject_id);
create index text_marks_block_idx on public.text_marks (block_id);

alter table public.text_marks enable row level security;
create policy text_marks_own on public.text_marks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_read_subject(subject_id));
