import { createApp } from 'vue'
import { rootComponent } from './rootComponent'
import { messages } from './i18n/generated/en'
import { messagesKey } from './i18n/useMessages'
import { browserPage } from './platform/browserPage'
import { browserStorage } from './platform/browserStorage'
import { createPublishedFiles } from './lib/publishedFiles'
import { measureBrowserKey, type MeasureBrowser } from './state/measureBrowser'
import { pageBrowserKey, type PageBrowser } from './state/pageBrowser'
import { publishedFilesKey } from './state/publishedFiles'

// The one place the site reaches the network: every page reads its data through these files.
const publishedFiles = createPublishedFiles({ fetcher: (url, init) => fetch(url, init), baseUrl: import.meta.env.BASE_URL })

// The one place the site reaches the headset and the browser's storage. The headset code loads
// with its first use, on the Measure page.
const browserXrModule = () => import('./platform/browserXr')
const measureBrowser: MeasureBrowser = {
    xr: async () => (await browserXrModule()).browserXr(),
    environmentOn: async (canvas) => (await browserXrModule()).browserMeasureEnvironment(canvas),
    answerModeStorage: browserStorage,
}

// The one place the site reaches the page's address, the clipboard, downloads and page-wide key presses.
const pageBrowser: PageBrowser = browserPage(window)

// The one place the site chooses the visitor's language: every page and component reads these messages.
createApp(rootComponent(window))
    .provide(messagesKey, messages)
    .provide(publishedFilesKey, publishedFiles)
    .provide(measureBrowserKey, measureBrowser)
    .provide(pageBrowserKey, pageBrowser)
    .mount('#app')
