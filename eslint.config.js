import pluginVue from 'eslint-plugin-vue'
import pluginSecurity from 'eslint-plugin-security'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

// Rendering goes through reactive state and templates, never raw HTML or DOM lookups.
const domRestriction = (property) => ({ property, message: 'Render through Vue templates.' })

const sharedImportMessage = 'Shared code never imports from a page; take what it needs as a parameter.'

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
      ],
      'id-length': ['error', { min: 2, exceptions: ['_'] }],
    },
  },
  {
    // Shared components, state and the library serve every page, so they never reach into one.
    files: ['src/components/**', 'src/lib/**', 'src/state/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/pages/**'], message: sharedImportMessage }] }],
      // no-restricted-imports sees only static imports; this catches `import('../pages/…')`.
      'no-restricted-syntax': ['error', { selector: 'ImportExpression[source.value=/pages[/]/]', message: sharedImportMessage }],
    },
  },
)
