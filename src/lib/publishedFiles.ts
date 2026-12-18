/**
 * The files the site publishes, read over the network: the one place a page's data request goes
 * out. The app root binds it to the browser's fetch and the site's base URL; tests bind it to files
 * held in memory.
 *
 * Each file is fetched once per visit and shared by every page that reads it, so moving between
 * Compare and the headset pages, or between tools, loads nothing twice. Only the size of a file is
 * checked here; `siteData.ts` checks what it holds.
 */

/** The part of a fetch Response this module reads. */
export interface FetchedResponse {
    readonly ok: boolean
    readonly status: number
    text(): Promise<string>
}
export type Fetcher = (url: string, init: RequestInit) => Promise<FetchedResponse>

export type DataError = 'network' | 'not-found' | 'http' | 'too-large' | 'invalid' | 'bad-request'
export type Loaded<Value> = { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly error: DataError }

/** The value of a file that loaded, or null while it loads or when it failed. */
export function loadedValue<Value>(loaded: Loaded<Value> | null | undefined): Value | null {
    return loaded?.ok === true ? loaded.value : null
}

/** Far above any file the store writes (a full page is about 100 kB); caps what is parsed. */
export const maximumFileLength = 2_000_000

export interface PublishedFiles {
    /** The text of a file, by its path below the site root, as `data/index.json`. */
    readonly load: (path: string) => Promise<Loaded<string>>
}

export interface FileServer {
    readonly fetcher: Fetcher
    /** The URL the site is served from, as `/FOV-Atlas/`. */
    readonly baseUrl: string
}

/** The URL of a path below the site root. */
function fileUrl(path: string, baseUrl: string): string {
    return `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}${path}`
}

async function fetchText(url: string, fetcher: Fetcher): Promise<Loaded<string>> {
    let response: FetchedResponse
    let text: string

    try {
        // GitHub Pages caches files for minutes; revalidating shows a new measure as soon as it is deployed.
        response = await fetcher(url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'error' })

        if (!response.ok) return { ok: false, error: response.status === 404 ? 'not-found' : 'http' }
        text = await response.text()
    } catch {
        return { ok: false, error: 'network' }
    }
    return text.length > maximumFileLength ? { ok: false, error: 'too-large' } : { ok: true, value: text }
}

export function createPublishedFiles({ fetcher, baseUrl }: FileServer): PublishedFiles {
    /**
     * Each file's load, kept from its start for the rest of the visit, so that pages asking at once
     * share one request. A failed load is dropped, so the next request tries again.
     */
    const loads = new Map<string, Promise<Loaded<string>>>()

    function load(path: string): Promise<Loaded<string>> {
        const started = loads.get(path)

        if (started !== undefined) return started
        const loading = fetchText(fileUrl(path, baseUrl), fetcher)

        loads.set(path, loading)
        void loading.then((loaded) => {
            if (!loaded.ok && loads.get(path) === loading) loads.delete(path)
        })
        return loading
    }

    return { load }
}
