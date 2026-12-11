-- 공개 신청의 검토 기록 (2026-12-11, 수업 8주차 "승인 워크플로우 · 검토 기록")
--
-- 문제: 공개 신청은 subjects.publish_requested_at 한 칸뿐이라, 승인 · 거절하면 그 칸이 비워지고
--       "누가 언제 승인 · 거절했는지 · 관리자 누가 내렸는지"가 어디에도 남지 않았다. 거절당한 흔적도 사라졌다.
-- 방법: 검토마다 한 줄씩 쌓는 기록 표 + 과목 상태 바꾸기와 기록 넣기를 한 번에 하는 DB 함수(트랜잭션).
--   - 과목 칸으로 두지 않고 표로 둔 이유: 과목 행은 읽는 사람 모두에게 통째로 간다(get_snapshot의 to_jsonb(s)) —
--     검토자 id가 학생 화면까지 가지 않게. 그리고 칸은 마지막 한 번만 남지만 표는 거절 → 재신청 → 승인이 다 남는다.
--   - 함수가 과목 행을 잠그므로(for update) 관리자 둘이 동시에 눌러도 기록은 한 줄이다.
-- 기록은 서버(service_role)만 넣고 읽는다. 고치기 · 지우기 권한은 주지 않는다(과목을 지우면 함께 지워진다).

create table if not exists public.subject_publish_reviews (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  -- 검토한 관리자. 계정이 지워져도 기록은 남는다
  reviewer_id uuid references auth.users (id) on delete set null,
  -- approved 승인 · rejected 거절 · taken_down 관리자가 내리고 잠금 · unlocked 잠금 풀기
  decision text not null check (decision in ('approved', 'rejected', 'taken_down', 'unlocked')),
  -- 승인 · 거절한 그 신청이 들어온 시각 (내리기 · 잠금 풀기는 비어 있을 수 있다)
  requested_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists subject_publish_reviews_subject_idx on public.subject_publish_reviews (subject_id, created_at desc);

-- 정책 없음 = 브라우저(anon · authenticated)는 아무것도 못 한다. 서버는 넣기 · 읽기만
alter table public.subject_publish_reviews enable row level security;
revoke all on table public.subject_publish_reviews from anon, authenticated;
revoke all on table public.subject_publish_reviews from service_role;
grant select, insert on table public.subject_publish_reviews to service_role;

-- 검토 한 번 = 과목 상태 바꾸기 + 기록 한 줄, 둘 다 되거나 둘 다 안 된다.
-- 서버가 확인한 사람(req.auth.id)을 p_reviewer_id로 넘긴다. 함수도 활성 관리자인지 다시 본다(두 번째 겹).
create or replace function public.review_publish(p_subject_id uuid, p_reviewer_id uuid, p_decision text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.subjects;
begin
  if p_decision is null or p_decision not in ('approved', 'rejected', 'taken_down', 'unlocked') then
    raise exception '검토 결과가 올바르지 않습니다' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_reviewer_id and is_active and user_type = 'admin') then
    raise exception 'REVIEWER_NOT_ADMIN' using errcode = '42501';
  end if;
  select * into s from public.subjects where id = p_subject_id for update;
  if not found then
    raise exception 'SUBJECT_NOT_FOUND';
  end if;
  -- 승인 · 거절은 기다리는 신청에만 (이미 처리했거나 주인이 취소했으면 기록도 남기지 않는다)
  if p_decision in ('approved', 'rejected') and (s.publish_requested_at is null or s.published or s.publish_locked) then
    raise exception 'PUBLISH_NOT_PENDING';
  end if;

  insert into public.subject_publish_reviews (subject_id, reviewer_id, decision, requested_at)
  values (s.id, p_reviewer_id, p_decision, s.publish_requested_at);

  update public.subjects set
    published = case p_decision when 'approved' then true when 'taken_down' then false else published end,
    publish_locked = case p_decision when 'taken_down' then true when 'unlocked' then false else publish_locked end,
    publish_requested_at = case when p_decision = 'unlocked' then publish_requested_at else null end
  where id = s.id
  returning * into s;
  return to_jsonb(s);
end $$;

revoke execute on function public.review_publish(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.review_publish(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
