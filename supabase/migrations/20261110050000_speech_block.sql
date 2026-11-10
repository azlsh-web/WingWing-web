-- 개념 구어체(듣기용, 화면에는 숨김) 블록 (2026-11-10)
alter table public.content_blocks drop constraint if exists content_blocks_kind_check;
alter table public.content_blocks add constraint content_blocks_kind_check check (kind in ('bridge', 'concept', 'speech', 'postit'));
