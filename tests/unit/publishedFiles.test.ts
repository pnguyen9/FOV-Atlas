import { describe, expect, it, vi } from 'vitest'
import { createPublishedFiles, fileUrl, loadedValue, maximumFileLength, type Fetcher, type FetchedResponse } from '../../src/lib/publishedFiles'

const baseUrl = '/FOV-Atlas/'
const respond = (status: number, body = ''): FetchedResponse => ({
  ok: status >= 200 && status < 300,
  status,
  text: () => Promise.resolve(body),
})

describe('fileUrl', () => {
  it('places a path below the site base', () => {
    expect(fileUrl('data/index.json', '/FOV-Atlas/')).toBe('/FOV-Atlas/data/index.json')
    expect(fileUrl('data/index.json', '/FOV-Atlas')).toBe('/FOV-Atlas/data/index.json')
  })
})

describe('createPublishedFiles', () => {
  it('reads a file below the base, revalidated and from the same origin only', async () => {
    const fetcher = vi.fn<Fetcher>(() => Promise.resolve(respond(200, '{}')))
    expect(await createPublishedFiles({ fetcher, baseUrl }).load('data/index.json')).toEqual({ ok: true, value: '{}' })
    expect(fetcher).toHaveBeenCalledWith('/FOV-Atlas/data/index.json', { cache: 'no-cache', credentials: 'same-origin', redirect: 'error' })
  })

  it.each([
    ['a missing file', () => Promise.resolve(respond(404)), 'not-found'],
    ['a server error', () => Promise.resolve(respond(500)), 'http'],
    ['a network failure', () => Promise.reject(new TypeError('offline')), 'network'],
    ['a body that fails to read', () => Promise.resolve({ ok: true, status: 200, text: () => Promise.reject(new Error('reset')) }), 'network'],
    ['a file far too large', () => Promise.resolve(respond(200, ' '.repeat(maximumFileLength + 1))), 'too-large'],
  ] satisfies [string, Fetcher, string][])('refuses %s', async (_description, fetcher, error) => {
    expect(await createPublishedFiles({ fetcher, baseUrl }).load('data/index.json')).toEqual({ ok: false, error })
  })

  it('fetches a file once for every page that asks, at once or later', async () => {
    const fetcher = vi.fn<Fetcher>(() => Promise.resolve(respond(200, '{}')))
    const files = createPublishedFiles({ fetcher, baseUrl })
    const [first, second] = await Promise.all([files.load('data/index.json'), files.load('data/index.json')])
    expect(second).toEqual(first)
    expect(await files.load('data/index.json')).toEqual(first)
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('tries a failed file again', async () => {
    let failing = true
    const fetcher = vi.fn<Fetcher>(() => Promise.resolve(failing ? respond(500) : respond(200, '{}')))
    const files = createPublishedFiles({ fetcher, baseUrl })
    expect(await files.load('data/index.json')).toEqual({ ok: false, error: 'http' })
    failing = false
    expect(await files.load('data/index.json')).toEqual({ ok: true, value: '{}' })
    expect(await files.load('data/index.json')).toEqual({ ok: true, value: '{}' })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('keeps the files of each server apart', async () => {
    const first = vi.fn<Fetcher>(() => Promise.resolve(respond(200, '{}')))
    const second = vi.fn<Fetcher>(() => Promise.resolve(respond(404)))
    expect((await createPublishedFiles({ fetcher: first, baseUrl }).load('data/index.json')).ok).toBe(true)
    expect(await createPublishedFiles({ fetcher: second, baseUrl }).load('data/index.json')).toEqual({ ok: false, error: 'not-found' })
    expect(second).toHaveBeenCalledOnce()
  })
})

describe('loadedValue', () => {
  it('gives the value of a file that loaded, null otherwise', () => {
    expect(loadedValue({ ok: true, value: 3 })).toBe(3)
    expect(loadedValue({ ok: false, error: 'network' })).toBeNull()
    expect(loadedValue(null)).toBeNull()
    expect(loadedValue(undefined)).toBeNull()
  })
})
