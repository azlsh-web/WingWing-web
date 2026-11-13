-- 보기 설정을 계정에 (2026-11-14 사용자 결정): 어느 기기로 들어와도 같은 펫쌤 · 펫쌤 설명 켜짐 · 출처 쪽 보이기.
-- 모양 예: {"voice":"hype","showNotes":true,"showSources":false}. 서버가 아는 키만 받아 합친다(users.service updateProfile)
alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;
