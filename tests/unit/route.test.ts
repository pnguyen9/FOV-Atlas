// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { hashNavigate, useHashRoute } from '../../src/state/route'
import { fakeAddressBar } from './visitState'

describe('useHashRoute', () => {
    it('follows the hash until the component unmounts', async () => {
        const source = fakeAddressBar('#method')
        const Probe = defineComponent({
            setup() {
                const route = useHashRoute(source)

                return () => h('p', route.value.page)
            },
        })
        const wrapper = mount(Probe)

        expect(wrapper.text()).toBe('method')
        source.setHash('#compare')
        await nextTick()
        expect(wrapper.text()).toBe('compare')
        wrapper.unmount()
        expect(source.listenerCount()).toBe(0)
    })

    it('navigates by writing the route into the hash', () => {
        const source = fakeAddressBar('#home')

        hashNavigate(source)({ page: 'headset', headset: 'valve-index' })
        expect(source.hash()).toBe('#headset/valve-index')
    })
})
