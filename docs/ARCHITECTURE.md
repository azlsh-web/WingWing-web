# WingWing 구조 지도

> 2026-11-13 리팩토링(L3) 뒤의 구조. 그림으로 본 보드: https://claude.ai/artifact/MFTXTBvgUN6CkZhmDqWcVk
> 데이터의 기준은 [`src/types/schema.ts`](../src/types/schema.ts) v2. 로그인·권한은 [`AUTH.md`](AUTH.md), 서버는 [`server/README.md`](../server/README.md).
> 옛 문서(Wave 1 분업표, 아키텍처 검토, 사용자 흐름 v1, 프롬프트 설계, 데이터 설계)는 [`archive/`](archive/)에 있다. 지금 구조와 다르다.

## 1. 폴더

```
src/
  app/                 셸·라우팅(App.tsx), 화면 props 계약(contracts.ts)            — Lead
  components/ pages/ contexts/ services/ config/ utils/ types/auth.ts
                       로그인·열람 신청·관리 화면. 8주차 실습 client 구조 그대로
  core/                순수 계산. UI는 core/index.ts에서만 가져온다
    tree · position · hash · mastery · insights · term · clock
    content.ts         v2 묶기: 단원 블록 → 항목 + 펫쌤 설명 + 포스트잇, 문제가 묻는 항목, 개념 N개 중 M개
    roundtrip/         사이트 안 🪄·⚔️ AI 왕복(프롬프트 복사 → 답 붙여넣기 → 반영). 나중 기능, v1 블록을 만든다
  data/
    port.ts            DataPort — UI가 데이터에 닿는 유일한 길                          — Lead
    DataProvider.tsx   useData() 훅. VITE_DATA_SOURCE = api | mock
    http/              api: Express로 (httpPort), 행 변환(rows), 스냅숏 변환(snapshot)
    mock/              mock: 브라우저 IndexedDB, 로그인 없음. 시드에 v2 샘플(9장)
  features/
    home/              학기·과목 카드·달력·DayPanel
    subject/           과목 화면 조립(index.tsx), 그림(images.tsx), subject.css
      notes/           목차 · 2열 필기(항목 → 펫쌤 설명 → 출처) · 포스트잇 · 펜 · 🎧 · 고치기
      quiz/            문제 풀기 · 📒 문제집 · ⚔️ 도전
      magic/           🪄 자료 넣기 · 글자 뽑기 · PDF 자르기 · zip
  ui/                  공용 부품, tokens.css
server/                Express(TypeScript). 모든 DB 요청을 secret 키로. 미들웨어 isAuthenticated → requireApproved → requireAdmin
supabase/migrations/   DB 표·함수. 올리기는 사용자가 터미널에서 `npx supabase db push --remote --yes`
prompts/               사이트 🪄 왕복용 프롬프트 템플릿
docs/                  이 지도, AUTH.md, ORCA_SETUP.md, archive/
```

규칙
- feature끼리 import하지 않는다. `subject/` 안의 하위 폴더끼리는 가져다 써도 된다(한 화면이라서).
- 브라우저는 로그인과 파일 올리기(서버가 준 서명 URL)만 Supabase에 직접 한다. 나머지는 Express.

## 2. 데이터 흐름

**볼 때 (친구·나)**
로그인 → `httpPort.getSnapshot` → Express `GET /api/subjects/:id/snapshot`(열람 권한 확인) → DB 함수 `get_snapshot`
→ `snapshotFromRaw` → `SubjectSnapshot` → `core/content.unitBlocks` → `subject/notes/Reading`.

**만들 때 (관리자, 생명과학부터)**
로컬 자료(`…\WingWing\<과목>\BaseData\`) → 지시서 zip → AI → 결과 → 검사기 → 관리자 API로 반영(`apply_plan`, 한 트랜잭션, 되돌리기 가능).
지시서·검사기·실행 기록은 다음 단계에서 `tools/workflow/`와 `docs/WORKFLOW.md`로 만든다.

## 3. 콘텐츠 v2 (2026-11-13)

| 무엇 | 어디 |
|---|---|
| 항목(▸) 하나 = `concept` 블록 하나, 단원 안 `position` 순서 | `ContentBlock` |
| 펫쌤 설명 = 단원 `bridge` 블록(들어가며, 단원 맨 앞) + 항목마다 `supplement` 블록(`anchorBlockId` 아래, `note: {style: explain\|emphasis, lectureDate?}`). AI 기본, 날짜 = 그 수업 전사본으로 보정 | `ContentBlock` |
| 출처 쪽 `sources: [{materialId, from, through}]` — 고쳐도 이어받음(DB 트리거) | `BlockRevision`, 장 노드 `TreeNodeRow` |
| 문제가 묻는 항목 `blockIds`, 선지마다 다시 볼 항목 `reviewBlockId` | `Quiz`, `QuizChoice` |
| 몇 주차 자료 `week` | `Material` |
| v1 옛 블록 `speech`는 읽기만 (옛 과목·사이트 🪄 왕복) | |

마이그레이션: `supabase/migrations/20261113000000_content_v2.sql` (칸 추가만). 서버 테스트 `server/tests/migrations.postgres.ts`가 모든 마이그레이션을 PGlite에 올려 v2 칸이 `apply_plan → get_snapshot`으로 오가는지 본다.

## 4. 명령

```bash
npm test && npm run lint && npm run build   # 화면
cd server && npm test                       # 서버 + SQL
```
