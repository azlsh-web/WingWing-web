-- 생명과학 두 과목의 get_snapshot이 WingWing III(과목마다 +1,198문제)로 약 6MB · 3.5~9.7초가 됐다(2026-12-13 실측).
-- 서버는 service_role로 부르는데 service_role에 따로 정한 값이 없어 authenticator의 8초 제한을 물려받는다
-- → 과목 열기가 가끔 57014(statement timeout)로 실패한다.
-- 구조 최적화(나눠 받기 · 캐시)는 따로 하고(사용자 12-13 "시간이 좀 걸리더라도 그냥 받게 하자"), 그동안 서버 역할만 30초까지 기다린다.
-- 브라우저가 직접 쓰는 anon(3초) · authenticated(8초)는 그대로 둔다.
-- 되돌리기: 새 migration에 `alter role service_role reset statement_timeout; notify pgrst, 'reload config';`
alter role service_role set statement_timeout = '30s';
notify pgrst, 'reload config';
