-- 미리 승인 명단: 관리자가 이메일을 넣어 두면, 그 사람이 처음 로그인할 때 서버가 열람 권한(access_grants)을 만든다.
-- 열람 신청 → 승인을 건너뛰는 것뿐이고, 관리자 권한(🪄·고치기)과는 관계없다. 표만 추가.
create table if not exists public.access_invites (
  email text primary key check (email = lower(email)),
  invited_by uuid references public.profiles(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.access_invites enable row level security;
revoke all on table public.access_invites from anon, authenticated;
grant select, insert, update, delete on table public.access_invites to service_role;
