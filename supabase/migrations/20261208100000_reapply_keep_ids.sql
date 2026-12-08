-- 장을 다시 반영해도 문제·풀이·펜·포스트잇·내 화면 글이 끊기지 않게 (2026-12-08, L-reapply). 칸 하나를 더하고 함수 둘을 바꾼다 — 지우는 칸·표 없음.
-- 예전: 다시 반영 = 앞 반영을 되돌려(undo) 단원·블록을 지우고 새 id로 다시 넣기 → 블록에 달린 펜·내 화면 글은 FK cascade로 함께 지워지고,
--       문제(quizzes.node_id엔 FK 없음)는 사라진 단원을 가리켰다(오픈소스 실습 405개, 생명과학 32개).
-- 이제: 같은 항목 키 = 같은 블록(새 리비전만), 같은 단원 = 같은 노드. apply_plan이 있던 단원·블록을 옮기고(id 유지) 빠진 것만 뺀다.
--       뺄 때 누군가의 펜·포스트잇·내 화면 글이 달린 블록·단원은 지우지 않고 그 자리에 남긴다(사용자 결정 2026-12-08).
--       반영 끝에 "살아 있는 문제 중 사라진 단원·항목을 가리키는 것"을 옮겨진 항목의 단원으로 다시 잇고, 못 이으면 숨긴다(retired) — 어떤 길로도 끊긴 문제가 남지 않는다.

-- 1. 항목 키 (결과 파일의 ▸ a08). 같은 장 안에서만 뜻이 있다
alter table public.content_blocks add column if not exists item_key text;

-- 지금 🪄 작업대가 기억한 키(applied.<장>.keys = 키 → 블록 id)로 채운다. 그 과목의 개념 블록만
update public.content_blocks b set item_key = k.key
from public.magic_workbench w
cross join lateral jsonb_each(case when jsonb_typeof(w.data -> 'applied') = 'object' then w.data -> 'applied' else '{}'::jsonb end) as ch(chapter, v)
cross join lateral jsonb_each_text(case when jsonb_typeof(ch.v -> 'keys') = 'object' then ch.v -> 'keys' else '{}'::jsonb end) as k(key, block_id)
where k.block_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and b.id = k.block_id::uuid and b.kind = 'concept' and b.item_key is null
  and exists (select 1 from public.nodes n where n.id = b.node_id and n.subject_id = w.subject_id);

-- 2. 사용자 기록이 달려 있나 (누구 것이든). 블록: 펜·포스트잇·내 화면 글(+내 버전) / 단원: 단원 포스트잇·바꾼 이름
create or replace function public.block_has_records(p_block_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.text_marks where block_id = p_block_id)
      or exists (select 1 from public.user_notes where block_id = p_block_id)
      or exists (select 1 from public.user_text_edits where block_id = p_block_id)
      or exists (select 1 from public.user_text_edit_versions where block_id = p_block_id)
$$;
create or replace function public.node_has_records(p_node_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.user_notes where node_id = p_node_id)
      or exists (select 1 from public.user_text_edits where node_id = p_node_id)
      or exists (select 1 from public.user_text_edit_versions where node_id = p_node_id)
$$;
-- 블록을 남겨야 하나: 자기에게, 또는 거기 붙은 설명·수업 블록에 기록이 있으면 (항목을 지우면 붙은 블록도 cascade로 지워진다)
create or replace function public.block_keeps(p_block_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select public.block_has_records(p_block_id)
      or exists (select 1 from public.content_blocks s where s.anchor_block_id = p_block_id and public.block_has_records(s.id))
$$;

-- 3. 반영 전 미리보기: 빼려는 블록·단원 중 기록이 달려 남을 것 (개수·id만, 글은 주지 않는다). 서버가 과목 주인을 확인한 뒤 secret 키로 부른다
create or replace function public.kept_on_reapply(p_subject_id uuid, p_block_ids uuid[], p_node_ids uuid[]) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'blocks', coalesce((select jsonb_agg(b.id) from public.content_blocks b join public.nodes n on n.id = b.node_id
                        where n.subject_id = p_subject_id and b.id = any (p_block_ids) and public.block_keeps(b.id)), '[]'::jsonb),
    'nodes', coalesce((select jsonb_agg(n.id) from public.nodes n
                       where n.subject_id = p_subject_id and n.id = any (p_node_ids) and public.node_has_records(n.id)), '[]'::jsonb))
