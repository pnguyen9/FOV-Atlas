import pluginVue from 'eslint-plugin-vue'
import stylistic from '@stylistic/eslint-plugin'
import pluginSecurity from 'eslint-plugin-security'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

// Rendering goes through reactive state and templates, never raw HTML or DOM lookups.
const domRestriction = (property) => ({ property, message: 'Render through Vue templates.' })

/**
 * One import ban per layer: `group` for static imports and `source` for `import('…')`, which
 * no-restricted-imports doesn't see.
 */
const layerBan = (name, message) => ({
    pattern: { group: [`**/${name}/**`, `**/${name}`], message },
    source: `(^|[/])${name}([/]|$)`,
    message,
})

/** The ban on importing each layer, with the message that says where to go instead. */
const layerBans = {
    pages: layerBan('pages', 'Shared code never imports from a page; take what it needs as a parameter.'),
    components: layerBan('components', 'Inner layers never import a view; hand out data and let the view render it.'),
    state: layerBan('state', 'Only views read the visit\'s state; take what is needed as a parameter.'),
    // The library and the state hand out codes and numbers; the pages and components word them with `useMessages()`.
    i18n: layerBan('i18n', 'Return a code here and word it in a page or component with `useMessages()`.'),
    // Pages and components reach the browser through the injected `useMeasureBrowser()` and `usePageBrowser()`, so tests can fake them.
    platform: layerBan(
        'platform',
        'Reach the browser with `useMeasureBrowser()` or `usePageBrowser()` from src/state; only src/main.ts binds src/platform.',
    ),
    // The headset catalogue is read through src/lib, and by the pages that show it.
    data: layerBan('data', 'Read the headset catalogue through src/lib; only src/lib and the pages import src/data.'),
    lib: layerBan('lib', 'src/data is plain data and imports nothing.'),
    // The message compiler and its parser run at build time, in scripts/; the app reads the messages it writes to src/i18n/generated.
    compile: layerBan('compile', 'The message compiler runs at build time; import the generated messages from src/i18n/generated.'),
}

/**
 * The layers each layer may import besides its own; every other layer is banned. Dependencies
 * point inward: pages → components → state → lib → data, with src/i18n beside src/state (its
 * compiler, src/i18n/compile, a layer of its own) and src/platform outside, bound only by
 * src/main.ts. src/platform's imports from src/lib are further limited to types below.
 */
const allowedImports = {
    data: [],
    lib: ['data'],
    state: ['lib'],
    i18n: ['lib'],
    compile: ['lib', 'i18n'],
    platform: ['lib'],
    components: ['state', 'i18n', 'lib'],
    pages: ['components', 'state', 'i18n', 'lib', 'data'],
}

/** Each layer's bans: one for every other layer it may not import. */
const bansOf = Object.fromEntries(
    Object.entries(allowedImports).map(([layer, allowed]) => [
        layer,
        Object.entries(layerBans)
            .filter(([name]) => name !== layer && !allowed.includes(name))
            .map(([, ban]) => ban),
    ]),
)

const frameworkBan = (message) => ({ pattern: { group: ['vue', '@vue/*'], message }, source: '^(vue|@vue[/].*)$', message })
// The library is plain TypeScript; reactivity and lifecycle hooks belong in src/state or a presenter.
const vueBan = frameworkBan('src/lib is framework free; put reactive code in src/state or a presenter.')

// Components and pages read data through the injected `useDataSource()`, so tests can serve it from memory.
const dataSourceImport = {
    group: ['**/lib/siteData', '**/lib/siteData.ts', '**/lib/publishedFiles', '**/lib/publishedFiles.ts'],
    importNames: ['createDataSource', 'createPublishedFiles'],
    message: 'Read data with `useDataSource()` from src/state/dataSource.ts.',
}

// The dynamic import bans read the path, so a path computed at run time would slip past them.
const computedImport = { selector: "ImportExpression[source.type!='Literal']", message: 'Import paths are literal strings, so the layer bans can read them.' }

/** The import rules of one folder: its layer bans, static and dynamic, and any extra static patterns and syntax bans. */
const importRules = (bans, { extraPatterns = [], extraSyntax = [] } = {}) => ({
    'no-restricted-imports': ['error', { patterns: [...bans.map((ban) => ban.pattern), ...extraPatterns] }],
    'no-restricted-syntax': [
        'error',
        computedImport,
        ...bans.map((ban) => ({ selector: `ImportExpression[source.value=/${ban.source}/]`, message: ban.message })),
        ...extraSyntax,
    ],
})

const fetchGlobal = { name: 'fetch', message: 'Read data with `useDataSource()`; only src/main.ts binds fetch.' }

// The browser's globals, which src/platform wraps and src/main.ts binds.
const browserGlobalNames = [
    'window',
    'self',
    'globalThis',
    'document',
    'navigator',
    'location',
    'history',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'screen',
    'matchMedia',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'requestIdleCallback',
    'cancelIdleCallback',
    'queueMicrotask',
    'setTimeout',
    'setInterval',
    'clearTimeout',
    'clearInterval',
    'performance',
    'crypto',
    'alert',
    'confirm',
    'prompt',
    'XMLHttpRequest',
    'WebSocket',
    'addEventListener',
    'removeEventListener',
    'scrollTo',
    'open',
    'print',
]
// The clock and the random source are outside inputs too: src/lib takes them as parameters, so its results are repeatable.
const libClockMessage = 'src/lib is pure; take the time or the random value as a parameter.'
const libClockProperties = [
    { object: 'Date', property: 'now', message: libClockMessage },
    { object: 'Math', property: 'random', message: libClockMessage },
]
const libClockSyntax = [{ selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: libClockMessage }]
const browserGlobals = (message) => browserGlobalNames.map((name) => ({ name, message }))
const libGlobals = browserGlobals('src/lib is pure; take the browser object as a parameter and bind it in src/main.ts.')
// The state and the messages reach the browser through seams src/main.ts binds, so tests can fake them.
const seamGlobals = browserGlobals('Take the browser object as a parameter or through an injected seam, and bind it in src/main.ts.')
const dataGlobals = browserGlobals('src/data is plain data.')
// Views reach the browser through seams the app roots bind, so tests can fake every side effect.
const viewGlobals = browserGlobals(
    'Reach the browser through `useNavigate()`, `usePageBrowser()` or `useMeasureBrowser()` from src/state, which the app roots bind; a template ref covers focus, measuring and scrolling.',
)

