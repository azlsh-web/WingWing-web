-- 시험 끝 시각과 "시간 미정" (2026-11-11)
alter table public.exams add column if not exists end_date timestamptz;
alter table public.exams add column if not exists time_tbd boolean not null default false;
