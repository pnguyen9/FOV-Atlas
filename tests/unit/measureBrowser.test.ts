import { describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import { measureBrowserKey, useMeasureBrowser, type MeasureBrowser } from '../../src/state/measureBrowser'

/** What `useMeasureBrowser` returns in an app that provides `browser`, or nothing when it is undefined. */
function readIn(browser: MeasureBrowser | undefined): MeasureBrowser {
  const app = createApp({})
  if (browser !== undefined) app.provide(measureBrowserKey, browser)
  return app.runWithContext(useMeasureBrowser)
}

describe('useMeasureBrowser', () => {
  it('reads the browser the app root provides', () => {
    const browser: MeasureBrowser = { xr: vi.fn(), environmentOn: vi.fn(), answerModeStorage: vi.fn(() => null) }
    expect(readIn(browser)).toBe(browser)
  })

  it('throws when nothing provides it', () => {
    expect(() => readIn(undefined)).toThrow('No measure browser was provided')
  })
})
