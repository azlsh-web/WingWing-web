-- 과목마다 수식($…$)을 켜고 끈다. 셸 기호($((, $HOME …)가 많은 과목은 꺼서 $를 글자 그대로 보인다.
-- 기본은 켬. 지금 과목 중 오픈소스SW입문은 끈다 (2026-12-01 사용자 결정).
alter table public.subjects add column if not exists math_enabled boolean not null default true;
update public.subjects set math_enabled = false where name = '오픈소스SW입문';
