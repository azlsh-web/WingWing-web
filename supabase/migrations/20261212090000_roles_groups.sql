-- 역할 층 나누기 (2026-12-12, DECISIONS) — 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생
--
-- 문제: 역할이 납작했다(관리자 · 주인 · 학생). 과목은 주인 한 명만 고칠 수 있어서 친구와 한 과목을 같이 만들 수 없었고,
--       남에게 보이는 길은 "공개 신청 → 관리자 승인" 하나뿐이라 스터디 몇 명끼리만 보려 해도 관리자를 거쳐야 했다.
-- 방법:
--   1) 과목 안: subject_members(함께 만드는 사람). 고치기(🪄 · 목차 · 글 · 자료 · 시험)는 주인과 같고,
--      주인 일(지우기 · 공개 신청 · 과목 정보 · 사람 관리)은 못 한다 — 그 구분은 서버(requireEdit / requireOwn)가 한다.
--   2) 과목 위: study_groups(자유 그룹, 만든 사람 = 담당) + study_group_members. 과목 주인이 내 과목을 그룹에 넣으면
--      공개 승인 없이 그 그룹 사람들에게 보인다(읽기만). 담당은 사람을 넣고 빼고, 그룹에서 과목을 뺄 수 있다.
-- 서버(service_role)만 읽고 쓴다. 브라우저 역할은 권한이 없다(browser_lockdown과 같은 방식).

create table if not exists public.subject_members (
  subject_id uuid not null references public.subjects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 지금은 하나뿐. 나중에 "보기만 하는 사람" 같은 층이 생기면 여기에 더한다
  role text not null default 'editor' check (role in ('editor')),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (subject_id, user_id)
);
create index if not exists subject_members_user_idx on public.subject_members (user_id);

create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 40),
  leader_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists study_groups_leader_idx on public.study_groups (leader_id);

-- 담당도 한 줄 가진다 — "이 그룹 사람인가"를 한 표로 본다
create table if not exists public.study_group_members (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists study_group_members_user_idx on public.study_group_members (user_id);

-- 과목 하나는 그룹 하나에만. 그룹을 지우면 과목은 남고 그룹 칸만 빈다
alter table public.subjects add column if not exists group_id uuid references public.study_groups (id) on delete set null;
create index if not exists subjects_group_idx on public.subjects (group_id);

-- 정책 없음 = 브라우저(anon · authenticated)는 아무것도 못 한다. 서버만
alter table public.subject_members enable row level security;
alter table public.study_groups enable row level security;
alter table public.study_group_members enable row level security;
revoke all on table public.subject_members from anon, authenticated;
revoke all on table public.study_groups from anon, authenticated;
revoke all on table public.study_group_members from anon, authenticated;
grant select, insert, update, delete on table public.subject_members to service_role;
grant select, insert, update, delete on table public.study_groups to service_role;
grant select, insert, update, delete on table public.study_group_members to service_role;

-- DB 함수의 "고칠 수 있나"(apply_plan · save_revision · delete_node · create_postit · undo_apply_job)도 서버와 같게:
-- 주인이거나 함께 만드는 사람. 이름은 그대로 둔다 — 부르는 함수 다섯을 다시 쓰지 않으려고(뜻은 "고칠 수 있는 사람")
create or replace function public.is_subject_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_approved() and (
    exists (select 1 from public.subjects where id = sid and owner_id = auth.uid())
    or exists (select 1 from public.subject_members where subject_id = sid and user_id = auth.uid())
  );
$$;

-- 읽기: 주인 · 공개 과목(볼 수 있는 사람) · 함께 만드는 사람 · 과목이 든 그룹의 사람
create or replace function public.can_read_subject(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subjects s
    where s.id = sid
      and (
        s.owner_id = auth.uid() or s.visibility = 'public' or (s.published and public.is_approved())
        or (public.is_approved() and exists (select 1 from public.subject_members m where m.subject_id = s.id and m.user_id = auth.uid()))
        or (public.is_approved() and s.group_id is not null
            and exists (select 1 from public.study_group_members g where g.group_id = s.group_id and g.user_id = auth.uid()))
      )
  );
$$;

notify pgrst, 'reload schema';
