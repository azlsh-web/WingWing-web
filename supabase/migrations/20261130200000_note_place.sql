-- 포스트잇을 놓은 자리 (2026-11-30 사용자 결정): PC·폰 어디서나 같은 문단 옆에 오도록 서버에 둔다.
-- { node: 단원 ID, x·y: 단원 상자 폭·높이에 대한 비율, block·by: 가장 가까운 본문 블록과 그 높이에 대한 비율 } — 서버(records.service notePlace)가 모양을 검사한다.
-- 접기·펴기는 기기마다 다르게 두는 화면 상태라 여전히 브라우저 저장소에 둔다.
alter table public.user_notes add column if not exists place jsonb check (place is null or jsonb_typeof(place) = 'object');
