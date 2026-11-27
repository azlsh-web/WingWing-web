-- ▶ 이어서를 계정에 (UI 재설계 6단계, 2026-11-27 사용자 결정): 폰에서 풀던 걸 PC에서 이어 간다.
-- 사람 · 과목 · 유형(ox · mc3 · mc5)마다 한 줄 — 문제 패널에서 고른 값(pick)과 풀던 자리(run: 고른 값 + 문제 순서 · 지금 문제).
-- 사용자 기록이라 콘텐츠 표와 섞지 않는다. 다 풀면 run만 비운다(null). 두 기기에서 같이 풀면 마지막에 저장한 쪽이 이긴다.
-- 📒 범위 판의 고른 범위는 처음 값일 뿐이라 브라우저에 그대로 둔다(여기 없음).
create table if not exists public.quiz_resume (
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  format text not null check (format in ('ox', 'mc3', 'mc5')),
  -- { scopeIds, book?, bucket?, openBook? } — jsonb 안은 앱 모양 그대로(camelCase). 모양 · 길이는 서버가 검사한다
  pick jsonb check (pick is null or jsonb_typeof(pick) = 'object'),
  -- { scopeIds, book, bucket, openBook, order, quizId }
  run jsonb check (run is null or jsonb_typeof(run) = 'object'),
  -- 풀던 자리를 마지막으로 저장한 때 — 떠 있는 ▶는 이 과목에서 이 값이 가장 늦은 유형 하나
  run_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, subject_id, format)
);

alter table public.quiz_resume enable row level security;
-- 본인 행만 읽기 · 쓰기, 읽을 수 있는 과목에만. 브라우저는 표에 직접 닿지 않으므로(browser_lockdown) 권한은 서버(service_role)에만 준다 —
-- 정책은 나중에 권한을 잘못 열어도 남의 행이 보이지 않게 두는 두 번째 겹이다
drop policy if exists quiz_resume_own on public.quiz_resume;
create policy quiz_resume_own on public.quiz_resume for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.can_read_subject(subject_id));
revoke all on table public.quiz_resume from anon, authenticated;
grant select, insert, update, delete on table public.quiz_resume to service_role;

notify pgrst, 'reload schema';