/** The rules of a view folder: its layer bans, and data and the browser reached only through what the app roots provide. */
const viewRules = (bans) => ({
    ...importRules(bans, { extraPatterns: [dataSourceImport] }),
    'no-restricted-globals': ['error', fetchGlobal, ...viewGlobals],
})

const restrictedProperties = [
    { object: 'document', ...domRestriction('write') },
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
    // Files to download are served by src/platform/browserPage.ts, through `usePageBrowser()`.
    ...['createObjectURL', 'revokeObjectURL'].map((property) => ({ object: 'URL', property, message: 'Serve a file with `usePageBrowser().fileUrlOf`.' })),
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
            'no-restricted-properties': ['error', ...restrictedProperties],
            'id-length': ['error', { min: 2, exceptions: ['_'] }],
            // 160 keeps two files side by side on one screen; a line holding nothing but a string is text that stays whole.
            'max-len': ['error', { code: 160, ignoreUrls: true, ignorePattern: '^\\s*([\'"`]).*\\1,?$' }],
        },
    },
    {
        plugins: { '@stylistic': stylistic },
        rules: {
            '@stylistic/indent': ['error', 4, { SwitchCase: 1 }],
            '@stylistic/indent-binary-ops': ['error', 4],
            'vue/html-indent': ['error', 4],
            // Parameters or arguments broken over lines go one per line, the parentheses on lines of their own.
            '@stylistic/function-paren-newline': ['error', 'multiline-arguments'],
            '@stylistic/function-call-argument-newline': ['error', 'consistent'],
            // A blank line sets apart each statement that opens a block, and the declarations before the logic that uses them.
            '@stylistic/padding-line-between-statements': [
                'error',
                { blankLine: 'always', prev: '*', next: ['if', 'for', 'while', 'do', 'switch', 'try', 'block'] },
                { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
                { blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] },
            ],
        },
    },
    {
        // A Vue file's script is indented by the Vue rule, which knows where the <script> block starts.
        files: ['**/*.vue'],
        rules: {
            '@stylistic/indent': 'off',
            'vue/script-indent': ['error', 4, { switchCase: 1 }],
        },
    },
    {
        // Written by `npm run messages`, one line per message.
        files: ['src/i18n/generated/**'],
        rules: { 'max-len': 'off' },
    },
    {
        // The app root binds the network once, in src/main.ts; everything else reads the files it provides.
        files: ['src/**'],
        ignores: ['src/main.ts'],
        rules: {
            'no-restricted-globals': ['error', fetchGlobal],
        },
    },
    {
        // Each layer's import bans come from `allowedImports`.
        files: ['src/data/**'],
        rules: {
            ...importRules([...bansOf.data, frameworkBan('src/data is plain data.')]),
            'no-restricted-globals': ['error', fetchGlobal, ...dataGlobals],
        },
    },
    {
        files: ['src/lib/**'],
        rules: {
            ...importRules([...bansOf.lib, vueBan], { extraSyntax: libClockSyntax }),
            'no-restricted-globals': ['error', fetchGlobal, ...libGlobals],
            'no-restricted-properties': ['error', ...restrictedProperties, ...libClockProperties],
        },
    },
    {
        files: ['src/state/**'],
        rules: {
            ...importRules(bansOf.state),
            'no-restricted-globals': ['error', fetchGlobal, ...seamGlobals],
        },
    },
    {
        files: ['src/platform/**'],
        rules: {
            ...importRules(bansOf.platform),
            // The adapters implement interfaces src/lib declares and call none of its code, so domain logic never hides in an adapter.
            '@typescript-eslint/no-restricted-imports': [
                'error',
                { patterns: [{ group: ['**/lib/**', '**/lib'], allowTypeImports: true, message: 'src/platform may import lib types only.' }] },
            ],
        },
    },
    {
        files: ['src/i18n/**'],
        ignores: ['src/i18n/compile/**'],
        rules: {
            ...importRules(bansOf.i18n),
            'no-restricted-globals': ['error', fetchGlobal, ...seamGlobals],
        },
    },
    {
        files: ['src/i18n/compile/**'],
        rules: {
            ...importRules(bansOf.compile),
            'no-restricted-globals': ['error', fetchGlobal, ...seamGlobals],
        },
    },
    {
        files: ['src/components/**'],
        rules: viewRules(bansOf.components),
    },
    {
        files: ['src/pages/**'],
        rules: viewRules(bansOf.pages),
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
        rules: { 'vue/no-bare-strings-in-template': ['error', { allowlist: bareStringAllowlist, attributes: bareStringAttributes }] },
    },
    {
        // Pieces of the radar's <svg> whose template has no <svg> around it: the rule then takes an SVG
        // <text> for an HTML element, and the line breaks it asks for would become part of the text.
        files: ['src/components/radar/RadarGrid.vue', 'src/components/radar/RadarTooltip.vue'],
        rules: { 'vue/multiline-html-element-content-newline': ['error', { ignores: ['text'] }] },
    },
)
