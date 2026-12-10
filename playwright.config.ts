import { defineConfig, devices } from '@playwright/test';

// 여러 worktree가 함께 돌 때 남의 개발 서버에 붙지 않게 PW_PORT로 포트를 바꿀 수 있다 (기본 5173)
const PORT = Number(process.env.PW_PORT ?? 5173);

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
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  projects: [
    { name: 'PC', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: '폰', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: !process.env.CI,
      env: { VITE_DATA_SOURCE: 'mock' },
    },
    // 탐험 맵 검사: 생명과학 NEW의 개념과 게임 글을 쓰는 모의 데이터
    {
      command: `npm run dev -- --mode bio --host 127.0.0.1 --port ${PORT + 1} --strictPort`,
      url: `http://127.0.0.1:${PORT + 1}`,
      reuseExistingServer: !process.env.CI,
      env: { VITE_DATA_SOURCE: 'mock' },
    },
  ],
});
