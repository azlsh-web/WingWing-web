-- 누구나 만들기 · 공개 신청 · 🔍 공개 과목 담기 (2026-12-08 DECISIONS 202 · 205, 묶음 2)
--
-- 1) 공개는 주인이 켜지 않고 신청 → 관리자 승인. 신청 중 = publish_requested_at이 있고 published = false.
--    승인하면 published = true · 신청 시각 비움, 거절·취소하면 신청 시각만 비운다. 서버만 바꾸는 칸(SERVER_COLUMNS).
-- 2) 공개 과목은 홈에 자동으로 뜨지 않는다. 사람마다 담은 과목만(subject_shelf). 읽는 권한(can_read_subject)은 그대로 —
--    담기는 "홈에 띄우기"만 정한다.
-- 3) 이미 쓰던 사람들의 홈이 비지 않게, 지금 계정이 있고 볼 수 있는 사람(아주대 · 관리자)에게 지금 공개 과목을 담아 준다.
--    지금 공개된 과목은 승인된 것으로 본다(published 그대로). 옛 만들기 권한 표(access_grants 등)는 남기고 안 쓴다.

-- 0) 누구나 만들기: DB의 "승인됨"(is_approved)도 서버 canView와 같게 — 관리자이거나 활성 아주대 계정.
--    예전엔 access_grants 행이 있어야 했다. is_subject_owner(apply_plan 등 주인 쓰기)와 can_read_subject가 이 함수를 쓴다.
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and lower(coalesce(p.email, '')) like '%@ajou.ac.kr'
  );
$$;
revoke execute on function public.is_approved() from public, anon;
grant execute on function public.is_approved() to authenticated, service_role;

alter table public.subjects add column if not exists publish_requested_at timestamptz;

create table if not exists public.subject_shelf (
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, subject_id)
);
create index if not exists subject_shelf_subject_idx on public.subject_shelf (subject_id);

alter table public.subject_shelf enable row level security;
-- 본인 행만, 읽을 수 있는 과목에만. 브라우저는 표에 직접 닿지 않는다(browser_lockdown) — 정책은 두 번째 겹
drop policy if exists subject_shelf_own on public.subject_shelf;
create policy subject_shelf_own on public.subject_shelf for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_read_subject(subject_id));
revoke all on table public.subject_shelf from anon, authenticated;
grant select, insert, update, delete on table public.subject_shelf to service_role;

-- 지금 홈 그대로: 볼 수 있는 사람마다 남의 공개 과목을 담아 둔다 (필요 없으면 각자 뺀다)
insert into public.subject_shelf (user_id, subject_id)
select p.id, s.id
from public.profiles p
join auth.users u on u.id = p.id
join public.subjects s on s.published and s.owner_id <> p.id
where p.is_active
  and (p.user_type = 'admin' or lower(coalesce(p.email, '')) like '%@ajou.ac.kr')
on conflict do nothing;

notify pgrst, 'reload schema';
