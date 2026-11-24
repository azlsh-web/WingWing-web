-- 소리 파일 버킷 (L, 2026-11-25) — BGM·효과음 CC0 mp3 96개 (src/features/subject/sound/CREDITS.md)
--
-- 왜 공개: 누구 것도 아닌 CC0 소리라 로그인 전에도 바로 받게 하고, 서명 주소를 만들지 않아도 되게.
-- 쓰기는 막는다: storage.objects에 sounds용 정책을 하나도 만들지 않으므로 브라우저(anon·authenticated)는
--     올리기·바꾸기·지우기·목록 보기를 못 한다. 올리기는 Lead가 서버 secret 키로만 한다 (docs/SECURITY.md 4번).
-- 형식: mp3만 (ogg는 Safari가 못 틀어서 mp3로 바꿔 올림). 가장 큰 곡이 약 6MB라 상한 15MB.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sounds', 'sounds', true, 15728640, array['audio/mpeg'])
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
