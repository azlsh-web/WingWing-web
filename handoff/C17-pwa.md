# C17-pwa 폰에서 주소창 없이 열리게 (홈 화면에 추가 = 웹 앱)

## 한 일
- `public/manifest.webmanifest`: name · short_name "WingWing", start_url · scope "/", display standalone, 바탕 · 테마 색 #101010(tokens.css 기본 다크 `--color-bg`), 아이콘 192 · 512(any) + 512 maskable.
- `public/app/` 아이콘 4개(icon-192 · icon-512 · icon-maskable-512 · apple-touch-icon 180): `favicon.svg`를 헤드리스 Chrome `--screenshot`으로 찍어 만듦(새 패키지 없음). maskable · 아이폰용은 꽉 찬 사각 바탕 + 그림을 가운데 80%(안전 영역)로. UI 아이콘(`public/icons/`)과 섞이지 않게 폴더를 나눴다.
- `index.html`: `<link rel="manifest">`, theme-color 2개(media 밝음/어두움), apple-mobile-web-app-capable · status-bar-style black-translucent · title, mobile-web-app-capable, apple-touch-icon, viewport-fit=cover.
  - 앱 기본 테마는 기기 밝기와 상관없이 다크라서, 첫 화면 전 스크립트가 theme-color 두 개를 **고른 앱 테마의 밝기**(없으면 다크)로 덮어쓴다. 기기가 라이트 모드여도 다크 앱 위에 흰 윗줄이 뜨지 않게.
- 안전 영역: `src/ui/tokens.css`에 `#root { padding-top: env(safe-area-inset-top, 0px) }` 한 줄. 아래는 이미 폰 아래 막대(`Rail.css`) · 풀이 막대(`QuizPanel.css`)가 `safe-area-inset-bottom`을 쓰고 있어 그대로. 일반 브라우저에선 0이라 바뀌는 것 없음.
- ⚙ 설정 `❔ 사용법 다시 보기` 아래 한 줄(`PetMenu.tsx`): 아이폰 "사파리 공유 → 홈 화면에 추가…", 안드로이드 "크롬 ⋮ → 홈 화면에 추가…". PC이거나 이미 앱으로 열었으면(display-mode standalone / navigator.standalone) 안 보인다.
- WhatsNew 11/30 "📱 폰은 홈 화면에 추가" 한 줄.
- 서비스 워커 · 오프라인 캐시는 만들지 않음(브리프대로).

## 완료 기준 — 통과/미통과, 확인 방법
- 통과: `npm run build` → `dist/manifest.webmanifest` · `dist/app/*.png` 4개 들어감. `vite preview`(dist)에 헤드리스 Chrome CDP `Page.getAppManifest` → **errors []**, 아이콘 4개 · manifest 모두 200(manifest는 `application/manifest+json`).
- 통과: 폰 390×844 + `Emulation.setSafeAreaInsetsOverride`(위 47 · 아래 34, 아이폰 노치 흉내)로 학습 · ☰ 목차 · 시험지 · ⚙ 설정 · 홈 사용법 안내를 캡처. 고치기 전엔 제목 · ☰ 머리줄이 위 47px 안에 깔렸고, 고친 뒤엔 모두 그 아래에서 시작. 아래 막대는 원래대로 홈 바 위.
- 통과: `npm test` 221/221, `npm run lint`, `npm run build`, e2e(PC · 폰) 63 통과 · 1 건너뜀(원래 건너뛰는 것).
- ww-check: 바뀐 화면 파일 3개, 규칙 어긴 곳 없음.
- 미확인: 실기기(아이폰 · 안드로이드)에서 홈 화면에 추가한 뒤 실제 모습 · 로그인.

## 로그인(구글 · 아주대) — 코드로 본 것
- `src/services/authApi.ts`의 `socialLogin`은 `supabase.auth.signInWithOAuth({ redirectTo: origin + '/auth/callback' })` — **팝업이 아니라 같은 창 리다이렉트** 방식. `skipBrowserRedirect`도 없다.
- 안드로이드(크롬 웹 앱): 범위(scope "/") 밖인 accounts.google.com · supabase.co는 앱 창 안의 Custom Tab으로 열리고, `/auth/callback`으로 돌아오면 다시 앱 창으로 들어온다 — 보통 끊기지 않는다.
- 아이폰(홈 화면 웹 앱): 외부 도메인으로 가는 리다이렉트가 웹 앱 창 안에서 이어지는 경우가 많지만, iOS 버전에 따라 사파리로 튀어 나가면 로그인 세션이 사파리 쪽에만 남는다(웹 앱과 사파리는 저장소가 따로). 그러면 웹 앱에서 다시 로그인해야 한다. **실기기 확인이 필요**.
- 한 번 로그인하면 Supabase 세션은 웹 앱의 localStorage에 남아 매번 로그인하지 않는다.

## 사용자 확인 방법 (실기기 한 줄)
배포 뒤 폰에서 사이트를 열고 아이폰은 사파리 공유 → 홈 화면에 추가, 안드로이드는 크롬 ⋮ → 홈 화면에 추가(또는 "앱 설치") → 홈 화면의 WingWing 아이콘으로 열어 주소창이 없는지, 맨 위 제목이 시계 · 노치에 안 가리는지, 로그아웃 후 구글 로그인이 앱 창으로 돌아오는지 본다.

## 남은 일
- 실기기 확인(위 한 줄). 특히 아이폰 로그인.
- 테마를 앱 안에서 바꾸면 theme-color는 새로고침 전까지 그대로(안드로이드 윗줄 색만 해당).
- 로그인 화면 `.auth-page { min-height: 100svh }`는 웹 앱에서 위 여백만큼 살짝 스크롤이 생길 수 있다(내 범위 밖 파일이라 안 고침).

## 제안:
- `src/ui/themes.ts`의 `apply()`에서 `meta[name=theme-color]` content도 같이 바꾸면 테마를 바꾸는 즉시 안드로이드 윗줄 색이 맞는다(한 줄, src/ui 담당이 판단).
- `src/components/auth.css` `.auth-page`의 `min-height: 100svh` → `100%`(#root 안에서 위 여백을 빼고 꽉 차게).
- 아이콘 다시 만들 일이 있으면 favicon.svg → PNG 생성 스크립트를 `tools/`에 둘지(이번엔 scratchpad에서 한 번 돌림, 헤드리스 Chrome `--screenshot`).

보안: 새 정적 파일(manifest · PNG)과 meta 태그만, 외부 요청 · API · 업로드 · 패키지 변경 없음.
