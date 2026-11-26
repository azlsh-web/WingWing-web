-- 포스트잇 색 (2026-11-27 사용자 결정): 펜과 같은 노랑·초록·파랑·분홍 중 하나. 비어 있으면 노랑으로 그린다.
-- 접기·펴기·끌어 옮긴 자리는 기기마다 다르게 두고 싶은 화면 상태라 DB에 두지 않는다(브라우저 저장소).
alter table public.user_notes add column if not exists color text check (color is null or color in ('yellow', 'green', 'blue', 'pink'));
