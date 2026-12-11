-- AI에게 물어보기: 하루 사용 횟수 (11주차 "서버 제한 — 일정 시간 내 호출 횟수", 2026-12-11)
--
-- 왜 DB에 세나: AI 호출은 부를 때마다 토큰 요금이 든다. 서버 메모리에 세면 Render 무료 서버가 잠들었다 깰 때마다 0으로 돌아가
-- 하루 한도가 뚫린다. 그래서 사람 · 날짜마다 한 줄로 DB에 센다. 하루의 경계는 한국 시간 자정.
-- 한도 숫자(무료 5 · 플러스 30 · 프로 500)는 여기 없다 — 서버(config/plans.ts)가 그 사람 요금제의 값을 p_limit로 넘긴다.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;
-- 브라우저는 못 닿는다(쓰기 정책 없음 = 스스로 횟수를 되돌릴 수 없다). 읽기 정책은 권한을 잘못 열었을 때의 두 번째 겹
drop policy if exists ai_usage_own_read on public.ai_usage;
create policy ai_usage_own_read on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on table public.ai_usage from anon, authenticated;
grant select, insert, update on table public.ai_usage to service_role;

-- 한 번 쓰기: "지금 몇 번인지 읽고 → 한도 안이면 +1"을 문장 하나로 한다.
-- 따로 읽고 따로 쓰면, 버튼을 동시에 여러 번 누른 요청들이 모두 "아직 4번"을 읽고 다 같이 통과한다(한도 5번인데 8번).
-- insert … on conflict do update … where 는 그 줄을 잠그고 조건을 다시 보므로 동시에 와도 한도를 넘지 않는다.
-- ok = false면 한도에 찬 것(아무것도 바뀌지 않았다). used = 지금까지 쓴 횟수.
create or replace function public.take_ai_use(p_user_id uuid, p_limit integer)
returns table (use_day date, used integer, ok boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Seoul')::date;
  v_used integer;
begin
  if p_limit >= 1 then
    insert into public.ai_usage as u (user_id, day, count) values (p_user_id, v_day, 1)
    on conflict (user_id, day) do update set count = u.count + 1 where u.count < p_limit
    returning u.count into v_used;
  end if;
  if v_used is not null then
    return query select v_day, v_used, true;
  else
    return query select v_day, coalesce((select u.count from public.ai_usage u where u.user_id = p_user_id and u.day = v_day), 0), false;
  end if;
end;
$$;

-- 되돌리기: AI가 답을 주지 못했으면(시간 초과 · 제공사 오류) 방금 센 한 번을 돌려준다. 0 아래로는 내려가지 않는다.
-- 날짜를 받는 이유: 자정 직전에 세고 자정 뒤에 실패하면 어제 줄을 돌려줘야 한다.
create or replace function public.return_ai_use(p_user_id uuid, p_day date)
returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set count = greatest(count - 1, 0) where user_id = p_user_id and day = p_day;
$$;

revoke all on function public.take_ai_use(uuid, integer) from public, anon, authenticated;
revoke all on function public.return_ai_use(uuid, date) from public, anon, authenticated;
grant execute on function public.take_ai_use(uuid, integer) to service_role;
grant execute on function public.return_ai_use(uuid, date) to service_role;

notify pgrst, 'reload schema';
