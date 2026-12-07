-- 과목당 저장 용량 한도 (2026-12-08 DECISIONS: 과목당 250MB, 관리자가 과목마다 늘려 준다)
--
-- 무료 Supabase 저장소는 1GB다. 한 과목이 다 쓰지 않게, 자료·그림을 올릴 때 서버가 이 한도를 본다.
-- 한도는 관리자만 바꾼다(서버 SERVER_COLUMNS에 있어 주인이 고칠 수 없다).

alter table public.subjects add column if not exists storage_limit_mb integer not null default 250;
alter table public.subjects drop constraint if exists subjects_storage_limit_mb_check;
alter table public.subjects add constraint subjects_storage_limit_mb_check check (storage_limit_mb between 50 and 2000);

-- 과목 폴더(<과목id>/) 아래 파일 크기 합 — 그림·자료 원본(조각)·포스트잇 그림 모두.
-- storage.objects는 서버(secret 키)만 읽게 하고, 함수도 서버만 부른다.
create or replace function public.subject_storage_bytes(p_subject_ids uuid[])
returns table (subject_id uuid, bytes bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from unnest(p_subject_ids) as s(id)
  left join storage.objects o
    on o.bucket_id = 'assets' and o.name like s.id::text || '/%'
  group by s.id;
$$;
revoke all on function public.subject_storage_bytes(uuid[]) from public, anon, authenticated;
grant execute on function public.subject_storage_bytes(uuid[]) to service_role;

notify pgrst, 'reload schema';
