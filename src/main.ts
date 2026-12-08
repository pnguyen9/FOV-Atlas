import { createApp } from 'vue'
import { rootComponent } from './rootComponent'
import { browserStorage } from './lib/browserStorage'
import { createPublishedFiles } from './lib/publishedFiles'
import { measureBrowserKey, type MeasureBrowser } from './state/measureBrowser'
import { publishedFilesKey } from './state/publishedFiles'

// The one place the site reaches the network: every page reads its data through these files.
const publishedFiles = createPublishedFiles({ fetcher: (url, init) => fetch(url, init), baseUrl: import.meta.env.BASE_URL })

// The one place the site reaches the headset and the browser's storage. The headset code loads
// with its first use, on the Measure page.
const browserXrModule = () => import('./lib/browserXr')
const measureBrowser: MeasureBrowser = {
  xr: async () => (await browserXrModule()).browserXr(),
  environmentOn: async (canvas) => (await browserXrModule()).browserMeasureEnvironment(canvas),
  answerModeStorage: browserStorage,
}

createApp(rootComponent(window)).provide(publishedFilesKey, publishedFiles).provide(measureBrowserKey, measureBrowser).mount('#app')
