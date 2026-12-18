// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { rootComponent } from '../../src/rootComponent'
import { providedMessages, providedPageBrowser } from './visitState'

/** Mounted with the messages and page browser `main.ts` provides to either root. */
const mountedText = (root: ReturnType<typeof rootComponent>): string =>
    mount(root, { global: { provide: { ...providedMessages, ...providedPageBrowser() } } }).text()

describe('rootComponent', () => {
    it('mounts the app in its own tab', () => {
        const topWindow = {}
        const root = rootComponent({ self: topWindow, top: topWindow })

        expect(mountedText(root)).toContain('measured by the people wearing the headsets')
    })
    it('mounts only the notice inside a frame', () => {
        const text = mountedText(rootComponent({ self: {}, top: {} }))

        expect(text).toContain('only runs in its own tab')
        expect(text).not.toContain('measured by the people wearing the headsets')
    })
})
