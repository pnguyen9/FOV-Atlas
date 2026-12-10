import { describe, expect, it } from 'vitest'
import { colourClass, swatchClassOf } from '../../src/components/seriesColour'

describe('seriesColour', () => {
    it('colours a series and its swatch by slot, and leaves a swatch without a slot uncoloured', () => {
        expect(colourClass(3)).toBe('series-3')
        expect(swatchClassOf(2)).toBe('series-2')
        expect(swatchClassOf(undefined)).toBeUndefined()
    })
})
