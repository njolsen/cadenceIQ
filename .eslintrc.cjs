module.exports = {
  root: true,
  env: { browser: true, es2020: true },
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
  overrides: [
    // Node-side files: Vite config and the local API server
    { files: ['vite.config.js', 'api/**/*.cjs', '*.cjs'], env: { node: true } },
  ],
  rules: {
    // Plain-JS project with no PropTypes usage — prop validation isn't part of the codebase.
    'react/prop-types': 'off',
    // Allow `const { id, ...rest } = obj` to drop a field
    'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
  },
}
