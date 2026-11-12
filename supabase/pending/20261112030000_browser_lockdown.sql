-- 브라우저의 DB 직접 접근을 막는다 (D1, 2026-11-12) — 강의 8주차 구조, docs/AUTH.md
--
-- 브라우저는 publishable 키로 로그인(Supabase Auth)만 하고, 업무 데이터는 모두 Express API(secret 키)로 간다.
-- ⚠ Express API가 Render에 올라가고 Vercel이 VITE_DATA_SOURCE=api 로 다시 배포된 뒤에 올린다.
--   먼저 올리면 지금 사이트(브라우저가 Supabase에 직접)는 아무것도 읽고 쓰지 못한다.
-- 표·데이터는 그대로다. 권한만 거둔다. secret 키(service_role)는 RLS·권한과 상관없이 그대로 된다.

-- 1. 표: anon·authenticated는 아무것도 못 한다 (콘텐츠·사용자 기록·profiles 모두)
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 2. DB 함수: 브라우저에서 RPC로 부르지 못하게. 서버(service_role)는 그대로
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- 3. 앞으로 만드는 표·함수도 기본으로 브라우저에 열리지 않게 (Supabase 기본값은 anon·authenticated에 연다)
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- 4. Storage: 브라우저 정책을 없앤다 → 정책이 없으면 RLS가 막는다.
--    그림·원본은 서버가 secret 키로 만든 서명 URL로만 받고(createSignedUrl), 올리기도 서명 업로드 URL로만(createSignedUploadUrl)
drop policy if exists assets_objects_read on storage.objects;
drop policy if exists assets_objects_insert on storage.objects;
drop policy if exists assets_objects_update on storage.objects;
drop policy if exists assets_objects_delete on storage.objects;
