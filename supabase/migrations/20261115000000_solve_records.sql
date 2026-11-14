-- 풀이 기록 (11-15): 선지를 고를 때마다 한 줄, 한 번 푼 줄들은 solve_id가 같다.
-- 결과(O·△·X)는 저장하지 않고 화면이 계산한다(src/core/solve.ts) — 첫 고름이 맞았나 + 그 전에 컨닝(peeked)했나.

-- 1) 풀이 묶음. 예전 기록은 한 줄 = 풀이 하나였으니 자기 id로 채운 뒤 not null
alter table public.quiz_attempts add column if not exists solve_id uuid;
update public.quiz_attempts set solve_id = id where solve_id is null;
alter table public.quiz_attempts alter column solve_id set not null;

-- 2) 이 고름 전에 컨닝했나
alter table public.quiz_attempts add column if not exists peeked boolean not null default false;

-- solve_id를 안 보내는 예전 서버가 남아 있어도 깨지지 않게(DB를 먼저 올리고 서버를 나중에 배포하는 사이):
-- 비어 오면 자기 id = 풀이 하나에 한 줄. not null 검사는 before 트리거 다음이라 여기서 채우면 통과한다.
create or replace function public.quiz_attempts_fill_solve_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id is null then new.id := gen_random_uuid(); end if;
  if new.solve_id is null then new.solve_id := new.id; end if;
  return new;
end $$;
drop trigger if exists quiz_attempts_fill_solve_id on public.quiz_attempts;
create trigger quiz_attempts_fill_solve_id before insert on public.quiz_attempts
  for each row execute function public.quiz_attempts_fill_solve_id();

-- 서버가 "이 풀이가 내 것·이 문제 것인가"를 확인할 때 찾는다
create index if not exists quiz_attempts_solve_idx on public.quiz_attempts (solve_id);

-- get_snapshot은 to_jsonb(t)로 행 전체를 넘기므로 새 칸도 그대로 간다(함수 고칠 것 없음).
-- RLS(본인 것만 읽기·쓰기, 고치기·지우기 없음)도 칸과 무관하게 그대로.
