-- 결제 주문 (11주차 "수익화" — 토스페이먼츠 테스트 결제, 2026-12-11)
--
-- 왜 표가 필요한가: 결제창에서 돌아온 주소에는 금액이 붙어 오는데, 그 값은 브라우저가 고칠 수 있다.
-- 그래서 주문을 만들 때 서버가 정한 금액을 여기 적어 두고, 승인하기 전에 돌아온 금액과 견준다(다르면 거절).
-- 카드 번호 같은 결제 수단 정보는 받지도 저장하지도 않는다 — 결제창은 토스페이먼츠의 화면이다.

create table if not exists public.payment_orders (
  -- 서버가 만든 주문 번호(추측할 수 없는 값). 토스페이먼츠에 그대로 간다
  order_id text primary key check (order_id ~ '^[A-Za-z0-9_-]{6,64}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('plus', 'pro')),
  -- 주문을 만들 때의 요금제 값(원). 나중에 값이 바뀌어도 이 주문은 이 금액이다
  amount integer not null check (amount > 0),
  -- ready: 결제창을 연 상태 · paid: 승인되어 이용권이 켜짐 · canceled: 결제가 취소되어 이용권을 끝냄
  status text not null default 'ready' check (status in ('ready', 'paid', 'canceled')),
  -- 토스페이먼츠의 결제 키. 한 결제가 두 주문에 쓰이지 않게 unique
  payment_key text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists payment_orders_user_idx on public.payment_orders (user_id, created_at desc);

alter table public.payment_orders enable row level security;
-- 브라우저는 이 표에 닿지 않는다(정책이 읽기 하나뿐이고 권한도 없다). 서버(service_role)만 읽고 쓴다
drop policy if exists payment_orders_own_read on public.payment_orders;
create policy payment_orders_own_read on public.payment_orders for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on table public.payment_orders from anon, authenticated;
grant select, insert, update on table public.payment_orders to service_role;

-- 승인된 주문으로 이용권을 켠다. 같은 주문으로 두 번 불려도(승인 요청이 두 번 · 웹훅과 겹침) 이용권은 한 줄.
-- 주문 줄을 잠그고(for update) 상태를 본 뒤 바꾸므로, 동시에 두 요청이 와도 하나만 켠다.
-- 같은 요금제를 미리 이어서 사면 지금 이용권이 끝나는 때부터 시작한다(남은 날을 버리지 않게).
create or replace function public.grant_pass(p_order_id text, p_payment_key text, p_days integer)
returns table (granted boolean, pass_plan text, pass_ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.payment_orders%rowtype;
  v_start timestamptz;
  v_end timestamptz;
begin
  if p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'days out of range' using errcode = '22023';
  end if;
  select * into o from public.payment_orders where order_id = p_order_id for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if o.status = 'paid' then
    return query select false, s.plan, s.ends_at from public.subscriptions s where s.order_id = p_order_id;
    return;
  end if;
  if o.status <> 'ready' then
    raise exception 'order is not payable' using errcode = '22023';
  end if;
  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.subscriptions s
    where s.user_id = o.user_id and s.plan = o.plan and s.ends_at > now();
  v_end := v_start + make_interval(days => p_days);
  insert into public.subscriptions (user_id, plan, starts_at, ends_at, order_id)
    values (o.user_id, o.plan, v_start, v_end, o.order_id);
  update public.payment_orders set status = 'paid', payment_key = p_payment_key, paid_at = now() where order_id = p_order_id;
  return query select true, o.plan, v_end;
end;
$$;

-- 결제가 취소되면(토스페이먼츠 화면에서 환불) 그 주문의 이용권을 지금 끝낸다. 줄은 지우지 않는다(기록).
-- 서버에는 취소 주소가 없다 — 취소는 웹훅으로만 알게 되고, 서버는 토스페이먼츠에 다시 물어 확인한 뒤 이것을 부른다.
create or replace function public.revoke_pass(p_order_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.payment_orders%rowtype;
begin
  select * into o from public.payment_orders where order_id = p_order_id for update;
  if not found or o.status <> 'paid' then
    return false;
  end if;
  update public.subscriptions
    set ends_at = greatest(now(), starts_at + interval '1 second')
    where order_id = p_order_id and ends_at > now();
  update public.payment_orders set status = 'canceled' where order_id = p_order_id;
  return true;
end;
$$;

revoke all on function public.grant_pass(text, text, integer) from public, anon, authenticated;
revoke all on function public.revoke_pass(text) from public, anon, authenticated;
grant execute on function public.grant_pass(text, text, integer) to service_role;
grant execute on function public.revoke_pass(text) to service_role;

notify pgrst, 'reload schema';
