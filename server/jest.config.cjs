/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // testMatch(glob)는 경로에 .claude 같은 점 폴더가 있으면(worktree) 테스트를 못 찾는다 — roots + 정규식으로
  roots: ['<rootDir>/tests'],
  testRegex: '\\.test\\.ts$',
  collectCoverageFrom: ['src/**/*.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
};
