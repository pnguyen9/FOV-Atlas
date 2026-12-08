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

// The templates whose words all come from messages/en.json, so a bare word in one is a missed message.
// src/pages/HowItWorksPage.vue stays one page per language and never joins this list.
const migratedTemplates = [
  'src/App.vue',
  'src/FramedNotice.vue',
  'src/components/DataIndexState.vue',
  'src/components/FilterPanel.vue',
  'src/components/MeasurePreview.vue',
  'src/components/ValuesInBold.vue',
  'src/components/radar/RadarChart.vue',
  'src/components/radar/RadarOptions.vue',
  'src/components/radar/RadarPanel.vue',
  'src/pages/AddMeasurePage.vue',
  'src/pages/ComparePage.vue',
  'src/pages/ContributorPage.vue',
  'src/pages/HeadsetPage.vue',
  'src/pages/HomePage.vue',
  'src/pages/MeasurePage.vue',
  'src/pages/NotFoundPage.vue',
  'src/pages/addMeasure/FaceFitStep.vue',
  'src/pages/addMeasure/HeadsetStep.vue',
  'src/pages/addMeasure/KeepMeasureButtons.vue',
  'src/pages/addMeasure/ReviewStep.vue',
  'src/pages/addMeasure/SavedMeasureCard.vue',
  'src/pages/addMeasure/SetupStep.vue',
  'src/pages/addMeasure/StepWizard.vue',
  'src/pages/addMeasure/ToolStep.vue',
  'src/pages/addMeasure/ValuesStep.vue',
  'src/pages/compare/CompareTable.vue',
  'src/pages/headset/CatalogInfo.vue',
  'src/pages/headset/DirectionStats.vue',
  'src/pages/headset/RenderedAverageSection.vue',
  'src/pages/measures/HighestButton.vue',
  'src/pages/measures/IssueLink.vue',
  'src/pages/measures/MeasureListSection.vue',
  'src/pages/measures/SubmissionList.vue',
  'src/pages/measures/ToolResultLink.vue',
]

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
    files: migratedTemplates,
    rules: { 'vue/no-bare-strings-in-template': ['error', { allowlist: bareStringAllowlist, attributes: bareStringAttributes }] },
  },
)
