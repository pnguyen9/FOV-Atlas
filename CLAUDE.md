# FOV Atlas

Community database of perceived VR field of view. Static site on GitHub Pages, submissions as
GitHub issues processed by a GitHub Action. No server, ever.

## Commands

Node version in `.nvmrc` (`nvm use`).

- `npm run check`: lint (warnings fail), typecheck, unit tests with coverage thresholds, build.
- `npm run dev` / `npm run preview` (preview serves the built site with its CSP).
- `npm run messages`: compiles `messages/*.json` (ICU MessageFormat, one file per language) into
  `src/i18n/generated/` after a message changes; a unit test fails while the committed output is stale.
- Publishing: push a `v*` tag (`git tag v1.2.0 && git push origin v1.2.0`). Pushes to main are
  only checked; the site always runs the latest tag's code with main's data (`.github/workflows/ci.yml`).
  The tag is the whole release: no GitHub release page, no release files, no local release folder.
  The only build output kept anywhere is the Pages artifact, which expires after one day.

## Architecture

Dependencies point inward: pages → components → state → lib → data. `src/i18n` sits beside
`src/state` (it may import lib), and `src/platform` sits outside, bound only by `src/main.ts`.
ESLint (`eslint.config.js`) enforces the import bans below, dynamic `import()` included (its path
must be a literal string); `tests/unit/importCycles.test.ts` fails on any import cycle, type-only
ones included.

- **`src/data`:** the headset catalogue (`headsets.ts`), plain data that `src/lib` reads.
- **`src/lib`:** pure domain logic, unit tested. Returns codes and numbers, never English, except
  `actionComments.ts`, the English comments the submission Action posts on issues. It may
  not import `vue`, `src/components`, `src/state`, `src/i18n`, `src/pages` or `src/platform`, nor
  use browser globals (`window`, `document`, `navigator`, `localStorage`, `location`, timers…),
  the clock (`Date.now()`, `new Date()`) or `Math.random()`: it takes what it needs as a parameter.
  Untrusted JSON is read with the checks in `json.ts` (`ownField` for a single field).
- **`src/state`:** per-visit state from `create*()` factories (`createCompareState`,
  `createLocalMeasures`), provided and injected under `InjectionKey`s (`provide*()`/`use*()`), and
  the reactive route (`route.ts`, `useHashRoute`, over the pure parsing in `lib/hashRoute.ts`).
  No module singletons. May not import `src/components`, `src/i18n`, `src/pages` or `src/platform`.
- **`src/i18n`:** messages and the code that words lib's codes; may not import `src/components`,
  `src/state`, `src/pages` or `src/platform`.
- **`src/platform`:** browser adapters (`browserXr.ts`, `browserStorage.ts`, `browserPage.ts`) that touch
  `navigator`, `document` and `window`; they may import lib types only, never state, i18n or views.
- **`src/components`:** shared views; may not import `src/pages` or `src/platform`.
- **Views (`src/pages`, `src/components`)** may not use browser globals (the lib list, plus
  `addEventListener`, `scrollTo`, `open`, `print`; `URL.createObjectURL` everywhere): they navigate
  with `useNavigate()` (`state/route.ts`) and reach the page's address, the clipboard, downloads
  and page-wide keys with `usePageBrowser()` (`state/pageBrowser.ts`). Template refs cover focus,
  measuring and scrolling.
