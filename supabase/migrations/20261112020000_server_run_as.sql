-- Express 서버(secret 키)가 "요청한 사람으로" DB 함수를 부르는 통로 (D1, 2026-11-12) — docs/AUTH.md
--
-- 왜: 서버는 모든 DB 요청을 secret 키로 한다(강의 8주차). 그런데 get_snapshot·apply_plan 등은 auth.uid()로
--     "내 풀이만", "내 과목인지"를 본다. secret 키 요청에는 auth.uid()가 없으므로, 서버가 확인한 사용자 id(req.auth.id)를
--     이 트랜잭션 동안만 auth.uid()로 넣고 원래 함수를 부른다. 함수 본문(콘텐츠 모양)은 건드리지 않는다.
-- 권한은 서버 미들웨어·컨트롤러가 먼저 확인한다. 이 함수는 service_role만 부를 수 있다.

create or replace function public.run_as_user(p_user_id uuid, p_fn text, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fn regprocedure;
  ret regtype;
  arg_sql text;
  result jsonb;
begin
  -- 부를 수 있는 함수만 (새 함수를 서버에서 쓰려면 여기와 server/src/routes에 더한다)
  if p_fn not in ('get_snapshot', 'apply_plan', 'undo_apply_job', 'delete_node', 'save_revision', 'create_postit') then
    raise exception '부를 수 없는 함수입니다: %', p_fn using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception '사용자 id가 없습니다' using errcode = '22023';
  end if;

  select p.oid::regprocedure, p.prorettype::regtype into fn, ret
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = p_fn;

  -- auth.uid()가 이 사용자를 가리키게 (트랜잭션 안에서만)
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);

  -- 인자: jsonb 키 이름 = 함수 인자 이름. 배열은 jsonb 배열에서, 나머지는 글자에서 바꾼다
  select string_agg(
           format('%I => %s', a.name,
             case
               when a.typ = 'jsonb'::regtype then format('$1 -> %L', a.name)
               when t.typcategory = 'A' then format('array(select jsonb_array_elements_text($1 -> %L))::%s', a.name, a.typ::regtype)
               else format('($1 ->> %L)::%s', a.name, a.typ::regtype)
             end),
           ', ' order by a.ord)
    into arg_sql
  from pg_proc p
  cross join lateral unnest(p.proargnames, p.proargtypes::oid[]) with ordinality as a(name, typ, ord)
  join pg_type t on t.oid = a.typ
  where p.oid = fn;

  if ret = 'void'::regtype then
    execute format('select %s(%s)', fn::oid::regproc, coalesce(arg_sql, '')) using p_args;
    return null;
  end if;
  execute format('select to_jsonb(%s(%s))', fn::oid::regproc, coalesce(arg_sql, '')) into result using p_args;
  return result;
end $$;

revoke execute on function public.run_as_user(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.run_as_user(uuid, text, jsonb) to service_role;
