-- 문제집 번호: 같은 작성자 안에서 몇 번째 문제집인지(한 번에 올린 묶음 = 한 문제집).
-- 화면 이름은 "WingWing I", "WingWing II" (작성자 없음 = WingWing). 비어 있으면 1로 본다.
-- get_snapshot은 to_jsonb(q)로 행 전체를 넘기므로 함수는 그대로 둔다.
alter table public.quizzes add column if not exists book smallint check (book is null or book >= 1);
