import pluginVue from 'eslint-plugin-vue'
import pluginSecurity from 'eslint-plugin-security'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

// Rendering goes through reactive state and templates, never raw HTML or DOM lookups.
const domRestriction = (property) => ({ property, message: 'Render through Vue templates.' })

const sharedImportMessage = 'Shared code never imports from a page; take what it needs as a parameter.'
const pagesImport = { group: ['**/pages/**'], message: sharedImportMessage }

// The library and the state hand out codes and numbers; the pages and components word them with `useMessages()`.
const i18nImportMessage = 'Return a code here and word it in a page or component with `useMessages()`.'
const i18nImport = { group: ['**/i18n/**', '**/i18n'], message: i18nImportMessage }

// Components and pages read data through the injected `useDataSource()`, so tests can serve it from memory.
const dataSourceImport = {
  group: ['**/lib/siteData', '**/lib/siteData.ts', '**/lib/publishedFiles', '**/lib/publishedFiles.ts'],
  importNames: ['createDataSource', 'createPublishedFiles'],
  message: 'Read data with `useDataSource()` from src/state/dataSource.ts.',
}

// The Measure page reaches the headset and the browser's storage through the injected `useMeasureBrowser()`, so tests can fake them.
const measureBrowserImport = {
  group: ['**/lib/browserXr', '**/lib/browserXr.ts', '**/lib/browserStorage', '**/lib/browserStorage.ts'],
  message: 'Reach the browser with `useMeasureBrowser()` from src/state/measureBrowser.ts; only src/main.ts binds it.',
}

// Symbols and the site's name read the same in every language.
const bareStringAllowlist = [
  ...['(', ')', ',', '.', '&', '+', '-', '=', '*', '/', '%', '!', '?', ':', '[', ']', '{', '}', '<', '>'],
  ...['•', '‐', '–', '—', '−', '|', '°'],
  '/^(?:FOV|Atlas|FOV Atlas)$/',
]

// The rule's own attributes, and the props that become a control's accessible name or visible text.
const bareStringAttributes = {
  '/.+/': ['title', 'aria-label', 'aria-description', 'aria-placeholder', 'aria-roledescription', 'aria-valuetext'],
  input: ['placeholder'],
  textarea: ['placeholder'],
  img: ['alt'],
  SegmentedControl: ['label'],
  RadarPanel: ['empty-text'],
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
    files: ['src/lib/**', 'src/state/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [pagesImport, i18nImport] }],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression[source.value=/pages[/]/]', message: sharedImportMessage },
        { selector: 'ImportExpression[source.value=/i18n([/]|$)/]', message: i18nImportMessage },
      ],
    },
  },
  {
    files: ['src/components/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [pagesImport, dataSourceImport, measureBrowserImport] }] },
  },
  {
    files: ['src/pages/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [dataSourceImport, measureBrowserImport] }] },
  },
  {
    // Size guards: each limit sits just above the largest file, function or branching in src when it was set, so it stops regressions.
    files: ['src/**/*.ts', 'src/**/*.vue'],
    // Written by `npm run messages`, one line per message.
    ignores: ['src/i18n/generated/**'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 250, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 30],
    },
  },
  {
    // Every template's words come from messages/en.json, so a bare word in one is a missed message.
    files: ['src/**/*.vue'],
    // How it works is a long explanation that stays one page per language.
    ignores: ['src/pages/HowItWorksPage.vue'],
    rules: { 'vue/no-bare-strings-in-template': ['error', { allowlist: bareStringAllowlist, attributes: bareStringAttributes }] },
  },
)
