-- 🎧 미리 만든 쌤 목소리(tools/tts-pregen)를 공개 버킷 sounds의 tts/ 아래에 둔다 (사용자 2026-12-15).
-- 파일은 Ogg Opus(audio/ogg), 과목마다 열쇠 목록 하나(application/json). 효과음 mp3는 그대로 받는다.
-- 쓰기 정책은 여전히 없다: 브라우저(anon · authenticated)는 올리지 못하고, 관리자 도구(서비스 키 · CLI)만 올린다.
update storage.buckets
set allowed_mime_types = array['audio/mpeg', 'audio/ogg', 'application/json']
where id = 'sounds';
