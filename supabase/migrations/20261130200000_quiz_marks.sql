-- 문제 글(질문·선지·해설)에도 펜 표시를 붙인다 (2026-11-30, 수정 모드·펜툴을 개념·문제집 어디서나)
-- 개념 글은 block_id, 문제 글은 quiz_id + quiz_part — 둘 중 하나만.
-- quiz_part: q = 질문, e = 전체 해설, c<n> = n번(0부터) 선지 글, x<n> = n번 선지 해설
alter table public.text_marks alter column block_id drop not null;
alter table public.text_marks add column quiz_id uuid references public.quizzes (id) on delete cascade;
alter table public.text_marks add column quiz_part text check (quiz_part ~ '^(q|e|c[0-9]{1,2}|x[0-9]{1,2})$');
alter table public.text_marks add constraint text_marks_one_target
  check ((block_id is null) <> (quiz_id is null) and (quiz_id is null) = (quiz_part is null));
create index text_marks_quiz_idx on public.text_marks (quiz_id);
