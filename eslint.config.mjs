import { defineConfig, globalIgnores } from 'eslint/config';
import eslint from '@eslint/js';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/.next/**',
    '**/out/**',
    '**/dist/**',
    '**/build/**',
    '**/generated/**',
    '**/coverage/**',
    '**/next-env.d.ts',
  ]),

  // apps/web, apps/admin: Next.js apps
  {
    files: ['apps/web/**/*.{js,jsx,ts,tsx}', 'apps/admin/**/*.{js,jsx,ts,tsx}'],
    extends: [nextVitals, nextTs],
    settings: {
      next: {
        rootDir: ['apps/web/', 'apps/admin/'],
      },
    },
  },

  // apps/api: NestJS API (type-checked, CommonJS, Prettier-formatted)
  {
    files: ['apps/api/**/*.ts'],
    extends: [eslint.configs.recommended, tseslint.configs.recommendedTypeChecked, eslintPluginPrettierRecommended],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },

  // packages/ui: shared component library
  {
    files: ['packages/ui/**/*.{ts,tsx}'],
    extends: [eslint.configs.recommended, tseslint.configs.recommended],
  },
]);
