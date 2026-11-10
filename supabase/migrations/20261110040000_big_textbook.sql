-- 큰 교재 (2026-11-10): 쪽 범위로 나눠 차례대로 반영
-- - materials.page_chars: 쪽마다 글자 수(묶음 나누기·스캔본 판정용, 작다) / applied_through: 어디까지 반영했나
-- - get_snapshot: 쪽별 글자(pages)는 무거워서 빼고, 프롬프트를 만들 때 따로 읽는다

alter table public.materials add column if not exists page_chars jsonb not null default '[]'::jsonb;
alter table public.materials add column if not exists applied_through integer;
update public.materials set page_chars = coalesce((select jsonb_agg(length(coalesce(e ->> 'text', '')) order by (e ->> 'page')::int) from jsonb_array_elements(pages) e), '[]'::jsonb)
where page_chars = '[]'::jsonb and jsonb_array_length(pages) > 0;

create or replace function public.get_snapshot(p_subject_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'subject', to_jsonb(s),
    'exams', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.created_at, e.id) from public.exams e where e.subject_id = s.id
    ), '[]'::jsonb),
    'nodes', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.position, n.id) from public.nodes n where n.subject_id = s.id
    ), '[]'::jsonb),
    'blocks', coalesce((
      select jsonb_agg(to_jsonb(b) order by b.node_id, b.position, b.id)
      from public.content_blocks b join public.nodes n on n.id = b.node_id
      where n.subject_id = s.id
    ), '[]'::jsonb),
    'revisions', coalesce((
      select jsonb_agg(to_jsonb(r))
      from public.content_blocks b
      join public.nodes n on n.id = b.node_id
      join public.block_revisions r on r.id = b.current_revision_id
      where n.subject_id = s.id
    ), '[]'::jsonb),
    'assets', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.created_at, a.id) from public.assets a where a.subject_id = s.id
    ), '[]'::jsonb),
    'materials', coalesce((
      select jsonb_agg(to_jsonb(m) - 'pages' order by m.created_at, m.id) from public.materials m where m.subject_id = s.id
    ), '[]'::jsonb),
    'quizzes', coalesce((
      select jsonb_agg(
        to_jsonb(q) || jsonb_build_object('covered_node_ids', coalesce((
          select jsonb_agg(qn.node_id order by qn.ord) from public.quiz_nodes qn where qn.quiz_id = q.id
        ), '[]'::jsonb))
        order by q.created_at, q.id)
      from public.quizzes q where q.subject_id = s.id
    ), '[]'::jsonb),
    'attempts', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.at, t.id)
      from public.quiz_attempts t join public.quizzes q on q.id = t.quiz_id
      where q.subject_id = s.id and t.user_id = auth.uid()
    ), '[]'::jsonb),
    'quiz_states', coalesce((
      select jsonb_agg(to_jsonb(u) order by u.updated_at)
      from public.quiz_user_state u join public.quizzes q on q.id = u.quiz_id
      where q.subject_id = s.id and u.user_id = auth.uid()
    ), '[]'::jsonb),
    'lectures', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.date, l.created_at) from public.lecture_sessions l where l.subject_id = s.id
    ), '[]'::jsonb)
  )
  from public.subjects s
  where s.id = p_subject_id;
$$;


