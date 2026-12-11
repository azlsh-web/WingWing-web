-- 요금제 이용권 (11주차 "수익화", 2026-12-11): 무료 / 플러스 / 프로. 한 번 결제 = 30일 이용권 한 줄.
--
-- 왜 표가 필요한가: AI 호출 · 저장 공간 · 과목 수는 실제로 비용이 든다. 누가 지금 어느 요금제인지 서버가 알아야 한도를 건다.
-- 요금제 숫자(가격 · 횟수 · 용량)는 여기 없다 — 서버 코드 한 곳(server/src/config/plans.ts)에만 둔다.
-- 끝난 이용권은 지우거나 "무료로 내리지" 않는다. 읽을 때 ends_at과 지금을 견준다(끝나는 순간 저절로 무료).
-- 무료는 줄이 없다 — 줄이 없는 사람이 무료다.

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('plus', 'pro')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  -- 어느 주문으로 켜졌나. unique라 같은 주문으로 이용권이 두 번 켜지지 않는다 (승인 요청이 두 번 와도 한 줄)
  order_id text unique,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists subscriptions_user_idx on public.subscriptions (user_id, ends_at desc);

alter table public.subscriptions enable row level security;
-- 브라우저는 이 표에 닿지 않는다(쓰기 정책이 없다 = 스스로 이용권을 만들 수 없다). 서버(service_role)만 읽고 쓴다.
-- 읽기 정책은 나중에 권한을 잘못 열어도 남의 줄이 보이지 않게 두는 두 번째 겹이다
drop policy if exists subscriptions_own_read on public.subscriptions;
create policy subscriptions_own_read on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on table public.subscriptions from anon, authenticated;
grant select, insert, update on table public.subscriptions to service_role;

notify pgrst, 'reload schema';
