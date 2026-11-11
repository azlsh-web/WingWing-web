-- 큰 원본(45MB 넘음)을 쪽 범위 조각으로 나눠 storage_path.1, .2 …에 둔다
-- file_parts = [{"from":1,"through":120}, …]. 비어 있으면 storage_path 하나에 통째로.
alter table public.materials add column if not exists file_parts jsonb;
