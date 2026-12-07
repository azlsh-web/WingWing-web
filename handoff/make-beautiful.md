# make-beautiful 집중 모드·탐험 맵 애니메이션 & UI/비주얼 대개선

## 한 일
1. **원형 아이리스 전환 연출 체감 개선** (`useIrisTransition.ts`, `IrisCurtain.tsx`, `IrisCurtain.css`, `FocusMode.tsx`)
   - 기존 `viewBox="0 0 100 100" r="72"` + 급격한 ease-in 커브와 페인트 전 타이머 시작 때문에 화면 모서리 바깥에서 시간 대부분이 소모되던 원인을 해결했다.
   - 실제 뷰포트 픽셀 크기와 중심점(`origin`, 맵 진입/복귀 시 플레이어 위치 기준)에서 가장 먼 모서리까지의 정확한 대각 반지름을 계산해 0% 프레임부터 모서리가 즉시 조여들도록 변경했다.
   - 닫힘 `460ms` · 암전 호흡 `130ms` · 열림 `500ms` 리듬과 끊김 없는 단일 이징 곡선, 얇은 달빛 조리개 링(`vectorEffect="non-scaling-stroke"`), 페인트 동기화(`afterPaint`) 및 `onOpenStart` 콜백을 추가했다. (`prefers-reduced-motion: reduce` 대응 포함)

2. **맵 완료 상태 표시 강화** (`WorldProps.tsx`, `SceneBackdrop.tsx`, `MapleFocusMap.tsx`, `MapleFocusMap.css`)
   - **개념 게시판**: 학습 완료(`✓ 학습` · 스카이블루 깃발·체크 도장·양피지 체크·바닥 링)와 전투 완료(`✓ 완료` · 에메랄드 깃발·체크 도장·바닥 링)를 명확히 구분해 한눈에 보이도록 개선했다.
   - **길목 몹**: 격파 완료된 몹에 상시 표시되는 에메랄드 체크 배지(`✓`)를 부착해 호버하지 않아도 진행 상태를 바로 파악할 수 있게 했다.
   - **종합 결전 보스 & HUD**: 정복 완료 도장·`정복` 태그와 상단 HUD `완료 X/N` 진행률 바(클릭 시 현재 집중 목표로 이동)를 추가했다.

3. **수행 후 맵 복귀 캐릭터·주변 VFX 연출** (`AmoebaSprite.tsx`, `MapleFocusMap.tsx`, `MapleFocusMap.css`, `BossBattle.css`, `battleSfx.ts`)
   - 개념 완료(`개념 완료!`, 시안/민트 톤) 또는 전투 승리(`격파 완료!` / `챕터 정복!`, 골드 톤) 후 맵으로 돌아올 때 아이리스 열림 순간(`onOpenStart` + `110ms`)에 맞춰 복귀 VFX가 터지도록 동기화했다.
   - 아메바의 반달 눈웃음(`^ ^`)과 탄성 점프 리액션, 발밑 방사형 잔광 오라, 이중 확장 빛 링, 12방향 별빛·다이아 파티클, 발아래 성취 배너, 방금 완료한 게시판·몹의 도장 팝·잔광 링, 그리고 은은한 성취 차임(`playReturnChimeSfx`)을 추가했다. (중도 이탈 시 오발동 방지)

4. **길(경로) 길이·탐험 호흡 확장** (`mapLayout.ts`, `MapleFocusMap.tsx`)
   - 전 챕터(7·8·9·12·13장) 및 폴백 레이아웃의 월드 좌표를 확장(`WORLD_SCALE_X = 1.68`, `WORLD_SCALE_Y = 1.56`, 광장 반지름 `108`)해 광장 사이 실제 보행 길목을 약 3배 이상(약 114px → 360px+) 넓혔다.
   - 굽은 도로 샘플링(`18~28` 스텝), 몹 배치 최소 간격(`92px` 우선), 이동 속도(`310`), 원거리 순간이동 기준(`860px`)을 확장된 길에 맞춰 조율해 인접 스테이지 사이를 자연스럽게 걸으며 탐험하는 호흡을 살렸다.

5. **시각 위계 재설계 — 정신없음 해소 & 집중 대상만 강조** (`SceneBackdrop.tsx`, `MapleFocusMap.tsx`, `MapleFocusMap.css`, `WorldProps.tsx`)
   - 배경과 비활성·원거리 길/광장을 차분한 문라이트 슬레이트 톤으로 가라앉히고, 원거리 대기 몹·격파 몹·원거리 안내원·원거리 보스의 상시 바운스/순찰 움직임과 네온 글로우를 제거했다.
   - **플레이어 아메바**(동적 랜턴 광원 포함), **현재 집중 목표 노드**(`지금 목표` 배지 + 광장 조명 링), **현재 진행 경로**(유도 점선 흐름), **활성 구간·근접 대상**만 선명한 색·대비·움직임으로 돋보이게 위계를 정리했다.

