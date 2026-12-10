import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/dist/**',
    '**/node_modules/**',
    'legacy/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'data/**',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      'no-empty': ['error', { allowEmptyCatch: true }],
      eqeqeq: ['error', 'smart'],
      'prefer-const': 'error',
    },
  },
  { files: ['apps/web/**/*.ts', 'e2e/**/*.ts'], languageOptions: { globals: globals.browser } },
  { files: ['apps/server/**/*.ts', 'scripts/**/*.mjs', '*.config.*'], languageOptions: { globals: globals.node } },
);
