module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  globals: { __APP_VERSION__: 'readonly' }, // vite.config.js define
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  settings: { react: { version: '18.2' } },
  plugins: ['react-refresh'],
  rules: {
    // No PropTypes in this codebase; components document props via destructuring.
    'react/prop-types': 'off',
    // Apostrophes in JSX text render fine; escaping them only hurts readability.
    'react/no-unescaped-entities': 'off',
    'no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_', caughtErrors: 'none' }],
    'no-empty': ['error', { allowEmptyCatch: true }],
    'no-constant-condition': ['error', { checkLoops: false }],
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true, allowExportNames: ['useProfile', 'useAuth', 'useStrava'] },
    ],
  },
  overrides: [
    { files: ['vite.config.js', 'tailwind.config.js', 'postcss.config.js', 'server/**/*.cjs', 'scripts/**/*.cjs', 'api/**/*.js', 'playwright.config.js', 'e2e/**/*.js'], env: { node: true } },
  ],
}
