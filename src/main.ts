import { createApp } from 'vue'
import { rootComponent } from './rootComponent'
import { createPublishedFiles } from './lib/publishedFiles'
import { publishedFilesKey } from './state/publishedFiles'

// The one place the site reaches the network: every page reads its data through these files.
const publishedFiles = createPublishedFiles({ fetcher: (url, init) => fetch(url, init), baseUrl: import.meta.env.BASE_URL })

createApp(rootComponent(window)).provide(publishedFilesKey, publishedFiles).mount('#app')
