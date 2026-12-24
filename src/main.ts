import { createApp } from 'vue'
import { rootComponent } from './rootComponent.ts'
import { messages, pageSectionLoaders } from './i18n/generated/en.ts'
import { createPageMessages } from './i18n/pageMessages.ts'
import { loadPageMessagesKey, messagesKey } from './i18n/useMessages.ts'
import { browserPage } from './platform/browserPage.ts'
import { browserStorage } from './platform/browserStorage.ts'
import { createPublishedFiles } from './lib/publishedFiles.ts'
import { measureBrowserKey, type MeasureBrowser } from './state/measureBrowser.ts'
import { pageBrowserKey, type PageBrowser } from './state/pageBrowser.ts'
import { publishedFilesKey } from './state/publishedFiles.ts'

// The one place the site reaches the network: every page reads its data through these files.
const publishedFiles = createPublishedFiles({ fetcher: (url, init) => fetch(url, init), baseUrl: import.meta.env.BASE_URL })

// The one place the site reaches the headset and the browser's storage. The headset code loads
// with its first use, on the Measure page.
const browserXrModule = () => import('./platform/browserXr.ts')
const measureBrowser: MeasureBrowser = {
    xr: async () => (await browserXrModule()).browserXr(window),
    environmentOn: async (canvas) => (await browserXrModule()).browserMeasureEnvironment(window, canvas, import.meta.env.BASE_URL),
    answerModeStorage: () => browserStorage(window),
}

// The one place the site reaches the page's address and hash, scrolling, the clipboard, downloads and page-wide key presses.
const pageBrowser: PageBrowser = browserPage(window)

// The one place the site chooses the visitor's language: every page and component reads these
// messages, and the larger sections load with the pages that read them.
const pageMessages = createPageMessages(messages, pageSectionLoaders)

createApp(rootComponent(window))
    .provide(messagesKey, pageMessages.messages)
    .provide(loadPageMessagesKey, pageMessages.loadFor)
    .provide(publishedFilesKey, publishedFiles)
    .provide(measureBrowserKey, measureBrowser)
    .provide(pageBrowserKey, pageBrowser)
    .mount('#app')
