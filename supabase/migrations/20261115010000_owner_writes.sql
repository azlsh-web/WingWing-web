-- 친구도 자기 과목을 만들고 자기 과목에만 반영한다 (L3 🪄 v2, 2026-11-15 DECISIONS)
--
-- 지금까지: 콘텐츠 쓰기(apply_plan·save_revision 등 DB 함수, storage)는 "관리자이면서 주인"만(20261112050000_admin_writes).
-- 이제: "주인이면서 열람 승인된 사람"(관리자는 늘 승인됨). 남의 과목은 관리자도 못 고친다 — 관리자는 공개 내리기만(서버).
-- 친구 과목은 기본 비공개(published = false)이고 주인이 켠다. 관리자가 내리면 publish_locked = true가 되어 주인이 다시 못 켠다.
-- 브라우저 직접 접근은 잠겨 있어(20261112060000_browser_lockdown) 정책보다 DB 함수 안의 is_subject_owner가 실제 문이다.

create or replace function public.is_subject_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_approved()
     and exists (select 1 from public.subjects where id = sid and owner_id = auth.uid());
$$;

drop policy if exists subjects_insert on public.subjects;
create policy subjects_insert on public.subjects for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_approved());
drop policy if exists subjects_update on public.subjects;
create policy subjects_update on public.subjects for update to authenticated
  using (owner_id = (select auth.uid()) and public.is_approved())
  with check (owner_id = (select auth.uid()) and public.is_approved());
drop policy if exists subjects_delete on public.subjects;
create policy subjects_delete on public.subjects for delete to authenticated
  using (owner_id = (select auth.uid()) and public.is_approved());

-- 관리자가 공개를 내린 과목: 주인이 다시 켜지 못한다 (관리자가 다시 풀 수 있다)
alter table public.subjects add column if not exists publish_locked boolean not null default false;

-- 🪄 만들기 작업대: 과목마다 하나. 다른 날·다른 기기에서 이어 하도록 중간 결과를 둔다
--   data = { processed: 가공 데이터(장·쪽 범위·pageOffset·스캔 쪽 글·그림 위치·기출), results: 장마다 쓰기로 한 결과 파일(뼈대·펫쌤·강조·문제), runs: 맡긴 기록 }
--   (로컬 도구의 과목/<과목>/Work/와 같은 역할). 원본 파일은 materials, 자른 그림은 assets에 둔다. 서버(secret 키)만 읽고 쓴다
create table if not exists public.magic_workbench (
  subject_id uuid primary key references public.subjects(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.magic_workbench enable row level security;
revoke all on table public.magic_workbench from anon, authenticated;
grant select, insert, update, delete on table public.magic_workbench to service_role;

notify pgrst, 'reload schema';
