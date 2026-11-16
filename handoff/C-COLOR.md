# C-COLOR 색상·다크 테마

## 한 일

- 사용자와 합의한 세션 ID: `C-COLOR`. 담당은 사이트 전체의 색상과 단일 다크 테마.
- 사용자 지시로 정한 수정 범위: 아래 CSS의 색상·색상 상태 표현과 이 인수인계 파일. 공용 색상 토큰 변경도 이번 테마 작업에 포함한다.
  - `src/ui/tokens.css`
  - `src/ui/ui.css`
  - `src/features/home/home.css`
  - `src/features/subject/subject.css`
  - `src/features/subject/phone.css`
  - `src/features/subject/quiz/QuizPanel.css`
- 기기 테마에 따른 자동 분기를 없애고 무채색 다크 테마 하나로 고정했다. 배경 `#101010`, 카드 `#191919`, 보조 면 `#202020`, 본문 `#ededed`.
- 주요 버튼은 흰 바탕·검정 글씨, 선택·호버는 중간 회색, 초점 테두리는 밝은 색으로 통일했다. 브라우저 기본 컨트롤에도 dark color-scheme과 무채색 accent-color를 적용했다.
- 포스트잇·별표·실시간 수업 표시·그림자의 유채색과 개별 CSS의 직접 색상값을 공통 토큰으로 정리했다.
- 정답·오답은 명도 외에도 실선/점선, 정답/오답 문구, 진행도의 O/△/X 기호로 구분한다.
- 저장된 학습 표시의 의미를 유지하도록 4색 형광펜은 기존 다크 팔레트를 사용한다. 원본 PDF·이미지, 펫쌤·이모지는 원래 색을 유지한다.
- 컴포넌트 계약·데이터·로직·레이아웃·타이포그래피·의존성은 변경하지 않았다.
- 작업 브랜치: `c-color`.

## 완료 기준 — 통과/미통과, 확인 방법

- 통과: `npm test` — 20개 파일, 101개 테스트.
- 통과: `npm run build` — 타입 검사와 Vite 빌드. 기존 500 kB 청크 크기 경고는 남는다.
- 미통과: 기본 `npm run lint` — `.claude/worktrees/dead-code`까지 수집해 TypeScript ESLint의 tsconfigRootDir 추론이 충돌한다. 설정 파일은 이번 소유 범위 밖이므로 수정하지 않았다.
- 통과: `npx eslint . --ignore-pattern '.claude/**'` — 중첩 작업 폴더를 제외한 프로젝트 검사.
- 통과: Orca 브라우저에서 1440×1000, 390×844 화면을 캡처해 홈·학습 본문·목차·문제 선택·OX 풀이·오답/정답·메모·과목 정보 모달·입력창·선택 버튼·안내 패널을 확인했다. 샘플 풀이 변경은 `?db=memory`에서만 수행했다.
- 통과: 정적 팔레트 검사에서 형광펜을 제외한 모든 6자리 HEX 토큰이 무채색임을 확인했다. 색상 직접 지정은 `tokens.css`로 모았다.
- 통과: 본문/카드 15.02:1, 보조 문구/보조 면 6.46:1, 보조 문구/메모 6.08:1, 주요 버튼 17.45:1, 경고 8.26:1, 오류 9.81:1. 확인한 텍스트 조합은 모두 4.5:1 이상.

## 남은 일

- 로그인·실제 관리자 화면은 현재 mock 모드에서 접근할 수 없어 직접 화면 검증하지 않았다. 공통 토큰은 해당 화면의 기존 CSS에도 적용된다.
- 기본 lint의 중첩 작업 폴더 수집 문제는 공용 설정 담당이 정리해야 한다.
- 다음 `main` 자동 배포에서도 테마를 유지하려면 Lead가 `c-color`의 색상 변경을 `main`에 반영해야 한다. 이번에는 기존 협업 규칙에 따라 병합·push 없이 Vercel CLI로 운영 배포했다.

## 운영 배포 — 2026-11-16

- 사용자 후속 지시: "배포까지 해".
- 운영 주소: https://wingwing-web.vercel.app
- Vercel 프로젝트: `azlsh-web/wingwing-web` (`prj_jyVt0CcIUIv1U60rTd2qIzWoiXew`).
- 배포 ID: `dpl_CcUuQqY6JCx4n84B5c6pdCDJok1U`, 상태 `READY`, 환경 `production`, 프레임워크 Vite, 준비 시간 약 17.4초.
- 고유 배포 주소: https://wingwing-8prmtekrk-azlsh-web.vercel.app
- 배포 준비 중 다른 세션의 운영 변경을 발견했다. 최신 `origin/main`의 `aead4d22595e761746477bd2edec6c7ab24e0ff0`을 임시 폴더에 추출하고, 이 세션 커밋 `f1bc0fe91599a3129c54adbe2af610dac3afdfa0`의 CSS 6개 파일 변경만 적용했다. 다른 세션의 최신 기능·삭제·되돌리기를 유지했다.
- 색상 패치 범위: `git diff --unified=0 d30b0154b8922d5e3545beafd771ce8ce37cddb1 f1bc0fe91599a3129c54adbe2af610dac3afdfa0 -- src/ui/tokens.css src/ui/ui.css src/features/home/home.css src/features/subject/subject.css src/features/subject/phone.css src/features/subject/quiz/QuizPanel.css`. 최신 소스에서 `git apply --check --unidiff-zero`를 통과한 뒤 적용했다.
- 실제 배포 소스로 재검증: 테스트 22개 파일·110개 테스트 통과, 타입 검사·Vite 빌드 통과.
- 기존 운영 환경 설정으로 `--prod --skip-domain` 빌드를 생성하고 HTML·CSS를 확인한 뒤 `vercel promote`로 운영 도메인에 반영했다.
- 운영 URL HTTP 200, 스타일 파일 `/assets/index-CYF-g5SZ.css`, 배경 `rgb(16, 16, 16)`, 글자 `rgb(237, 237, 237)`, `color-scheme: dark` 확인.
- 운영 브라우저의 기존 익명 세션으로 열람 신청 화면이 표시됐다. 해당 화면의 다크 테마를 캡처해 확인했고 브라우저 콘솔 오류는 없었다. 계정 상태나 로그인 정보는 변경하지 않았다.
- 해당 배포의 최근 10분 Vercel 런타임 오류 로그 조회 결과 0건. 정적 프런트엔드 검사이며 Render 백엔드 전체 상태를 검증한 것은 아니다.
- 보호된 배포 확인 과정에서 CLI가 자동 생성한 임시 검증용 우회 자격은 확인 후 폐기했다.

## 제안:

- Lead가 세션 목록에 `C-COLOR = 색상·다크 테마`와 위 소유 파일을 등록하면 이후 디자인 세션의 동시 수정을 피할 수 있다.
- 다른 디자인 세션은 색을 추가할 때 이 파일에 기록된 토큰을 재사용하고, 새 색이 필요하면 C-COLOR 담당과 조율한다.
- Lead가 ESLint 공용 설정에서 `.claude/**` 제외 또는 명시적 `tsconfigRootDir`을 검토한다.
