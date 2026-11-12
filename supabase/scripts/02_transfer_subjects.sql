-- 익명 계정이 만든 과목을 관리자 계정으로 옮긴다. 아무것도 지우지 않는다 (주인·기록의 user_id만 바꾼다).
-- 한 트랜잭션(DO 블록): 중간에 틀리면 아무것도 바뀌지 않는다.
--
-- 1) 먼저 목록 보기 (읽기 전용):
--    npx supabase db query --linked --read-only "select s.id, s.name, s.owner_id, u.is_anonymous from public.subjects s join auth.users u on u.id = s.owner_id"
-- 2) 아래 admin_email과 subject_ids를 채워서:
--    npx supabase db query --linked -f supabase/scripts/02_transfer_subjects.sql
do $$
declare
  admin_email text := 'ADMIN_EMAIL_HERE';
  subject_ids uuid[] := array[
    -- '00000000-0000-0000-0000-000000000000'
  ]::uuid[];
  admin_id uuid;
  old_owners uuid[];
  n_subjects int; n_attempts int; n_states int; n_marks int; n_requests int;
begin
  select id into admin_id from public.profiles where email = admin_email and role = 'admin' and status = 'approved';
  if admin_id is null then raise exception '승인된 관리자 %를 찾지 못했습니다 (01_first_admin.sql 먼저)', admin_email; end if;
  if coalesce(array_length(subject_ids, 1), 0) = 0 then raise exception '옮길 과목 id를 넣어 주세요'; end if;

  select array_agg(distinct owner_id) into old_owners from public.subjects where id = any(subject_ids) and owner_id <> admin_id;

  update public.subjects set owner_id = admin_id where id = any(subject_ids);
  get diagnostics n_subjects = row_count;

  -- 그 과목을 만든 익명 계정 = 같은 사람(관리자)이므로 그 과목의 기록도 관리자 것으로
  update public.quiz_attempts t set user_id = admin_id
   where t.user_id = any(old_owners)
     and t.quiz_id in (select id from public.quizzes where subject_id = any(subject_ids));
  get diagnostics n_attempts = row_count;

  -- (user_id, quiz_id)가 기본키 — 관리자에게 이미 같은 문제 메모가 있으면 그 줄은 그대로 둔다
  update public.quiz_user_state u set user_id = admin_id
   where u.user_id = any(old_owners)
     and u.quiz_id in (select id from public.quizzes where subject_id = any(subject_ids))
     and not exists (select 1 from public.quiz_user_state x where x.user_id = admin_id and x.quiz_id = u.quiz_id);
  get diagnostics n_states = row_count;

  update public.text_marks set user_id = admin_id where user_id = any(old_owners) and subject_id = any(subject_ids);
  get diagnostics n_marks = row_count;

  update public.prompt_requests set owner_id = admin_id where owner_id = any(old_owners) and subject_id = any(subject_ids);
  get diagnostics n_requests = row_count;

  raise notice '옮김: 과목 % · 풀이 % · 메모 % · 펜 % · 프롬프트 요청 %', n_subjects, n_attempts, n_states, n_marks, n_requests;
end $$;

-- 확인
select s.name, p.email as owner from public.subjects s join public.profiles p on p.id = s.owner_id order by s.sort_order nulls last, s.created_at;