create or replace function public.apply_plan(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  j jsonb := p -> 'job';
  sid uuid := (p -> 'job' ->> 'subject_id')::uuid;
  asset_ids jsonb;
  retired_ids jsonb;
  saved public.ai_apply_jobs;
  q jsonb;
begin
  if not public.is_subject_owner(sid) then
    raise exception '과목을(를) 찾지 못했습니다.' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.ai_apply_jobs
    where subject_id = sid and request_id = j ->> 'request_id' and undone_at is null
  ) then
    raise exception '이미 적용한 답변입니다.' using errcode = 'unique_violation';
  end if;

  -- 노드: planApply는 부모를 자식보다 먼저 둔다. 순서대로 넣어야 트리거가 새 부모를 본다
  insert into public.nodes (id, subject_id, parent_id, position, kind, label, one_line_summary)
  select r.id, r.subject_id, r.parent_id, r.position, r.kind, r.label, r.one_line_summary
  from jsonb_array_elements(coalesce(p -> 'nodes', '[]'::jsonb)) with ordinality as e(v, i)
  cross join lateral jsonb_populate_record(null::public.nodes, e.v) as r
  order by e.i;

  update public.nodes n set one_line_summary = u.one_line_summary
  from jsonb_to_recordset(coalesce(p -> 'summary_updates', '[]'::jsonb)) as u(node_id uuid, one_line_summary text)
  where n.id = u.node_id and n.subject_id = sid;

  insert into public.content_blocks (id, node_id, kind, position, current_revision_id)
  select r.id, r.node_id, r.kind, r.position, r.current_revision_id
  from jsonb_populate_recordset(null::public.content_blocks, coalesce(p -> 'blocks', '[]'::jsonb)) as r;

  insert into public.block_revisions (id, block_id, markdown, media_keys, source, base_revision_id, apply_job_id, created_at)
  select r.id, r.block_id, r.markdown, coalesce(r.media_keys, '{}'), r.source, r.base_revision_id, r.apply_job_id,
         coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.block_revisions, coalesce(p -> 'revisions', '[]'::jsonb)) as r;

  update public.content_blocks b set current_revision_id = u.current_revision_id
  from jsonb_to_recordset(coalesce(p -> 'block_pointers', '[]'::jsonb)) as u(block_id uuid, current_revision_id uuid)
  where b.id = u.block_id;
  -- 기존 블록 포인터가 하나라도 빠지면 반쯤 적용된 상태가 된다
  if (select count(*) from jsonb_array_elements(coalesce(p -> 'block_pointers', '[]'::jsonb)) x
      where not exists (select 1 from public.content_blocks b where b.id = (x ->> 'block_id')::uuid)) > 0 then
    raise exception '블록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;

  insert into public.quizzes (id, subject_id, node_id, format, source, past_exam_label, question, asset_key,
                              choices, answer_index, accepted_answers, explanation, content_hash, retired, created_at)
  select r.id, r.subject_id, r.node_id, r.format, r.source, r.past_exam_label, r.question, r.asset_key,
         coalesce(r.choices, '[]'::jsonb), r.answer_index, r.accepted_answers, r.explanation, r.content_hash,
         coalesce(r.retired, false), coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.quizzes, coalesce(p -> 'quizzes', '[]'::jsonb)) as r;

  for q in select * from jsonb_array_elements(coalesce(p -> 'quizzes', '[]'::jsonb)) loop
    insert into public.quiz_nodes (quiz_id, node_id, ord)
    select (q ->> 'id')::uuid, c.node_id::uuid, (c.i - 1)::smallint
    from jsonb_array_elements_text(coalesce(q -> 'covered_node_ids', '[]'::jsonb)) with ordinality as c(node_id, i);
  end loop;

  -- 빈 그림 자리: 파일 없이 행만 (storage_path ''). 사용자가 캡처를 붙이면 채운다
  insert into public.assets (id, subject_id, key, storage_path, caption)
  select (x ->> 'id')::uuid, sid, x ->> 'key', '', x ->> 'caption'
  from jsonb_array_elements(coalesce(p -> 'slots', '[]'::jsonb)) x;

  -- 호출하는 쪽이 미리 올린 그림과 빈 자리를 이 적용 기록에 묶는다 (되돌리면 함께 지운다)
  select coalesce(jsonb_agg(a.id), '[]'::jsonb) into asset_ids
  from public.assets a
  where a.subject_id = sid
    and (a.key in (select jsonb_array_elements_text(coalesce(p -> 'figure_keys', '[]'::jsonb)))
         or a.key in (select x ->> 'key' from jsonb_array_elements(coalesce(p -> 'slots', '[]'::jsonb)) x));

  -- 문제 덮어쓰기: 범위의 기존 문제를 은퇴시키고(지우지 않음) 되돌릴 수 있게 적어 둔다
  select coalesce(jsonb_agg(q2.id), '[]'::jsonb) into retired_ids
  from public.quizzes q2
  where q2.subject_id = sid and not q2.retired
    and q2.id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p -> 'retire_quiz_ids', '[]'::jsonb)) x);
  update public.quizzes set retired = true
  where id in (select (x #>> '{}')::uuid from jsonb_array_elements(retired_ids) x);

  -- 📋 한 번에: 이 답에 담긴 강의노트·수업 기록을 반영 완료로
  update public.materials set applied_at = coalesce((j ->> 'applied_at')::timestamptz, now())
  where subject_id = sid and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p -> 'applied_material_ids', '[]'::jsonb)) x);
  -- 큰 교재: 이번에 담은 쪽까지 진행 (끝까지 갔으면 applied_at도)
  update public.materials m set applied_through = (x ->> 'through')::int,
    applied_at = case when (x ->> 'done')::boolean then coalesce((j ->> 'applied_at')::timestamptz, now()) else m.applied_at end
  from jsonb_array_elements(coalesce(p -> 'material_progress', '[]'::jsonb)) x
  where m.subject_id = sid and m.id = (x ->> 'id')::uuid;
  update public.lecture_sessions set applied_at = coalesce((j ->> 'applied_at')::timestamptz, now())
  where subject_id = sid and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p -> 'applied_lecture_ids', '[]'::jsonb)) x);

  if p ->> 'lecture_applied_id' is not null then
    update public.lecture_sessions set applied_at = (j ->> 'applied_at')::timestamptz
    where id = (p ->> 'lecture_applied_id')::uuid and subject_id = sid;
    if not found then
      raise exception '수업 기록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
    end if;
  end if;

  insert into public.ai_apply_jobs (id, subject_id, request_id, action, payload, created_ids, applied_at)
  values (
    (j ->> 'id')::uuid, sid, j ->> 'request_id', j ->> 'action', j -> 'payload',
    jsonb_set(jsonb_set(coalesce(j -> 'created_ids', '{}'::jsonb), '{assets}', asset_ids), '{retiredQuizzes}', retired_ids),
    coalesce((j ->> 'applied_at')::timestamptz, now())
  )
  returning * into saved;
  return to_jsonb(saved);
