/**
 * Jest configuration for the khmer-nlp-toolkit.
 *
 * Kept as a CommonJS file so Jest's own resolver can load it without
 * any extra Babel / TypeScript wiring — the library source is shipped
 * as native ESM JavaScript with full JSDoc types.
 */
module.exports = {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/index.js'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  verbose: true
};
