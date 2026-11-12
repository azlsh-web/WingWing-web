-- 콘텐츠 쓰기는 승인된 관리자만 (D1, 2026-11-12)
--
-- ⚠ 과목을 관리자 계정으로 옮긴 뒤에 올린다 (docs/AUTH.md "기존 데이터 이전").
--   먼저 올리면 지금 익명 계정 주인은 자기 과목을 못 고친다.
-- 읽기는 그대로(주인·public·published+승인). 자기 기록(풀이·메모·펜·포스트잇)은 본인 것만 — 바꾸지 않는다.

-- 콘텐츠 표의 쓰기 정책·apply_plan·storage 정책이 모두 이 함수를 거친다 → 여기 한 곳에서 "관리자"를 더한다
create or replace function public.is_subject_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin()
     and exists (select 1 from public.subjects where id = sid and owner_id = auth.uid());
$$;

-- subjects와 class_events는 정책에 주인 확인이 직접 들어 있다
drop policy if exists subjects_insert on public.subjects;
create policy subjects_insert on public.subjects for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_admin());
drop policy if exists subjects_update on public.subjects;
create policy subjects_update on public.subjects for update to authenticated
  using (owner_id = (select auth.uid()) and public.is_admin())
  with check (owner_id = (select auth.uid()) and public.is_admin());
drop policy if exists subjects_delete on public.subjects;
create policy subjects_delete on public.subjects for delete to authenticated
  using (owner_id = (select auth.uid()) and public.is_admin());

drop policy if exists class_events_own on public.class_events;
create policy class_events_own on public.class_events for all to authenticated
  using (public.is_subject_owner(subject_id))
  with check (public.is_subject_owner(subject_id));
