import { defineConfig, devices } from '@playwright/test';

/**
 * 종단 간(E2E) 검사 — 수업 9주차 "사용자 입력부터 최종 화면까지 전체 경로 확인".
 * 로그인 없이 mock 데이터(브라우저 저장소)로 실제 화면을 조작한다. 서버·DB에 연결하지 않는다.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'off',
  },
  projects: [
    { name: 'PC', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: '폰', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5173',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    env: { VITE_DATA_SOURCE: 'mock' },
  },
});
