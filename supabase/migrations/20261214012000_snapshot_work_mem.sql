-- 과목 열기(get_snapshot)가 임시 파일을 쓰지 않게 (2026-12-14 01:10, 무한 로딩 사고)
-- 원인: work_mem 2MB라 jsonb_agg 정렬이 매번 디스크 임시 파일로 넘침(누적 27,806개 · 58GB). DB는 51MB로 캐시 적중 100%인데,
--   무료 요금제 디스크 한도가 바닥나자 임시 파일을 쓰는 과목 열기만 30~95초로 느려져 57014 · 연결 시간 초과.
-- 방법: 이 함수에만 work_mem 64MB(과목 하나 결과 약 10MB). 다른 질의 · 역할은 그대로.
-- 되돌리기: alter function public.get_snapshot(uuid) reset work_mem;
alter function public.get_snapshot(uuid) set work_mem = '64MB';
