// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { hashNavigate, useHashRoute, type HashSource } from '../../src/state/route'

describe('useHashRoute', () => {
    function fakeSource(hash: string): HashSource & { listeners: Set<() => void>; location: { hash: string } } {
        const listeners = new Set<() => void>()

        return {
            location: { hash },
            listeners,
            addEventListener: (_type, listener) => listeners.add(listener),
            removeEventListener: (_type, listener) => listeners.delete(listener),
        }
    }

    it('follows the hash until the component unmounts', async () => {
        const source = fakeSource('#method')
        const Probe = defineComponent({
            setup() {
                const route = useHashRoute(source)

                return () => h('p', route.value.page)
            },
        })
        const wrapper = mount(Probe)

        expect(wrapper.text()).toBe('method')
        source.location.hash = '#compare'

        for (const listener of source.listeners) listener()
        await nextTick()
        expect(wrapper.text()).toBe('compare')
        wrapper.unmount()
        expect(source.listeners.size).toBe(0)
    })

    it('navigates by writing the route into the hash', () => {
        const source = fakeSource('#home')

        hashNavigate(source)({ page: 'headset', headset: 'valve-index' })
        expect(source.location.hash).toBe('#headset/valve-index')
    })
})
