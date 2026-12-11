-- ✏️ 내 버전: 같은 순간에 저장된 두 버전의 순서가 뒤바뀌지 않게 한다.
-- 왜: 버전은 created_at으로만 줄을 세우는데, 아주 빠르게 이어 저장하면 시각이 같아져서
--     "최근 100개만 남기기"가 가장 새 글을 지우고 옛 글을 남길 수 있었다 (CI의 SQL 테스트가 가끔 실패).
-- 방법: 새 버전의 시각을 늘 바로 앞 버전보다 뒤로 둔다. 표와 데이터는 건드리지 않고 함수만 바꾼다.
create or replace function public.keep_text_edit_version() returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  last_text text;
  last_at timestamptz;
  new_at timestamptz := clock_timestamp();
begin
  select v.text, v.created_at into last_text, last_at from public.user_text_edit_versions v
  where v.user_id = new.user_id and v.block_id is not distinct from new.block_id and v.node_id is not distinct from new.node_id
  order by v.created_at desc limit 1;
  -- 바로 앞 버전과 같은 글은 또 쌓지 않는다
  if found and new.text is not distinct from last_text then return null; end if;
  if found and new_at <= last_at then new_at := last_at + interval '1 microsecond'; end if;
  insert into public.user_text_edit_versions (user_id, subject_id, block_id, node_id, text, created_at)
  values (new.user_id, new.subject_id, new.block_id, new.node_id, new.text, new_at);
  delete from public.user_text_edit_versions where id in (
    select v.id from public.user_text_edit_versions v
    where v.user_id = new.user_id and v.block_id is not distinct from new.block_id and v.node_id is not distinct from new.node_id
    order by v.created_at desc offset 100
  );
  return null;
end $$;
revoke execute on function public.keep_text_edit_version() from public, anon, authenticated;

notify pgrst, 'reload schema';
