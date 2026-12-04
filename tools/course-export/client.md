# WingWing 클라이언트

대학 수업의 개념과 문제를 함께 복습하는 React·TypeScript 웹 앱입니다. 배포 주소는 [WingWing](https://wingwing-web.vercel.app/)입니다.

## 로컬 실행

Node.js 24에서 `npm ci`와 `npm run dev`를 실행한 뒤 `http://127.0.0.1:5173`을 엽니다. 기본 모드는 샘플 데이터로 화면을 확인합니다. Express와 연결할 때는 `.env.example`을 `.env.local`로 복사하고 다음 값을 넣습니다.

| 환경 변수 | 설정 |
|---|---|
| `VITE_DATA_SOURCE` | `api` |
| `VITE_API_BASE_URL` | 로컬 Express는 `http://localhost:3000`, 배포용은 Render API 주소 |
| `VITE_SUPABASE_URL` | 서버와 같은 Supabase 프로젝트 주소 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase 공개 키 |

Supabase Auth에서 `http://127.0.0.1:5173/auth/callback`을 허용합니다. Vercel에 배포할 때는 Vite, 빌드 명령 `npm run build`, 출력 폴더 `dist`와 운영 환경 변수를 설정합니다. 운영 복귀 URL은 `https://wingwing-web.vercel.app/auth/callback`입니다.

## 확인

`npm run lint`, `npm test`, `npm run build`, `npm run security:check`를 실행합니다. 브라우저 검사는 `npx playwright install chromium` 뒤에 `npm run e2e`로 실행합니다. 배포 후 Google 로그인, 과목 조회, 풀이 저장, 새로고침 후 기록 복원을 확인합니다. 공개 검색에는 루트 소개만 게시하며 `robots.txt`와 `sitemap.xml`은 현재 운영 주소를 사용합니다.
