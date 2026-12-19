// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RadarOptions from '../../src/components/radar/RadarOptions.vue'
import type { Tool } from '../../src/lib/submission'
import { freshVisitState } from './visitState'

/** The hints under the options' tick boxes, the rendered outlines' last. */
const hintsOf = (tool: Tool): string[] =>
    mount(RadarOptions, { props: { tool }, global: { provide: freshVisitState().provide } })
        .findAll('.hint')
        .map((hint) => hint.text())

describe('RadarOptions', () => {
    it('offers both outlines for a tool reading its own edges, the model’s average for a headset at stock only', () => {
        expect(hintsOf('atlas').slice(-2)).toEqual([
            "Adds a dashed outline around each eye's picture: the rendered field of view, the most anyone can see with that headset, averaged over the model's FOV Atlas measures without driver tuning. Beside single measures, it's drawn only when one of them is a headset at stock whose rendered field of view isn't off from its model's.",
            "Adds a dotted outline around each eye's picture for a single measure: the rendered field of view its own headset reported while measuring.",
        ])
    })

    it('takes the average from the direction each picture faces for a tool measuring from there, with no outline of a measure’s own', () => {
        expect(hintsOf('vrhp').at(-1)).toBe(
            "Adds a dashed outline around each eye's picture: the rendered field of view, the most anyone can see with that headset, averaged over the model's FOV Atlas measures without driver tuning, with its angles taken from the direction each eye's picture faces, as VR Headset Picker does. Beside single measures, it's drawn only when one of them is a headset at stock.",
        )
    })

    it('offers no outline for WIMFOV', () => {
        expect(hintsOf('wimfov').some((hint) => hint.includes('outline'))).toBe(false)
    })
})
