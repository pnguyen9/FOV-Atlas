import { describe, expect, it } from 'vitest'
import type { Provenance, Tool } from '../../src/lib/submission'
import { toolResultLinkOf } from '../../src/lib/toolLink'
import { encodeVrhpPayload, wimfovResultId } from './fixtures'

const linked = (linkData: string | null): Provenance => ({ input: 'link', linkData })

describe('toolResultLinkOf', () => {
    it('links a VR Headset Picker measure to its results', () => {
        const results = encodeVrhpPayload()

        expect(toolResultLinkOf({ tool: 'vrhp', provenance: linked(results) })).toBe(
            `https://vrheadsetpicker.com/measure-your-fov/results?results=${results}`,
        )
    })

    it('links a WIMFOV measure to its read-only result', () => {
        expect(toolResultLinkOf({ tool: 'wimfov', provenance: linked(wimfovResultId) })).toBe(
            `https://andreasaronsson.com/!apps/wimfov/?id=${wimfovResultId}`,
        )
    })

    it.each<[string, Tool, Provenance]>([
        ['a typed measure', 'vrhp', { input: 'typed', linkData: null }],
        ['pasted WIMFOV points', 'wimfov', { input: 'paste', linkData: null }],
        ['a link without its data', 'vrhp', linked(null)],
        ['a malformed VR Headset Picker value', 'vrhp', linked('BAeG&x=1')],
        ['a malformed WIMFOV result id', 'wimfov', linked('abc&edit=1')],
        ['a tool without result pages', 'atlas', linked('BAeG')],
    ])('gives no link for %s', (_description, tool, provenance) => {
        expect(toolResultLinkOf({ tool, provenance })).toBeNull()
    })
})