6. **전반적 UI·애니메이션 폴리싱** (`MapleFocusMap.*`, `BossBattle.css`, `mapLayout.ts`)
   - 시작 광장에서 아메바·`[Space 개념 보기]` 칩이 게시판 제목을 가리던 겹침을 해소했다(게시판 상단 배치, 스폰 하단 배치, `[Space]` 칩 및 복귀 배너를 아메바 발아래로 배치).
   - 개념 보기 하단 박스에 상단 진행률 선과 완료 상태 뱃지, 완료 CTA 강조를 더했다.
   - OX 전투 바닥 중앙에 아메바가 서 있을 때 바닥 `힌트` 글자와 겹치던 문제를 완화하고, 아레나 테두리·전리품 카드 등장 애니메이션·모션 축소 대응을 다듬었다.

7. **아이리스 전환 로딩 준비 동기화 및 FocusMode 선로딩** (`useIrisTransition.ts`, `IrisCurtain.*`, `FocusMode.tsx`, `MapleFocusMap.tsx`, `src/features/subject/index.tsx`)
   - `useIrisTransition`에 `waitForReady` 준비 게이트(`IRIS_READY_TIMEOUT_MS = 8000` 안전 상한)와 포그라운드 2프레임 `requestAnimationFrame` 페인트 보장을 추가해, 로딩·마운트·이미지 디코딩이 끝나기 전에는 아이리스가 절대 열리지 않도록 했다.
   - `SubjectScreen`(`index.tsx`)에서 집중모드 청크를 단일 프로미스·모듈 캐시(`preloadFocusMode`)로 공유하고 과목 로드 후 유휴 시간(`requestIdleCallback`)·버튼 호버/포커스 시 미리 받아 두며, 이미 로드된 모듈은 `<Suspense>` 지연·스켈레톤 깜빡임 없이 즉시 마운트한다.
   - `MapleFocusMap` 초기 뷰포트 측정·카메라 중앙 정렬을 `useLayoutEffect`로 앞당기고, `waitForImagesIn`으로 스프라이트 디코딩 완료를 확인한 뒤 `onReady`를 통지하도록 연결했다(초기 진입 · 챕터 전환 · 맵↔개념↔전투 내부 전환 모두 적용, 중복 클릭 및 동일 챕터 재선택 가드 포함).
   - 암전(`closed`) 상태가 네트워크 지연으로 0.45초 이상 이어질 때만 중앙에 잔잔한 빛 호흡 링(`.iris-curtain-wait`)이 나타나도록 추가했다(일반 빠른 전환엔 노출되지 않음).

## 완료 기준 — 통과/미통과, 확인 방법
- `npm test` 통과 — 51개 테스트 파일, 291개 테스트 전체 통과 (`battle.test.ts`에 확장된 길 길이·스폰 위치·아이리스 타이밍·준비 대기 상한 검증 추가, `skeleton.test.ts` 통과).
- `npx eslint src/features/subject/focus src/features/subject/index.tsx` 통과 — 수정 범위 내 린트 오류/경고 0건 (`npm run lint` 전체 실행 시 소유 범위 외 `server/scripts/workflow.ts:440`의 기존 `no-irregular-whitespace` 1건만 존재).
- `npm run build` (`tsc -b && vite build`) 통과 — TypeScript strict 검사 및 프로덕션 번들 빌드 성공.
- 개발 서버(`npx vite --mode bio`) + Orca 내장 브라우저에서 생명과학 7장·9장 집중 모드 직접 확인:
  - 원형 아이리스 닫힘 중간 프레임 정원·달빛 링 확인 및 프레임별 스케일 변화 측정 (`0.99 → 0.00` 매끄러운 축소 확인).
  - 진입 시 `MutationObserver` 실측 결과: `is-closed`에서 FocusMode 동기 마운트(`FocusSkeleton` 0회, `imgsLoaded: 0/8`) → 이미지 8/8 로드·디코딩 및 2프레임 페인트 완료 후 `is-opening` 진입 확인. 챕터 전환(7장 → 9장) 및 맵↔개념 전환도 모두 `is-opening` 첫 프레임에 대상 화면 즉시 표시 확인, 콘솔 오류 0건.
  - 초기 맵, 개념 완료 직후 복귀 VFX 피크 프레임(`^ ^` 아메바·빛 링·파티클·`개념 완료!` 배너), 다단계 진행 맵(완료 깃발·체크 도장·격파 몹 `✓` 배지·활성 경로·비활성 차분화), 개념 보기, OX 전투 화면 모두 스크린샷으로 시각 검증 완료.
- 보안 영향 없음 (클라이언트 UI·애니메이션·레이아웃 변경만 포함, API·업로드·인증·의존성 변경 없음).

## 남은 일
- 없음.

## 제안:
- 소유 범위 외 `server/scripts/workflow.ts` 440행에 기존 `no-irregular-whitespace` ESLint 오류가 남아 있어 Lead 통합 시 함께 정리하면 `npm run lint` 전체 통과가 깔끔해집니다.
- `src/features/subject/index.tsx`에서 집중모드 진입 시 게임기 버튼 좌표(`origin`)를 `runGameIris`에 넘겨 주면, 과목 화면에서 집중모드로 들어갈 때도 버튼 위치에서 원형 아이리스가 닫히고 열리는 일관된 연출을 확장할 수 있습니다.
