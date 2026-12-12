-- 🎧 쌤 목소리 버킷 (2026-12-12) — 서버가 Gemini TTS로 만든 한 문장짜리 WAV (server/src/services/tts.service.ts)
--
-- 왜 비공개: 과목 글(비공개 과목 포함)을 읽은 소리라 주소만 알면 누구나 받게 두지 않는다. 서버가 secret 키로만 읽고 쓴다.
-- 정책을 하나도 만들지 않는다: 브라우저(anon·authenticated)는 올리기·받기·목록 보기를 못 한다 (sounds 버킷과 같은 방식).
-- 형식: audio/wav만. 한 문장(400자 안쪽, 24kHz 16bit 모노)은 1MB를 넘지 않아 상한 4MB.
-- 이 버킷이 없어도 듣기는 된다 — 서버가 저장만 못 하고 매번 새로 만든다(로그 "[TTS] 저장 실패").

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tts', 'tts', false, 4194304, array['audio/wav'])
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
