import { createApp } from 'vue'
import { rootComponent } from './rootComponent'
import { browserStorage } from './lib/browserStorage'
import { browserMeasureEnvironment, browserXr } from './lib/browserXr'
import { createPublishedFiles } from './lib/publishedFiles'
import { measureBrowserKey, type MeasureBrowser } from './state/measureBrowser'
import { publishedFilesKey } from './state/publishedFiles'

// The one place the site reaches the network: every page reads its data through these files.
const publishedFiles = createPublishedFiles({ fetcher: (url, init) => fetch(url, init), baseUrl: import.meta.env.BASE_URL })

// The one place the site reaches the headset and the browser's storage.
const measureBrowser: MeasureBrowser = { xr: browserXr(), environmentOn: browserMeasureEnvironment, answerModeStorage: browserStorage() }

createApp(rootComponent(window)).provide(publishedFilesKey, publishedFiles).provide(measureBrowserKey, measureBrowser).mount('#app')
