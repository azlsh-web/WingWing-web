-- 첫 관리자 지정 (한 번만). 먼저 그 계정으로 사이트에 한 번 로그인해 profiles 행이 생긴 뒤에 돌린다.
-- 이메일을 바꿔서: npx supabase db query --linked -f supabase/scripts/01_first_admin.sql
update public.profiles
   set role = 'admin', status = 'approved', reviewed_at = now()
 where email = 'ADMIN_EMAIL_HERE'
returning id, email, role, status;
