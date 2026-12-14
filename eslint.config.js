// ESLint 9 flat config (CIQ-136); the same rules as the old .eslintrc.cjs.
import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default [
  { ignores: ['dist', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, __APP_VERSION__: 'readonly' }, // vite.config.js define
    },
    settings: { react: { version: '18.2' } },
    plugins: { react, 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      // The two hook rules we've always had. Plugin 7's React Compiler rules (set-state-in-effect,
      // refs, purity, ...) flag 29 places that work today; adopting them is CIQ-145.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // No PropTypes in this codebase; components document props via destructuring.
      'react/prop-types': 'off',
      // Apostrophes in JSX text render fine; escaping them only hurts readability.
      'react/no-unescaped-entities': 'off',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true, allowExportNames: ['useProfile', 'useAuth', 'useStrava'] },
      ],
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    files: ['vite.config.js', 'tailwind.config.js', 'postcss.config.js', 'eslint.config.js', 'playwright.config.js', 'api/**/*.js', 'e2e/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  // Playwright fixtures call use(), which isn't React's.
  { files: ['e2e/**/*.js'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
  {
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-constant-condition': ['error', { checkLoops: false }],
    },
  },
]
