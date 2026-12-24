import { describe, expect, it } from 'vitest'
import { bothEyeFiguresOf, figuresOf, signedFigures } from '../../src/lib/figures'
import type { Submission } from '../../src/lib/submission'
import { atlasSubmission, testHmdSubmission } from './fixtures'

describe('bothEyeFiguresOf', () => {
    it('adds the outer edges, takes the taller eye, adds the inner edges and spans the longer pair of opposite corners', () => {
        expect(bothEyeFiguresOf(atlasSubmission.measures)).toEqual({ horizontal: 108.4, vertical: 95.8, overlap: 82.8, diagonal: 102.3 })
    })

    it('spans the diagonal through whichever pair of opposite corners both eyes have', () => {
        expect(bothEyeFiguresOf({ left: { 'down-left': 60 }, right: { 'up-right': 45.5, 'down-right': 70 } })).toEqual({ diagonal: 105.5 })
        expect(bothEyeFiguresOf({ left: { 'up-left': 50 }, right: { 'up-right': 45 } })).toEqual({})
    })

    it('has no overlap without inner edges', () => {
        expect(bothEyeFiguresOf(testHmdSubmission.measures)).toEqual({ horizontal: 104.5, vertical: 95 })
    })

    it('has no vertical figure when an eye lacks one', () => {
        expect(bothEyeFiguresOf({ left: { left: 50 }, right: { right: 50 } })).toEqual({ horizontal: 100 })
    })
})

describe('figuresOf', () => {
    it('sets a FOV Atlas measure against the edges its own headset reported', () => {
        expect(figuresOf(atlasSubmission)).toEqual({
            horizontal: 108.4,
            vertical: 95.8,
            overlap: 82.8,
            diagonal: 102.3,
            area: 37.23,
            overlapArea: 33.03,
            renderedHorizontal: 110,
            renderedOverlap: 84,
            horizontalPastRendered: -1.6,
        })
    })

    it('has only measured figures without a report', () => {
        expect(figuresOf(testHmdSubmission)).toEqual({ horizontal: 104.5, vertical: 95 })
    })

    it('keeps VR Headset Picker figures per eye, each against the same eye of the link', () => {
        const measures = {
            left: { 'left': 55, 'right': 42, 'up': 43, 'down': 53.9, 'down-left': 59 },
            right: { 'left': 41.5, 'right': 54.3, 'up': 44.2, 'down': 52.5, 'up-right': 52 },
        }
        const typed: Submission = { ...atlasSubmission, tool: 'vrhp', measures, ceiling: { source: 'none' }, cornerMask: 'unknown', background: 'unknown' }
        const perEye = { horizontal: 109.3, vertical: 96.9, outerCorner: 59, leftWidth: 97, leftHeight: 96.9, rightWidth: 95.8, rightHeight: 96.7 }

        expect(figuresOf(typed)).toEqual(perEye)
        const totals = {
            leftHorizontal: 96.95,
            leftVertical: 96.93,
            rightHorizontal: 96.62,
            rightVertical: 96.67,
            binocularHorizontal: 109.24,
            binocularHorizontalOverlap: 84.33,
            binocularVertical: 98.06,
            binocularVerticalOverlap: 95.54,
            binocularDiagonal: 122.66,
        }

        expect(figuresOf({ ...typed, ceiling: { source: 'link', totals } })).toEqual({
            ...perEye,
            renderedHorizontal: 109.24,
            renderedOverlap: 84.33,
            renderedLeftWidth: 96.95,
            renderedLeftHeight: 96.93,
            renderedRightWidth: 96.62,
            renderedRightHeight: 96.67,
            leftWidthPastRendered: 0.05,
            leftHeightPastRendered: -0.03,
            rightWidthPastRendered: -0.82,
            rightHeightPastRendered: 0.03,
        })
    })
})

describe('outer corner', () => {
    it('takes the highest outer corner of either eye for VR Headset Picker, and none for the tools measuring from the head', () => {
        const measures = { left: { 'up-left': 50, 'down-left': 57.5 }, right: { 'up-right': 58, 'down-right': 40, 'up-left': 70 } }
        const vrhpMeasure: Submission = {
            ...atlasSubmission,
            tool: 'vrhp',
            measures,
            ceiling: { source: 'none' },
            cornerMask: 'unknown',
            background: 'unknown',
        }

        expect(figuresOf(vrhpMeasure).outerCorner).toBe(58)
        expect(figuresOf({ ...vrhpMeasure, measures: { left: { left: 50 }, right: { right: 50 } } }).outerCorner).toBeUndefined()
        expect(figuresOf(atlasSubmission).outerCorner).toBeUndefined()
        expect(figuresOf(testHmdSubmission).outerCorner).toBeUndefined()
    })
})

describe('signedFigures', () => {
    it('names the gaps to the rendered field of view, the only figures below zero', () => {
        expect(signedFigures).toEqual([
            'horizontalPastRendered',
            'leftWidthPastRendered',
            'leftHeightPastRendered',
            'rightWidthPastRendered',
            'rightHeightPastRendered',
        ])
    })
})
