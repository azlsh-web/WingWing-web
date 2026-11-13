-- 닉네임 · 문제 신고 (2026-11-13 사용자 결정)
-- 친구가 만든 문제는 승인 없이 바로 모두에게(share = shared) 보이고 "✍️ 닉네임"이 붙는다. 대신 누구나 🚩 신고할 수 있고 관리자가 내린다.

-- 닉네임: 다른 사람에게 보이는 이름 (실명 name은 관리자만). 처음 로그인할 때 정한다
alter table public.profiles add column if not exists nickname text
  check (nickname is null or char_length(nickname) between 2 and 16);

-- 문제 신고: 누가 · 어느 문제 · 왜. 관리자가 내리거나(문제 retired) 닫는다(resolved_at)
create table if not exists public.quiz_reports (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '' check (char_length(message) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution text check (resolution is null or resolution in ('retired', 'dismissed'))
);
create index if not exists quiz_reports_open_idx on public.quiz_reports (quiz_id) where resolved_at is null;
alter table public.quiz_reports enable row level security;
revoke all on table public.quiz_reports from anon, authenticated;
grant select, insert, update, delete on table public.quiz_reports to service_role;

-- 이미 만든 친구 문제(나만·신청 중)는 바로 공유로
update public.quizzes set share = 'shared' where author_id is not null and share in ('private', 'requested');
