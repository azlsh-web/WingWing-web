-- 포스트잇 주석 (2026-11-16 사용자 결정): 펜툴로 글자를 골라 포스트잇을 붙이면 본문 그 문구에 점선 밑줄이 생긴다.
-- 자리는 펜 표시(text_marks)와 같은 방식 — block_id + 문구(quote) + 블록 안 몇 번째 같은 문구인지(occurrence).
-- 포스트잇을 지우면 밑줄도 사라진다(같은 행). 글이 바뀌어 문구가 없어지면 밑줄만 조용히 안 보인다.
alter table public.user_notes add column if not exists quote text check (quote is null or char_length(quote) between 1 and 2000);
alter table public.user_notes add column if not exists occurrence integer check (occurrence is null or occurrence >= 0);