end $$;


create or replace function public.undo_apply_job(p_job_id uuid) returns text[]
language plpgsql set search_path = '' as $$
declare
  job public.ai_apply_jobs;
  c jsonb;
  node_ids uuid[];
  block_ids uuid[];
  rev_ids uuid[];
  quiz_ids uuid[];
  asset_ids uuid[];
  paths text[];
begin
  select * into job from public.ai_apply_jobs where id = p_job_id for update;
  if not found then
    raise exception '적용 기록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  if job.undone_at is not null then
    return '{}';
  end if;
  c := job.created_ids;
  node_ids := array(select jsonb_array_elements_text(coalesce(c -> 'nodes', '[]'::jsonb))::uuid);
  block_ids := array(select jsonb_array_elements_text(coalesce(c -> 'blocks', '[]'::jsonb))::uuid);
  rev_ids := array(select jsonb_array_elements_text(coalesce(c -> 'revisions', '[]'::jsonb))::uuid);
  quiz_ids := array(select jsonb_array_elements_text(coalesce(c -> 'quizzes', '[]'::jsonb))::uuid);
  asset_ids := array(select jsonb_array_elements_text(coalesce(c -> 'assets', '[]'::jsonb))::uuid);

  -- 기존 블록에 올린 리비전은 이전 리비전으로 포인터를 되돌린다
  update public.content_blocks b set current_revision_id = r.base_revision_id
  from public.block_revisions r
  where r.id = any (rev_ids) and not (r.block_id = any (block_ids))
    and b.id = r.block_id and b.current_revision_id = r.id and r.base_revision_id is not null;

  delete from public.block_revisions where id = any (rev_ids) and not (block_id = any (block_ids));
  delete from public.content_blocks where id = any (block_ids); -- 리비전은 cascade
  delete from public.nodes where id = any (node_ids);          -- 자식·블록은 cascade
  perform public.remove_quizzes(quiz_ids);
  -- 덮어쓰기로 은퇴시킨 문제는 다시 살린다
  update public.quizzes set retired = false
  where id in (select jsonb_array_elements_text(coalesce(c -> 'retiredQuizzes', '[]'::jsonb))::uuid);

  select coalesce(array_agg(storage_path), '{}') into paths from public.assets where id = any (asset_ids);
  delete from public.assets where id = any (asset_ids);

  -- 📋 한 번에로 반영 완료된 강의노트·수업 기록을 다시 대기로
  update public.materials set applied_at = null
  where subject_id = job.subject_id and id in (select jsonb_array_elements_text(coalesce(job.payload -> 'materialIds', '[]'::jsonb))::uuid);
  -- 큰 교재 진행을 이번 묶음 앞으로 되돌린다
  update public.materials m set applied_through = nullif((x ->> 'from')::int - 1, 0), applied_at = null
  from jsonb_array_elements(coalesce(job.payload -> 'materialProgress', '[]'::jsonb)) x
  where m.subject_id = job.subject_id and m.id = (x ->> 'id')::uuid;
  update public.lecture_sessions set applied_at = null
  where subject_id = job.subject_id and id in (select jsonb_array_elements_text(coalesce(job.payload -> 'lectureSessionIds', '[]'::jsonb))::uuid);

  if job.action in ('UPGRADE_FROM_LECTURE', 'APPLY_TEXT') and job.payload ->> 'lectureSessionId' is not null then
    update public.lecture_sessions set applied_at = null
    where id = (job.payload ->> 'lectureSessionId')::uuid and subject_id = job.subject_id;
  end if;

  update public.ai_apply_jobs set undone_at = now() where id = p_job_id;
  return paths;
end $$;

