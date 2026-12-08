import pluginVue from 'eslint-plugin-vue'
import pluginSecurity from 'eslint-plugin-security'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

// Rendering goes through reactive state and templates, never raw HTML or DOM lookups.
const domRestriction = (property) => ({ property, message: 'Render through Vue templates.' })

const sharedImportMessage = 'Shared code never imports from a page; take what it needs as a parameter.'
const pagesImport = { group: ['**/pages/**'], message: sharedImportMessage }

// Components and pages read data through the injected `useDataSource()`, so tests can serve it from memory.
const dataSourceImport = {
  group: ['**/lib/siteData', '**/lib/siteData.ts', '**/lib/publishedFiles', '**/lib/publishedFiles.ts'],
  importNames: ['createDataSource', 'createPublishedFiles'],
  message: 'Read data with `useDataSource()` from src/state/dataSource.ts.',
}

export default defineConfigWithVueTs(
  { ignores: ['dist/**', 'coverage/**', 'docs/mockup/**'] },
  pluginVue.configs['flat/recommended-error'],
  vueTsConfigs.strictTypeChecked,
  pluginSecurity.configs.recommended,
  {
    rules: {
      'no-eval': 'error',
      'no-restricted-properties': [
        'error',
        { object: 'document', property: 'write', message: 'Render through Vue templates.' },
        ...[
          'innerHTML',
          'outerHTML',
          'insertAdjacentHTML',
          'querySelector',
          'querySelectorAll',
          'getElementById',
          'getElementsByClassName',
          'getElementsByTagName',
        ].map(domRestriction),
        // The bare global is restricted below, outside the app root.
        ...['window', 'globalThis', 'self'].map((object) => ({ object, property: 'fetch', message: 'Read data with `useDataSource()`.' })),
      ],
      'id-length': ['error', { min: 2, exceptions: ['_'] }],
    },
  },
  {
    // The app root binds the network once, in src/main.ts; everything else reads the files it provides.
    files: ['src/**'],
    ignores: ['src/main.ts'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Read data with `useDataSource()`; only src/main.ts binds fetch.' }],
    },
  },
  {
    // Shared components, state and the library serve every page, so they never reach into one.
    files: ['src/components/**', 'src/lib/**', 'src/state/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [pagesImport] }],
      // no-restricted-imports sees only static imports; this catches `import('../pages/…')`.
      'no-restricted-syntax': ['error', { selector: 'ImportExpression[source.value=/pages[/]/]', message: sharedImportMessage }],
    },
  },
  {
    files: ['src/components/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [pagesImport, dataSourceImport] }] },
  },
  {
    files: ['src/pages/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [dataSourceImport] }] },
  },
)
