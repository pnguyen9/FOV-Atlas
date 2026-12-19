// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RadarOptions from '../../src/components/radar/RadarOptions.vue'
import type { Tool } from '../../src/lib/submission'
import { freshVisitState } from './visitState'

/** The hint under the rendered outline's tick box, the last of the options. */
const renderedHintOf = (tool: Tool): string | undefined =>
    mount(RadarOptions, { props: { tool }, global: { provide: freshVisitState().provide } })
        .findAll('.hint')
        .at(-1)
        ?.text()

describe('RadarOptions', () => {
    it('says a single measure of a tool reading its own edges is outlined by its own headset', () => {
        expect(renderedHintOf('atlas')).toBe(
            "Adds a dotted outline around each eye's picture: the rendered field of view, the most anyone can see with that headset. For a headset, it's the model's average from FOV Atlas measures. For a single measure, it's what that measure's own headset drew, shown in place of the model's average.",
        )
    })

    it('takes the average from the direction each picture faces for a tool measuring from there', () => {
        expect(renderedHintOf('vrhp')).toBe(
            "Adds a dotted outline around each eye's picture: the rendered field of view, the most anyone can see with that headset. For a headset, it's the model's average from FOV Atlas measures, with its angles taken from the direction each eye's picture faces, as VR Headset Picker does.",
        )
    })
})