- **`src/pages`:** each page is a view; its logic sits in presenter composables beside it
  (`compare/useComparePresenter.ts`, composing `useCompareFigures`, `useTickedMeasureLists`,
  `useMeasureTabs` and the pure `compareRadarSeries`; `headset/useHeadsetPresenter.ts`
  with the pure `headsetRadarSeries`,
  `measure/useMeasureRun.ts`, `measures/useMeasurePicks.ts`), tested without the template (`runInVisit` in
  `tests/unit/visitState.ts` runs one with the visit's state provided). Code several pages share sits at the top of `src/pages`:
  `columns.ts` (figure columns of Compare, the headset page and the measure lists), `keyedLoad.ts`
  (`useKeyedLoad`, which keeps only the answer to the latest request), `toolFigures.ts` (loading,
  filtering and counting figures, and `compareRowOf`, a headset's row of them) and `dataIndex.ts`; `measures/` holds the measure lists both
  Compare's tabs and the headset page open (`openMeasureList`, `useMeasurePicks`).
- **Composition roots:** `src/main.ts` binds the outside world once: `fetch` (through
  `createPublishedFiles`), WebXR and browser storage (the `MeasureBrowser` under
  `measureBrowserKey`, loading `platform/browserXr` lazily as its own chunk), the `PageBrowser`
  under `pageBrowserKey` (`platform/browserPage`) and the messages. `src/App.vue` creates and
  provides the per-visit state, passes `window` to `useHashRoute` and provides
  `hashNavigate(window)` with `provideNavigate`.
  `fetch` is a restricted global everywhere else in `src`.
- **Data access:** pages and components call `useDataSource()` (`src/state/dataSource.ts`, which
  wraps the provided files in `createDataSource`) and the Measure page `useMeasureBrowser()`;
  importing `createDataSource`, `createPublishedFiles` or anything in `src/platform` there is a
  lint error. Tests build the same state with `tests/unit/visitState.ts` (`freshVisitState`,
  `providedMessages`, `providedMeasureBrowser`, `providedPageBrowser`; `visit.navigated` records
  where the pages navigated) and serve files from memory with
  `tests/unit/serveSite.ts` (`serveSite`); they never stub the global `fetch` or use `vi.mock`.
- **Size guards:** `max-lines` 500, `max-lines-per-function` 250, `complexity` 30 over `src`
  (generated messages exempt). Split a file that hits one; don't raise the limit.
- **Messages:** every word a template shows comes from `messages/en.json`: flat dotted keys,
  ICU MessageFormat with named parameters and CLDR plurals, an `"@key"` entry describing a key or
  group. Run `npm run messages` and commit `src/i18n/generated/`; views read them with
  `useMessages()`. `vue/no-bare-strings-in-template` fails on a bare word in any `.vue` file but
  `src/pages/HowItWorksPage.vue`, a long explanation kept as one page per language.
  - Lib hands out codes; the view picks a whole message per code, never concatenating sentence
    pieces (`src/i18n/sentences.ts` combines whole messages). The comment on `wordsFor` in
    `src/i18n/messages.ts` says how each layer maps a code to its words.
  - A link or a bold figure inside a sentence: cut the message with `aroundValue`/`aroundValues`
    (bold values render through `components/ValuesInBold.vue`, a single link through
    `components/LinkInMessage.vue`), and add each new cut message and
    parameter to the hand-kept `cutMessages` list in `tests/unit/sentences.test.ts`.

## Rules

- **Measuring tools are a hard partition.** Every stat, ranking and aggregate is per tool. Nothing
  is ever averaged, overlaid or converted across tools. Other attributes (face fit, tuning, gaze,
  IPD, cushion) are soft filters.
  - **One reference crosses the partition:** the averaged rendered field of view per headset model
    (`src/lib/renderedAverage.ts`). It is not a measure but what the headsets report they draw
    (hmdq's definition), averaged over FOV Atlas measures only, driver-tuned ones left out. The
    tools following hmdq's definition (FOV Atlas, VR Headset Picker, TestHMD) may show it as a
    reference, converted to the tool's own starting point (radar outline, reference and gap
    columns, headset page). It never enters another tool's figures, WIMFOV never shows it, and
    a VR Headset Picker link's own rendered totals stay that measure's own reference, never
    averaged.
- **Security:** the site opens WebXR sessions on visitors' hardware. Keep the CSP in
  `src/contentSecurityPolicy.ts` strict (its test lists the forbidden sources); no inline
  scripts/styles, no `v-html`, no third-party hosts. Every parser of untrusted input (pasted links,
  issue bodies, imported JSON) validates length, shape and range, and rejects rather than repairs.
- **Tests:** every module in `src/lib` ships with unit tests covering each rejection path. Coverage
  thresholds live in `vite.config.ts`; don't lower them.
- **Dependencies:** install with `npm install --before=<date two weeks ago>`, exact versions.
- **GitHub Actions** (submission processing): issue bodies are attacker-controlled. Never put
  `${{ github.event.* }}` inside `run:`; pass through `env:` and parse in a script. Minimal
  `permissions:` per job, actions pinned by SHA.
- The mockup in `docs/mockup/index.html` is the reference for pages and navigation; it is not
  production code.