$$;
revoke execute on function public.kept_on_reapply(uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.kept_on_reapply(uuid, uuid[], uuid[]) to service_role;
revoke execute on function public.block_has_records(uuid) from public, anon;
revoke execute on function public.node_has_records(uuid) from public, anon;
revoke execute on function public.block_keeps(uuid) from public, anon;
grant execute on function public.block_has_records(uuid), public.node_has_records(uuid), public.block_keeps(uuid) to service_role;

-- 4. 끊긴 문제 정리: 옮겨진 항목을 묻는 문제는 그 항목의 단원으로 다시 잇고, 사라진 단원·항목을 가리키는 살아 있는 문제는 숨긴다
--    돌려주는 것 = 이번에 숨긴 문제 id
create or replace function public.mend_quizzes(p_subject_id uuid, p_moved uuid[]) returns jsonb
language plpgsql set search_path = '' as $$
declare
  relinked uuid[];
  cut jsonb;
begin
  select coalesce(array_agg(q.id), '{}') into relinked
  from public.quizzes q
  where q.subject_id = p_subject_id and not q.retired and cardinality(q.block_ids) > 0
    and (q.block_ids && p_moved or not exists (select 1 from public.nodes n where n.id = q.node_id))
    and not exists (select 1 from unnest(q.block_ids) x where not exists (select 1 from public.content_blocks b where b.id = x));
  update public.quizzes q set node_id = b.node_id
  from public.content_blocks b
  where q.id = any (relinked) and b.id = q.block_ids[1] and q.node_id is distinct from b.node_id;
  delete from public.quiz_nodes where quiz_id = any (relinked);
  insert into public.quiz_nodes (quiz_id, node_id, ord)
  select x.quiz_id, x.node_id, (row_number() over (partition by x.quiz_id order by x.o) - 1)::smallint
  from (
    select q.id as quiz_id, b.node_id, min(u.o) as o
    from public.quizzes q
    cross join lateral unnest(q.block_ids) with ordinality as u(bid, o)
    join public.content_blocks b on b.id = u.bid
    where q.id = any (relinked)
    group by q.id, b.node_id
  ) x;

  with gone as (
    update public.quizzes q set retired = true
    where q.subject_id = p_subject_id and not q.retired
      and (not exists (select 1 from public.nodes n where n.id = q.node_id)
           or exists (select 1 from unnest(q.block_ids) x where not exists (select 1 from public.content_blocks b where b.id = x)))
    returning q.id
  )
  select coalesce(jsonb_agg(id), '[]'::jsonb) into cut from gone;
  return cut;
end $$;
revoke execute on function public.mend_quizzes(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.mend_quizzes(uuid, uuid[]) to service_role;

-- 5. apply_plan: 20261113000000_content_v2 정의 + 항목 키 · 있던 단원·블록 고치기 · 빼기(기록 달린 것은 남김) · 끊긴 문제 정리
create or replace function public.apply_plan(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  j jsonb := p -> 'job';
  sid uuid := (p -> 'job' ->> 'subject_id')::uuid;
  asset_ids jsonb;
  retired_ids jsonb;
  cut_ids jsonb;
  saved public.ai_apply_jobs;
  q jsonb;
  n_given int;
  n_done int;
  moved uuid[];
  rm_blocks uuid[];
  rm_nodes uuid[];
  cand uuid[];
  kept_b uuid[];
  kept_n uuid[];
  merged boolean;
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
  -- 이 과목 것만 (다른 과목의 노드·블록을 건드리지 못하게)
  if exists (select 1 from jsonb_array_elements(coalesce(p -> 'nodes', '[]'::jsonb)) x where (x ->> 'subject_id')::uuid is distinct from sid) then
    raise exception '다른 과목의 반영 계획입니다.' using errcode = 'insufficient_privilege';
  end if;

  -- 노드: planApply는 부모를 자식보다 먼저 둔다. 순서대로 넣어야 트리거가 새 부모를 본다
  insert into public.nodes (id, subject_id, parent_id, position, kind, label, one_line_summary, sources)
  select r.id, r.subject_id, r.parent_id, r.position, r.kind, r.label, r.one_line_summary, coalesce(r.sources, '[]'::jsonb)
  from jsonb_array_elements(coalesce(p -> 'nodes', '[]'::jsonb)) with ordinality as e(v, i)
  cross join lateral jsonb_populate_record(null::public.nodes, e.v) as r
  order by e.i;

  -- 다시 반영: 있던 단원의 부모·순서·이름·종류 (id 유지)
  n_given := jsonb_array_length(coalesce(p -> 'node_updates', '[]'::jsonb));
  update public.nodes nd set parent_id = u.parent_id, position = u.position, kind = u.kind, label = u.label, sources = coalesce(u.sources, '[]'::jsonb)
  from jsonb_to_recordset(coalesce(p -> 'node_updates', '[]'::jsonb)) as u(id uuid, parent_id uuid, position text, kind text, label text, sources jsonb)
  where nd.id = u.id and nd.subject_id = sid;
  get diagnostics n_done = row_count;
  if n_done <> n_given then
    raise exception '노드을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;

  update public.nodes n set one_line_summary = u.one_line_summary
  from jsonb_to_recordset(coalesce(p -> 'summary_updates', '[]'::jsonb)) as u(node_id uuid, one_line_summary text)
  where n.id = u.node_id and n.subject_id = sid;

  if exists (select 1 from jsonb_array_elements(coalesce(p -> 'blocks', '[]'::jsonb)) x
             where not exists (select 1 from public.nodes n where n.id = (x ->> 'node_id')::uuid and n.subject_id = sid)) then
    raise exception '노드을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  insert into public.content_blocks (id, node_id, kind, position, current_revision_id, anchor_block_id, note, item_key)
  select r.id, r.node_id, r.kind, r.position, r.current_revision_id, r.anchor_block_id, r.note, r.item_key
  from jsonb_populate_recordset(null::public.content_blocks, coalesce(p -> 'blocks', '[]'::jsonb)) as r;

  if exists (select 1 from jsonb_array_elements(coalesce(p -> 'revisions', '[]'::jsonb)) x
             where not exists (select 1 from public.content_blocks b join public.nodes n on n.id = b.node_id
                               where b.id = (x ->> 'block_id')::uuid and n.subject_id = sid)) then
    raise exception '블록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  insert into public.block_revisions (id, block_id, markdown, media_keys, source, base_revision_id, apply_job_id, created_at, sources)
  select r.id, r.block_id, r.markdown, coalesce(r.media_keys, '{}'), r.source, r.base_revision_id, r.apply_job_id,
         coalesce(r.created_at, now()), coalesce(r.sources, '[]'::jsonb)
  from jsonb_populate_recordset(null::public.block_revisions, coalesce(p -> 'revisions', '[]'::jsonb)) as r;

  n_given := jsonb_array_length(coalesce(p -> 'block_pointers', '[]'::jsonb));
  update public.content_blocks b set current_revision_id = u.current_revision_id
  from jsonb_to_recordset(coalesce(p -> 'block_pointers', '[]'::jsonb)) as u(block_id uuid, current_revision_id uuid)
  where b.id = u.block_id and exists (select 1 from public.nodes n where n.id = b.node_id and n.subject_id = sid);
  get diagnostics n_done = row_count;
  -- 기존 블록 포인터가 하나라도 빠지면 반쯤 적용된 상태가 된다
  if n_done <> n_given then
    raise exception '블록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;

  -- 다시 반영: 있던 블록을 옮기기·키·소주제 (id 유지 → 펜·포스트잇·내 화면 글이 따라온다)
  n_given := jsonb_array_length(coalesce(p -> 'block_updates', '[]'::jsonb));
  update public.content_blocks b set node_id = u.node_id, position = u.position, item_key = u.item_key, note = u.note
  from jsonb_to_recordset(coalesce(p -> 'block_updates', '[]'::jsonb)) as u(id uuid, node_id uuid, position text, item_key text, note jsonb)
  where b.id = u.id
    and exists (select 1 from public.nodes n where n.id = b.node_id and n.subject_id = sid)
    and exists (select 1 from public.nodes n where n.id = u.node_id and n.subject_id = sid);
  get diagnostics n_done = row_count;
  if n_done <> n_given then
    raise exception '블록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  moved := array(select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(p -> 'block_updates', '[]'::jsonb)) x);
  -- 옮긴 블록의 포스트잇은 단원도 따라간다 (안 그러면 빈 옛 단원을 지울 때 cascade로 지워진다)
  update public.user_notes un set node_id = b.node_id
  from public.content_blocks b
  where un.block_id = b.id and b.id = any (moved) and un.node_id is distinct from b.node_id;

  -- 다시 반영에서 빠진 블록·단원: 기록이 달린 것은 남기고 나머지만 지운다
  rm_blocks := array(select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p -> 'remove_block_ids', '[]'::jsonb)) x);
  rm_nodes := array(select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p -> 'remove_node_ids', '[]'::jsonb)) x);
  cand := array(select b.id from public.content_blocks b join public.nodes n on n.id = b.node_id
                where n.subject_id = sid and (b.id = any (rm_blocks) or b.node_id = any (rm_nodes)));
  kept_b := array(select c from unnest(cand) c where public.block_keeps(c));
  -- 남긴 항목에 붙은 설명·수업 블록도 함께 남긴다
  kept_b := kept_b || array(select b.id from public.content_blocks b where b.id = any (cand) and b.anchor_block_id = any (kept_b) and not b.id = any (kept_b));
  delete from public.content_blocks where id = any (cand) and not id = any (kept_b); -- 리비전·붙은 블록은 cascade
  loop -- 아래부터: 자식·블록·기록이 없는 단원만
    delete from public.nodes n
    where n.subject_id = sid and n.id = any (rm_nodes)
      and not exists (select 1 from public.nodes c where c.parent_id = n.id)
      and not exists (select 1 from public.content_blocks b where b.node_id = n.id)
      and not public.node_has_records(n.id);
    exit when not found;
  end loop;
  kept_n := array(select n.id from public.nodes n where n.id = any (rm_nodes));
  merged := cardinality(moved) > 0 or cardinality(rm_blocks) > 0 or cardinality(rm_nodes) > 0
            or jsonb_array_length(coalesce(p -> 'node_updates', '[]'::jsonb)) > 0;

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

  -- 끊긴 문제 정리 (옮겨진 항목 → 새 단원으로 다시 잇기, 못 이으면 숨김)
  cut_ids := public.mend_quizzes(sid, moved);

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
    coalesce(j -> 'created_ids', '{}'::jsonb)
      || jsonb_build_object('assets', asset_ids, 'retiredQuizzes', retired_ids || cut_ids, 'merged', merged,
                            'kept', jsonb_build_object('blocks', to_jsonb(kept_b), 'nodes', to_jsonb(kept_n))),
    coalesce((j ->> 'applied_at')::timestamptz, now())
  )
  returning * into saved;
  return to_jsonb(saved);
