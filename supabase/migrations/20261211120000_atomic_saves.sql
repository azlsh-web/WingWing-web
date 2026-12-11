-- 함께 저장돼야 하는 것은 한 번에 (2026-12-11, 수업 7주차 "트랜잭션으로 묶기")
--
-- 문제: 서버가 요청 하나를 DB 요청 둘로 나눠 넣던 곳이 두 군데 있었다.
--   - 새 과목: subjects 한 줄 → exams 여러 줄. 시험에서 실패하면 시험 없는 과목만 남고, 한 사람 1과목 제한 때문에 다시 만들지도 못했다.
--   - 내 문제: quizzes 여러 줄 → quiz_nodes(문제 · 단원 연결). 연결에서 실패하면 서버가 손으로 지웠는데, 그 지우기가 또 실패하면
--     단원에 안 달린 문제가 남았다.
-- 방법: 둘 다 DB 함수 하나로. 함수 하나 = 트랜잭션 하나라, 중간에 실패하면 앞에 넣은 것도 함께 없던 일이 된다.
-- 권한 · 입력 검사는 서버가 먼저 한다(주인 · 과목 · 사용자 칸은 서버가 채운다). 이 함수들은 service_role만 부른다.

-- JSON 한 줄을 표 한 줄로. 보낸 칸만 넣어 나머지는 표의 기본값을 쓴다
-- (jsonb_populate_record를 통째로 넣으면 안 보낸 칸이 null이 돼 기본값 · not null이 깨진다).
-- 동적 SQL: 표 이름은 화이트리스트, 칸 이름은 그 표에 실제로 있는 것만 %I로, 값은 using으로만 넘긴다.
create or replace function public.insert_json_row(p_table text, p_row jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cols text;
  unknown text;
  result jsonb;
begin
  if p_table is null or p_table not in ('subjects', 'exams', 'quizzes', 'quiz_nodes') then
    raise exception '넣을 수 없는 표입니다: %', p_table using errcode = '42501';
  end if;
  if p_row is null or jsonb_typeof(p_row) <> 'object' then
    raise exception '넣을 줄이 객체가 아닙니다' using errcode = '22023';
  end if;
  select string_agg(k, ', ') into unknown
  from jsonb_object_keys(p_row) as k
  where not exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', p_table)::regclass and a.attname = k and a.attnum > 0 and not a.attisdropped
  );
  if unknown is not null then
    raise exception '없는 칸입니다: %', unknown using errcode = '22023';
  end if;
  select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(p_row) as k;
  if cols is null then
    raise exception '넣을 칸이 없습니다' using errcode = '22023';
  end if;
  execute format(
    'insert into public.%I as t (%s) select %s from jsonb_populate_record(null::public.%I, $1) returning to_jsonb(t.*)',
    p_table, cols, cols, p_table
  ) into result using p_row;
  return result;
end $$;

-- 새 과목 + 시험들. 돌려주는 값 = 만든 과목 행
create or replace function public.create_subject_with_exams(p_subject jsonb, p_exams jsonb default '[]'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_subject jsonb;
  v_exam jsonb;
begin
  v_subject := public.insert_json_row('subjects', p_subject);
  if p_exams is not null and jsonb_typeof(p_exams) = 'array' then
    for v_exam in select e from jsonb_array_elements(p_exams) as e loop
      -- 시험의 과목은 방금 만든 과목으로 (본문이 다른 과목을 가리켜도 덮어쓴다)
      perform public.insert_json_row('exams', jsonb_set(v_exam, '{subject_id}', v_subject -> 'id'));
    end loop;
  end if;
  return v_subject;
end $$;

-- 내 문제들 + 문제 · 단원 연결. 돌려주는 값 = 넣은 문제 수
create or replace function public.add_my_quizzes(p_quizzes jsonb, p_links jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb;
  v_count integer := 0;
begin
  if p_quizzes is null or jsonb_typeof(p_quizzes) <> 'array' or p_links is null or jsonb_typeof(p_links) <> 'array' then
    raise exception '문제와 연결은 배열이어야 합니다' using errcode = '22023';
  end if;
  for v_row in select q from jsonb_array_elements(p_quizzes) as q loop
    perform public.insert_json_row('quizzes', v_row);
    v_count := v_count + 1;
  end loop;
  for v_row in select l from jsonb_array_elements(p_links) as l loop
    perform public.insert_json_row('quiz_nodes', v_row);
  end loop;
  return v_count;
end $$;

revoke execute on function public.insert_json_row(text, jsonb) from public, anon, authenticated;
revoke execute on function public.create_subject_with_exams(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.add_my_quizzes(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.insert_json_row(text, jsonb) to service_role;
grant execute on function public.create_subject_with_exams(jsonb, jsonb) to service_role;
grant execute on function public.add_my_quizzes(jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
