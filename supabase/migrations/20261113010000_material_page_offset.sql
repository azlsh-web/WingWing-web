-- 교재 쪽 번호: 출처(sources)는 책에 찍힌 쪽으로 적는다. 원본을 열 때 PDF 쪽 = 책 쪽 + page_offset.
-- 칸 추가만. get_snapshot은 to_jsonb라 그대로 따라온다.
alter table public.materials add column if not exists page_offset smallint;
