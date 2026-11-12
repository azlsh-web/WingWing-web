-- 콘텐츠 v2 (2026-11-13, L3 리팩토링). 칸을 더하기만 한다 — 지우는 칸·행 없음.
-- 확정안: 항목(▸) 하나 = concept 블록 하나, 펫쌤 설명은 항목 아래 따로 붙는 supplement 블록,
-- 출처 쪽(sources), 문제가 묻는 항목(block_ids), 선지별 다시 볼 항목(choices[].reviewBlockId — jsonb 안이라 칸 추가 없음).

-- 블록: 펫쌤 설명(supplement) 허용, 붙는 항목, 설명 종류·수업 날짜
alter table public.content_blocks drop constraint if exists content_blocks_kind_check;
alter table public.content_blocks add constraint content_blocks_kind_check
  check (kind in ('bridge', 'concept', 'speech', 'supplement', 'postit'));
alter table public.content_blocks add column if not exists anchor_block_id uuid references public.content_blocks(id) on delete cascade;
alter table public.content_blocks add column if not exists note jsonb;
create index if not exists content_blocks_anchor_idx on public.content_blocks (anchor_block_id);

-- 출처: [{ "materialId": uuid, "from": 쪽, "through": 쪽 }]
alter table public.block_revisions add column if not exists sources jsonb not null default '[]'::jsonb;
alter table public.nodes add column if not exists sources jsonb not null default '[]'::jsonb;

-- 문제가 묻는 항목 블록들
alter table public.quizzes add column if not exists block_ids uuid[] not null default '{}';

-- 자료가 몇 주차 것인지 (전사본 → 그 주 강의노트 → 장 계산에 쓴다)
alter table public.materials add column if not exists week smallint;

-- apply_plan: 위 새 칸도 함께 넣는다 (20261110040000_big_textbook.sql 정의에 칸만 더함)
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
  insert into public.nodes (id, subject_id, parent_id, position, kind, label, one_line_summary, sources)
  select r.id, r.subject_id, r.parent_id, r.position, r.kind, r.label, r.one_line_summary, coalesce(r.sources, '[]'::jsonb)
  from jsonb_array_elements(coalesce(p -> 'nodes', '[]'::jsonb)) with ordinality as e(v, i)
  cross join lateral jsonb_populate_record(null::public.nodes, e.v) as r
  order by e.i;

  update public.nodes n set one_line_summary = u.one_line_summary
  from jsonb_to_recordset(coalesce(p -> 'summary_updates', '[]'::jsonb)) as u(node_id uuid, one_line_summary text)
  where n.id = u.node_id and n.subject_id = sid;

  insert into public.content_blocks (id, node_id, kind, position, current_revision_id, anchor_block_id, note)
  select r.id, r.node_id, r.kind, r.position, r.current_revision_id, r.anchor_block_id, r.note
  from jsonb_populate_recordset(null::public.content_blocks, coalesce(p -> 'blocks', '[]'::jsonb)) as r;

  insert into public.block_revisions (id, block_id, markdown, media_keys, source, base_revision_id, apply_job_id, created_at, sources)
  select r.id, r.block_id, r.markdown, coalesce(r.media_keys, '{}'), r.source, r.base_revision_id, r.apply_job_id,
         coalesce(r.created_at, now()), coalesce(r.sources, '[]'::jsonb)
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
                              choices, answer_index, accepted_answers, explanation, content_hash, retired, created_at, block_ids)
  select r.id, r.subject_id, r.node_id, r.format, r.source, r.past_exam_label, r.question, r.asset_key,
         coalesce(r.choices, '[]'::jsonb), r.answer_index, r.accepted_answers, r.explanation, r.content_hash,
         coalesce(r.retired, false), coalesce(r.created_at, now()), coalesce(r.block_ids, '{}')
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

-- 직접 고치기·되돌리기(save_revision)는 출처를 모른다 → 고쳐 만든 리비전이 출처를 비워 두면 원래 리비전의 출처를 이어받는다
create or replace function public.keep_revision_sources() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.base_revision_id is not null and coalesce(new.sources, '[]'::jsonb) = '[]'::jsonb then
    select coalesce(r.sources, '[]'::jsonb) into new.sources from public.block_revisions r where r.id = new.base_revision_id;
    new.sources := coalesce(new.sources, '[]'::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists block_revisions_keep_sources on public.block_revisions;
create trigger block_revisions_keep_sources before insert on public.block_revisions
  for each row execute function public.keep_revision_sources();
