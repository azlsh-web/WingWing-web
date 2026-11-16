-- 그림만 붙인 포스트잇도 저장한다 (2026-11-16, 사이트에서 그림만 붙이고 저장하면 "포스트잇을 저장하지 못했어요").
-- 처음 표는 글이 1자 이상이어야 했다 → 글이나 그림 중 하나는 있어야 하는 규칙으로 바꾼다.
do $$
declare c record;
begin
  -- 이름이 자동으로 붙은 글 길이 검사(user_notes_markdown_check 등)를 찾아 지운다
  for c in
    select conname from pg_constraint
    where conrelid = 'public.user_notes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%char_length(markdown)%'
  loop
    execute format('alter table public.user_notes drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.user_notes add constraint user_notes_markdown_check
  check (char_length(markdown) <= 20000 and (char_length(markdown) >= 1 or cardinality(media_paths) >= 1));
