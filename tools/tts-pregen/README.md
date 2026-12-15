# 🎧 쌤 목소리 미리 만들기

폰은 GPU가 없으면 문장 만드는 시간이 소리 길이의 약 2배라 듣기를 따라가지 못한다. 한 과목의 쌤 기본 목소리를 PC에서 미리 만들어 Storage(공개 버킷 `sounds`의 `tts/`)에 두면, 폰은 받아서 틀기만 한다(`src/features/subject/notes/tts/remoteAudio.ts`).

- 파일: `tts/<열쇠>.ogg` (24kbps Opus). 열쇠 = 앱의 `audioKey`(모델 · 다듬기 횟수 · 목소리 · 글자) — 기기에 남길 때와 같다.
- 목록: `tts/<과목 id>.json` = 열쇠 앞 16자. 목록이 없는 과목은 앱이 아무것도 묻지 않는다.
- 쌤 기본 목소리 · 공식 글만. ⚙️에서 목소리를 바꿨거나 ✏️로 고친 문장, 🪄로 다시 반영한 문장은 목록에 없어 기기에서 만든다 → **과목 글을 다시 반영하면 이 순서를 다시 돌린다.**
- 자리: 무료 Storage 1GB. 생명과학 NEW 한 과목(18.7시간)이 약 190MB.

## 순서 (생명과학 NEW = `49cf30ec-2ac6-4d1b-a21e-4f930fa139dc`)

1. 사이트 글 받기 (읽기만):
   ```bash
   S=<과목 id>
   npx supabase db query --remote=<ref> --read-only "select id, parent_id, position, kind, label from nodes where subject_id='$S'" > nodes.json
   npx supabase db query --remote=<ref> --read-only "select b.id, b.node_id, b.kind, b.position, b.current_revision_id, b.anchor_block_id, b.note, b.item_key, r.markdown, r.media_keys, r.source from content_blocks b join nodes n on n.id=b.node_id join block_revisions r on r.id=b.current_revision_id where n.subject_id='$S'" > blocks.json
   npx supabase db query --remote=<ref> --read-only "select id, key, storage_path <> '' as filled from public.assets where subject_id='$S'" > assets.json
   ```
2. 모델 파일(Hugging Face `supertone-oss-archive/supertonic-3`의 `onnx/` · `voice_styles/`)을 로컬 서버로 열고 `VITE_TTS_MODEL_URL=<그 주소> npx vite --mode bio --port <빈 포트>`.
3. `node tools/tts-pregen/lines.mjs <origin> nodes.json blocks.json assets.json lines.json` — 앱이 그린 화면에서 듣기와 똑같은 문장을 쌤 셋 몫으로 뽑는다(`Listen.tsx`의 bio 모드 전용 `__listenLines`).
4. `node tools/tts-pregen/make.mjs <origin> lines.json .local/tts-<이름> 24` — GPU로 만든다. 멈추면 다시 돌리면 이어서.
5. `node tools/tts-pregen/manifest.mjs .local/tts-<이름> <과목 id>`
6. 올리기 (Storage 쓰기 — 사용자에게 먼저 묻는다):
   ```bash
   npx supabase storage cp -r .local/tts-<이름> ss:///sounds/tts --experimental --remote=<ref> --yes --content-type audio/ogg --cache-control "public, max-age=31536000, immutable"
   npx supabase storage cp .local/<과목 id>.json ss:///sounds/tts/<과목 id>.json --experimental --remote=<ref> --yes --content-type application/json --cache-control "public, max-age=300"
   ```
