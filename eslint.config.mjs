import { defineConfig } from 'eslint/config';
import expoConfig from 'eslint-config-expo/flat.js';

export default defineConfig([
  expoConfig,
  {
    ignores: ['dist/**', 'node_modules/**', '.expo/**'],
  },
  {
    files: ['tests/**/*.ts'],
    languageOptions: {
      globals: {
        __DEV__: 'readonly',
      },
    },
  },
]);
