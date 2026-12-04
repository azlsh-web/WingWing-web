# WingWing 서버

Express·TypeScript API입니다. Supabase Auth로 사용자를 확인하고 PostgreSQL에서 과목, 문제, 학습 기록을 관리합니다. 데이터베이스 정의와 마이그레이션은 `supabase/`에 있습니다.

## 로컬 실행

1. 개발용 Supabase 프로젝트에 `supabase/migrations`를 순서대로 적용합니다. 기존 운영 DB를 연결할 때는 적용된 버전을 먼저 확인합니다.
2. `server/.env.example`을 `server/.env`로 복사하고 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CLIENT_URL`을 설정합니다. `CLIENT_URL`의 로컬 값은 `http://127.0.0.1:5173`입니다.
3. `server/`에서 Node.js 24로 `npm ci --include=dev`, `npm run dev`를 실행하고 `http://localhost:3000/health`를 확인합니다.

## 배포와 확인

Render에서 이 저장소의 `server/`를 루트로 설정합니다. `render.yaml`에 빌드 명령 `npm ci --include=dev && npm run build`, 시작 명령 `npm start`, 상태 확인 경로 `/health`를 맞춰 두었습니다. 운영 비밀 키는 Render에서 직접 설정합니다. 배포 주소는 [WingWing API 상태](https://wingwing-api.onrender.com/health)에서 확인합니다.

`server/`에서 `npm run typecheck`, `npm test`, `npm run build`, `npm run security:check`를 실행합니다. SQL 테스트는 임시 PostgreSQL에 마이그레이션을 올립니다. 운영 검증에서는 `/health`와 별도로 로그인 후 실제 과목 조회 및 기록 저장을 확인합니다.
