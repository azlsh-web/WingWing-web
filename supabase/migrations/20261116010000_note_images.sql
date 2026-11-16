-- 내 포스트잇 그림 (2026-11-16 사용자 결정: 모두가 포스트잇에 그림을 붙일 수 있어야 한다).
-- 과목 그림(assets)과 섞지 않고 메모 행에 Storage 경로만 둔다. 경로는 서버가 정한다: "<subject_id>/notes/<user_id>/<uuid>".
-- 메모를 지우면 서버가 이 경로의 파일도 지운다. 받을 수 있는 사람은 그 사용자와 과목 관리자(👁 이 사람으로 보기)뿐.
alter table public.user_notes add column if not exists media_paths text[] not null default '{}'
  check (cardinality(media_paths) <= 10);
