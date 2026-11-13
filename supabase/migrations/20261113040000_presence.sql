-- 접속 상태: 관리 화면에서 "지금 접속 중 · 어디 보는 중 / N분 전"을 보려고.
-- 화면이 열려 있는 동안 1분마다, 그리고 보는 곳이 바뀔 때 서버가 적는다(POST /api/users/presence). 칸 추가만.
alter table public.profiles add column if not exists last_seen_at timestamptz;
alter table public.profiles add column if not exists last_where jsonb; -- { subjectId, subjectName, nodeLabel, view } 화면에 보이던 곳
