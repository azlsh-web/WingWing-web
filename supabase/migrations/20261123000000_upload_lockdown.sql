-- 업로드 잠그기 (L, 2026-11-23) — docs/SECURITY.md 4번
--
-- 왜: assets 버킷이 application/octet-stream(= 아무 파일)과 image/svg+xml(안에 스크립트를 넣을 수 있음)을 받고 있었다.
--     브라우저는 이제 형식을 정해서 올리고(src/core/uploadPolicy.ts), 서버는 행을 저장할 때 올라간 파일을 다시 본다
--     (server/src/utils/uploadPolicy.ts). 버킷은 마지막 방어선이라 같은 표만 받는다.
-- 크기: 자료 원본 상한 45MB (큰 PDF는 브라우저가 조각으로 나눈다). 그림 10MB는 서버가 본다(버킷은 하나라 큰 쪽에 맞춘다).
-- 이미 올라간 파일은 그대로 둔다 — 버킷 설정은 새로 올리는 파일에만 걸린다.

update storage.buckets
set allowed_mime_types = array['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'application/pdf', 'text/plain', 'text/markdown'],
    file_size_limit = 47185920
where id = 'assets';
