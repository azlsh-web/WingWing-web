-- 🎮 게임 글을 과목 글처럼 (2026-12-09, src/core/workflow/game.ts)
-- content_blocks kind 'game': 장 노드(장 머리 · 장 보스) · 단원 노드(소보스 · 정리) · 개념 블록에 anchor(몹 · 왜 · 게임 전용 OX)마다 하나.
-- 학습 화면은 kind로 걸러 보지 않는다. 넣는 길은 다른 글과 같은 apply_plan.

alter table public.content_blocks drop constraint if exists content_blocks_kind_check;
alter table public.content_blocks add constraint content_blocks_kind_check
  check (kind in ('bridge', 'concept', 'speech', 'supplement', 'postit', 'game'));

-- 내용은 끝단(unit)에만 — 게임 글의 장 머리만 장 노드에도 붙는다
create or replace function public.content_blocks_check_unit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.nodes
    where id = new.node_id and (kind = 'unit' or (new.kind = 'game' and parent_id is null))
  ) then
    raise exception '내용은 끝단(unit)에만 붙일 수 있습니다.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
