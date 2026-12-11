-- 빈 이름 막기 (2026-12-11, 수업 7주차 "NOT NULL + CHECK")
--
-- 문제: subjects.name · nodes.label · exams.name은 not null이지만 빈 글자('' · 공백만)는 들어간다.
--       화면 폼은 막지만 API로 직접 보내거나 AI 결과에 빈 제목이 섞이면 이름 없는 과목 · 목차 · 시험이 생겨
--       홈 카드 · ☰ 목차 · 달력에 누를 곳 없는 빈 줄로 보인다.
-- 방법: "공백 아닌 글자가 하나는 있다" CHECK. 서버도 같은 검사로 먼저 친절한 문구를 준다(content.service).
--
-- 이미 든 빈 이름 때문에 실패하지 않게:
--   1) 먼저 빈 이름을 보이는 이름으로 바꾼다 (지우지 않는다 — 풀이 · 펜이 달려 있을 수 있다)
--   2) 제약을 not valid로 걸고(새 행부터 검사, 표를 오래 잠그지 않는다) 3) validate로 기존 행까지 확인한다.
-- 적용 전에 몇 줄이 바뀔지 보려면:
--   select 'subjects' t, count(*) from public.subjects where name !~ '\S'
--   union all select 'nodes', count(*) from public.nodes where label !~ '\S'
--   union all select 'exams', count(*) from public.exams where name !~ '\S';

update public.subjects set name = '이름 없는 과목' where name !~ '\S';
update public.nodes set label = '(이름 없음)' where label !~ '\S';
update public.exams set name = '시험' where name !~ '\S';

alter table public.subjects drop constraint if exists subjects_name_not_blank;
alter table public.subjects add constraint subjects_name_not_blank check (name ~ '\S') not valid;
alter table public.subjects validate constraint subjects_name_not_blank;

alter table public.nodes drop constraint if exists nodes_label_not_blank;
alter table public.nodes add constraint nodes_label_not_blank check (label ~ '\S') not valid;
alter table public.nodes validate constraint nodes_label_not_blank;

alter table public.exams drop constraint if exists exams_name_not_blank;
alter table public.exams add constraint exams_name_not_blank check (name ~ '\S') not valid;
alter table public.exams validate constraint exams_name_not_blank;
