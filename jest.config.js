const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

const customJestConfig = {
  testEnvironment: 'jest-environment-jsdom',
  setupFiles: ['<rootDir>/src/__tests__/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // Exclude e2e (Playwright) and .next from Jest runs
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/.next/',
    '<rootDir>/e2e/',
    '<rootDir>/src/__tests__/jest.setup.js',
  ],
  // Transform ESM packages that Jest can't handle natively
  transformIgnorePatterns: [
    '/node_modules/(?!(@langchain|langchain|@langchain/langgraph|@langchain/core|@langchain/community|@langchain/ollama|llamaindex)/)',
  ],
  // Allow up to 30s for integration tests that do async work
  testTimeout: 30000,
};

module.exports = createJestConfig(customJestConfig);
