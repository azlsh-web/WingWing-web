-- 과목마다 펜 허용 (2026-11-14 사용자 결정): 친구는 관리자가 켠 과목에서만 필기에 펜을 쓴다.
-- 장을 다시 반영하면 블록이 새로 생겨 그 장의 펜이 사라지므로, 내용이 굳었다고 볼 때 켠다.
-- 펫쌤 설명·브릿지에는 켜도 못 쓴다(서버 records.service addMark가 막는다). 주인은 언제나 된다.
alter table public.subjects add column if not exists pen_enabled boolean not null default false;
