# FOV Atlas

Community database of perceived VR field of view. Static site on GitHub Pages, submissions as
GitHub issues processed by a GitHub Action. No server, ever.

## Commands

Node version in `.nvmrc` (`nvm use`).

- `npm run check`: lint (ESLint, warnings fail, then knip for files, exports and
  dependencies nothing uses), typecheck, unit tests with coverage thresholds, build.
- `npm run dev` / `npm run preview` (preview serves the built site with its CSP).
- `npm run messages`: compiles `messages/*.json` (ICU MessageFormat, one file per language) into
  `src/i18n/generated/` after a message changes; a unit test fails while the committed output is stale.
- Publishing: push a `v*` tag (`git tag v1.2.0 && git push origin v1.2.0`). Pushes to main are
  only checked; the site always runs the latest tag's code with main's data (`.github/workflows/ci.yml`).
  The tag is the whole release: no GitHub release page, no release files, no local release folder.
  The only build output kept anywhere is the Pages artifact, which expires after one day.

## Architecture

Dependencies point inward: pages → components → state → lib → data, with `src/i18n` beside
`src/state` and `src/platform` outside, bound only by `src/main.ts`. Each layer imports only what
its line names; `eslint.config.js` holds the exact bans and messages, dynamic `import()` included
(literal paths only). `tests/unit/importCycles.test.ts` fails on any cycle, type-only ones included.

- **`src/data`:** the headset catalogue (`headsets.ts`), plain data.
- **`src/lib`** may import data: pure domain logic, unit tested. No `vue`, browser globals, clock or
  `Math.random()`: it takes them as parameters, so its results are repeatable. Returns codes and
  numbers, never English, except `actionComments.ts` (the Action's comments on issues). Untrusted
  JSON goes through the checks in `json.ts`.
- **`src/state`** may import lib: per-visit state from `create*()` factories, provided and injected
  under `InjectionKey`s (`provide*()`/`use*()`), and the reactive route. No module singletons.
- **`src/i18n`** may import lib: the messages and the code that words lib's codes.
- **`src/platform`** may import lib types only: the browser adapters.
- **`src/components`** may import state, i18n and lib: shared views.
- **`src/pages`** may import all but platform. Each page is a view whose logic sits in presenter
  composables beside it (`compare/useComparePresenter.ts`, `measure/useMeasureRun.ts`), tested
  without the template; code several pages share sits at the top of `src/pages` (`toolFigures.ts`).
- **Views** use no browser globals and load nothing themselves: they reach the outside through
  what the app roots provide, so tests can fake every side effect (`useDataSource()`,
  `useNavigate()`, `usePageBrowser()`, `useMeasureBrowser()`). Template refs cover focus,
  measuring and scrolling.
- **Composition roots:** `src/main.ts` binds `fetch`, WebXR and storage (`platform/browserXr` as a
  lazy chunk), the page browser and the messages; `src/App.vue` creates and provides the per-visit
  state and navigation over the page browser's hash.
- **Tests** build the roots' state with `tests/unit/visitState.ts` (`freshVisitState` and its
  `navigated`, `runInVisit` for a presenter, `providedMessages`, `providedMeasureBrowser`,
  `providedPageBrowser`) and serve files with `serveSite`; never a stubbed `fetch` or `vi.mock`.
- **Size guards:** `max-lines` 500, `max-lines-per-function` 250, `complexity` 30 over `src`
  (generated messages exempt). Split a file that hits one; don't raise the limit.
- **Messages:** every word a template shows comes from `messages/en.json` (flat dotted keys, ICU
  MessageFormat, an `"@key"` entry describing a key or group), read with `useMessages()`; lint
  fails on a bare word in any `.vue` file.
  Lib hands out codes and the view picks a whole message per code, never concatenating pieces
  (`sentences.ts` combines whole messages; the comment on `wordsFor` says how each layer maps
  codes). A link or bold figure inside a sentence: cut the message with `aroundValue` and render it
  through `LinkInMessage.vue`, or with `styledMessage` (each value bold, code or a link) through
  `StyledMessage.vue`, and add the message and parameter to `cutMessages` in
  `tests/unit/sentences.test.ts`.
  The larger sections load with the pages that read them: `src/i18n/pageSections.ts` lists them
  per page, App.vue waits for them before showing the page, and `tests/unit/pageSections.test.ts`
  walks the imports to keep the lists exact. Tests read every section from `tests/unit/allMessages.ts`.

## Rules

- **Measuring tools are a hard partition.** Every stat, ranking and aggregate is per tool. Nothing
  is ever averaged, overlaid or converted across tools. Other attributes (face fit, tuning, gaze,
  IPD, cushion, black or a scene behind FOV Atlas's line) are soft filters.
  - **One reference crosses the partition:** the averaged rendered field of view per headset model
    (`src/lib/renderedAverage.ts`). It is not a measure but what the headsets report they draw
    (hmdq's definition), averaged over FOV Atlas measures only, driver-tuned ones left out, and
    so are units whose rendered values are over 4° from their model's median (at least 3 units).
    Off means the rendered field of view, never what someone measured seeing. The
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
