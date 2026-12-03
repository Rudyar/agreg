import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/node_modules', '**/dist', '**/cdk.out']),

  // Every TS file in the repo: type-aware rules (they use each package's tsconfig)
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'object-shorthand': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      // Allow numbers/booleans in template strings: `${count} items`
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true, allowBoolean: true }
      ]
    }
  },

  // Node code: Lambda handlers and CDK
  {
    files: ['apps/api/**', 'infra/**', '*.config.js'],
    languageOptions: { globals: globals.node }
  },

  // API layers: imports only go down (entrypoints > application >
  // infrastructure > domain). Domain stays pure: no I/O, no AWS SDK.
  {
    files: ['apps/api/src/**/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/infrastructure/**',
                '**/application/**',
                '**/entrypoints/**'
              ],
              message: 'domain/ is pure: it imports only other domain code.'
            },
            { group: ['@aws-sdk/*'], message: 'domain/ does no I/O.' }
          ]
        }
      ]
    }
  },
  {
    files: ['apps/api/src/**/infrastructure/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/application/**', '**/entrypoints/**'],
              message:
                'infrastructure/ only talks to the outside world and uses domain/.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['apps/api/src/**/application/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/entrypoints/**'],
              message:
                'application/ is called by entrypoints/, never the other way.'
            }
          ]
        }
      ]
    }
  },

  // React front end
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite
    ],
    languageOptions: { globals: globals.browser }
  },

  // shadcn components export their variants next to the component
  {
    files: ['apps/web/src/components/ui/**'],
    rules: { 'react-refresh/only-export-components': 'off' }
  },

  // Must stay last: turns off every rule that would fight with Prettier
  prettier
);
