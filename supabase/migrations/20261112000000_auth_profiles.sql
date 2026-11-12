-- 로그인 · 승인 · 열람 (D1, 2026-11-12) — 근거: docs/AUTH.md
--
-- 흐름: 가입(auth.users) → 트리거가 profiles 행(pending) → 관리자 승인(review_access_request) → approved
-- - 승인된 사용자는 "공개한(published) 과목"을 읽고, 자기 기록(풀이·메모·펜·포스트잇)만 쓴다.
-- - 이 파일은 더하기만 한다. 지금 사이트(익명 계정이 과목 주인)의 쓰기는 그대로 둔다.
--   쓰기를 관리자만으로 좁히는 것은 다음 파일(20261112010000_admin_writes.sql)이며, 과목을 관리자 계정으로 옮긴 뒤에 올린다.

-- ───────────────────────────────────────────────────────────
-- 1. profiles — auth.users와 1:1
-- ───────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'user' check (role in ('admin', 'user')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists profiles_status_idx on public.profiles (status, created_at);

-- 가입하면 profiles 행을 만든다. definer: 가입하는 사람은 아직 profiles에 쓸 권한이 없다
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 이미 있는 계정(지금까지의 익명 계정 포함)도 행을 만들어 둔다. 모두 pending
insert into public.profiles (id, email, display_name)
select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
on conflict (id) do nothing;

-- ───────────────────────────────────────────────────────────
-- 2. 권한 도우미 (definer: 정책 안에서 profiles를 다시 RLS로 걸면 재귀)
-- ───────────────────────────────────────────────────────────

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'approved');
$$;

-- ───────────────────────────────────────────────────────────
-- 3. profiles RLS — 본인 행과(관리자는 전부) 읽기만. 역할·상태는 승인 함수로만 바뀐다
-- ───────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

-- 스스로 role = 'admin'으로 바꾸지 못하게 쓰기 권한 자체를 뺀다
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- ───────────────────────────────────────────────────────────
-- 4. 과목 공개 — 관리자가 과목마다 켠다. 켠 과목만 승인된 사용자가 읽는다
-- ───────────────────────────────────────────────────────────

alter table public.subjects add column if not exists published boolean not null default false;

create or replace function public.can_read_subject(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.subjects s
    where s.id = sid
      and (s.owner_id = auth.uid() or s.visibility = 'public' or (s.published and public.is_approved()))
  );
$$;

drop policy if exists subjects_read on public.subjects;
create policy subjects_read on public.subjects for select to authenticated
  using (owner_id = (select auth.uid()) or visibility = 'public' or (published and public.is_approved()));

-- 달력(휴강·보강)은 스냅숏에 들어가므로 읽기는 과목을 읽을 수 있는 사람까지. 쓰기는 그대로 주인만
drop policy if exists class_events_read on public.class_events;
create policy class_events_read on public.class_events for select to authenticated
  using (public.can_read_subject(subject_id));

-- ───────────────────────────────────────────────────────────
-- 5. user_notes — 열람자의 포스트잇 (사용자 기록. 콘텐츠 블록과 섞지 않는다)
-- ───────────────────────────────────────────────────────────

create table if not exists public.user_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  node_id uuid references public.nodes (id) on delete cascade,
  block_id uuid references public.content_blocks (id) on delete set null,
  markdown text not null check (char_length(markdown) between 1 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_notes_user_subject_idx on public.user_notes (user_id, subject_id);

alter table public.user_notes enable row level security;
drop policy if exists user_notes_own on public.user_notes;
create policy user_notes_own on public.user_notes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_read_subject(subject_id));
grant select, insert, update, delete on public.user_notes to authenticated;
grant all on public.user_notes to service_role;

-- ───────────────────────────────────────────────────────────
-- 6. 승인 · 거절 — 한 트랜잭션. 관리자 확인 + 현재 상태 확인. 같은 요청이 두 번 와도 결과는 한 번만
-- ───────────────────────────────────────────────────────────

-- Express 서버(secret 키)만 부른다. 서버는 auth.uid()가 없으므로 검증한 관리자 id(req.auth.id)를 넘긴다
create or replace function public.review_access_request(p_reviewer_id uuid, p_user_id uuid, p_decision text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception '승인 또는 거절만 할 수 있습니다' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_reviewer_id and role = 'admin' and status = 'approved') then
    raise exception '관리자만 승인할 수 있습니다' using errcode = '42501';
  end if;
  if p_reviewer_id = p_user_id then
    raise exception '자기 계정은 승인·거절할 수 없습니다' using errcode = '22023';
  end if;

  -- 같은 사람을 동시에 두 번 처리하지 않게 행을 잠근다
  select * into target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception '가입 요청을 찾지 못했습니다' using errcode = 'P0002';
  end if;

  -- 이미 그 상태면 바꾸지 않고 그대로 돌려준다 (중복 요청)
  if target.status = p_decision then
    return jsonb_build_object('profile', to_jsonb(target), 'changed', false);
  end if;

  update public.profiles
    set status = p_decision, reviewed_by = p_reviewer_id, reviewed_at = now()
    where id = p_user_id
    returning * into target;
  return jsonb_build_object('profile', to_jsonb(target), 'changed', true);
end $$;

-- 새 함수는 기본으로 public이 실행할 수 있다 → 브라우저(anon·authenticated)에서 못 부르게
revoke execute on function public.review_access_request(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.review_access_request(uuid, uuid, text) to service_role;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_approved(), public.is_admin() from public, anon;
grant execute on function public.is_approved(), public.is_admin() to authenticated, service_role;
