export default {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/tests'],
  testMatch: ['**/*.spec.ts'],
  setupFiles: ['<rootDir>/src/tests/jest.setup.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/tests/**',
    '!src/**/*.dto.ts',
    '!src/config/**',
  ],
};