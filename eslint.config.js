import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

// Correctness checks only. Formatting and compiler-adoption rules are separate.
// ESLint 10 resolves JSX identifiers without an extra React syntax plugin.
export default [{ ignores: ['src/**/*.test.js'] }, {
  files: ['src/**/*.{js,jsx}'],
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    globals: { ...globals.browser,
      // Injected by productionBuild.js and vite.config.js respectively.
      __DEVELOPMENT_DIAGNOSTICS__: 'readonly',
      __INSCAPE_RELEASE_COMMIT__: 'readonly',
      __INSCAPE_VERSION__: 'readonly',
    },
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
  linterOptions: { noInlineConfig: true },
  plugins: { 'react-hooks': reactHooks },
  rules: {
    'no-undef': 'error',
    'no-unreachable': 'error',
    'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'error',
  },
}, {
  // The Gallery shows published work. It may share how things are drawn,
  // never the Studio editor itself.
  files: ['src/gallery/**/*.{js,jsx}', 'src/artwork/**/*.{js,jsx}', 'src/canvas/**/*.{js,jsx}'],
  rules: {
    'no-restricted-imports': ['error', { patterns: [{
      regex: 'studio/editor/.*\\.jsx?$',
      message: 'Viewing code must not load the Studio editor. Move what you need to src/artwork or src/canvas.',
    }] }],
  },
}];