end $$;

-- 6. undo_apply_job: 20261110040000_big_textbook 정의 + 지킴이
--    다시 반영(있던 단원·블록을 옮기거나 뺀 것)은 되돌리지 않는다 — 되돌리면 옮겨 온 블록까지 지워진다
--    지울 블록·단원에 누군가의 기록이 달려 있으면 되돌리지 않는다 — 펜·포스트잇·내 화면 글이 몰래 지워지지 않게
--    끝에 끊긴 문제 정리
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
  sub_nodes uuid[];
begin
  select * into job from public.ai_apply_jobs where id = p_job_id for update;
  if not found then
    raise exception '적용 기록을(를) 찾지 못했습니다.' using errcode = 'no_data_found';
  end if;
  if job.undone_at is not null then
    return '{}';
  end if;
  c := job.created_ids;
  if coalesce((c ->> 'merged')::boolean, false) then
    raise exception '다시 반영한 기록은 되돌릴 수 없어요. 고친 결과로 다시 반영해 주세요.' using errcode = 'feature_not_supported';
  end if;
  node_ids := array(select jsonb_array_elements_text(coalesce(c -> 'nodes', '[]'::jsonb))::uuid);
  block_ids := array(select jsonb_array_elements_text(coalesce(c -> 'blocks', '[]'::jsonb))::uuid);
  rev_ids := array(select jsonb_array_elements_text(coalesce(c -> 'revisions', '[]'::jsonb))::uuid);
  quiz_ids := array(select jsonb_array_elements_text(coalesce(c -> 'quizzes', '[]'::jsonb))::uuid);
  asset_ids := array(select jsonb_array_elements_text(coalesce(c -> 'assets', '[]'::jsonb))::uuid);

  with recursive sub as (
    select id from public.nodes where id = any (node_ids)
    union
    select n.id from public.nodes n join sub on n.parent_id = sub.id
  )
  select coalesce(array_agg(id), '{}') into sub_nodes from sub;
  if exists (select 1 from public.content_blocks b where (b.id = any (block_ids) or b.node_id = any (sub_nodes)) and public.block_has_records(b.id))
     or exists (select 1 from unnest(sub_nodes) x where public.node_has_records(x)) then
    raise exception '누군가의 펜·포스트잇·내 화면 글이 달려 있어 되돌릴 수 없어요. 고친 결과로 다시 반영해 주세요.' using errcode = 'restrict_violation';
  end if;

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
  -- 그래도 사라진 단원·항목을 가리키는 문제는 숨긴다
  perform public.mend_quizzes(job.subject_id, '{}');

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
