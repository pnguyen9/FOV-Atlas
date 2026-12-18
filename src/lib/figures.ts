/**
 * The figures worked out from one measure's angles: what each aggregate cell sums (see
 * `storeAggregation.ts`), what the rankings compare (`measureRanking.ts`), and what the site shows
 * for a single measure.
 */

import { toCenti } from './degrees.ts'
import { angleOriginOf, hasViewArea, type EyeMeasures, type Submission } from './submission.ts'
import { viewAreasOf } from './viewArea.ts'

/**
 * Figures worked out from each measure, in degrees but for the areas. Which ones a measure has
 * depends on its tool and on whether it carries the rendered field of view of its own headset:
 *
 * - `horizontal`, `vertical`, `overlap`, `diagonal`: both eyes together, for tools whose angles all
 *   start straight ahead of the head (every tool but VR Headset Picker). The diagonal spans the
 *   view corner to corner through straight ahead, as the horizontal spans it edge to edge.
 * - `area`, `overlapArea`: what either eye and both eyes at once see, in percent of the half
 *   sphere in front, for the tools that outline each eye from straight ahead (`viewArea.ts`).
 * - `leftWidth` … `rightHeight`: each eye on its own, for VR Headset Picker, whose angles start
 *   at the direction each eye's picture faces. Its `horizontal` adds the left eye's left angle to the
 *   right eye's right angle, and its `vertical` takes the taller eye: on a headset that turns each
 *   eye's picture outward, the horizontal falls short by twice that turn, which its links don't give.
 *   Its `outerCorner` is the highest angle toward an outer corner of either eye, a corner pointing
 *   away from the nose.
 * - `rendered…`: what the measure's own headset reports it draws, in the tool's convention.
 * - `…PastRendered`: the measured figure minus the rendered one, worked out per measure, so the
 *   gap always sets a measure against its own headset. Below zero for every measure that stays
 *   inside what is drawn; the highest is the smallest gap.
 */
export const figureNames = [
    'horizontal',
    'vertical',
    'overlap',
    'diagonal',
    'outerCorner',
    'area',
    'overlapArea',
    'leftWidth',
    'leftHeight',
    'rightWidth',
    'rightHeight',
    'renderedHorizontal',
    'renderedOverlap',
    'renderedLeftWidth',
    'renderedLeftHeight',
    'renderedRightWidth',
    'renderedRightHeight',
    'horizontalPastRendered',
    'leftWidthPastRendered',
    'leftHeightPastRendered',
    'rightWidthPastRendered',
    'rightHeightPastRendered',
] as const
export type FigureName = (typeof figureNames)[number]
/** The figures that can be below zero. */
export const signedFigures: readonly FigureName[] = figureNames.filter((figure) => figure.endsWith('PastRendered'))

type Figures = Partial<Record<FigureName, number>>

/** Sums and differences in hundredths of a degree, so that a figure carries no float residue. */
const sumOf = (first: number | undefined, second: number | undefined): number | undefined =>
    first === undefined || second === undefined ? undefined : (toCenti(first) + toCenti(second)) / 100
const differenceOf = (first: number | undefined, second: number | undefined): number | undefined =>
    first === undefined || second === undefined ? undefined : (toCenti(first) - toCenti(second)) / 100

/** The larger of two figures, none unless both are known. */
const tallerOf = (first: number | undefined, second: number | undefined): number | undefined =>
    first === undefined || second === undefined ? undefined : Math.max(first, second)

function definedOnly(figures: Readonly<Record<string, number | undefined>>): Figures {
    return Object.fromEntries(Object.entries(figures).filter(([, value]) => value !== undefined))
}

/** The highest of the angles present, none when none is. */
export function highestOf(values: readonly (number | undefined)[]): number | undefined {
    const present = values.filter((value) => value !== undefined)

    return present.length === 0 ? undefined : Math.max(...present)
}

function perEyeFigures({ measures, ceiling }: Pick<Submission, 'measures' | 'ceiling'>): Figures {
    const { left, right } = measures
    const leftHeight = sumOf(left.up, left.down)
    const rightHeight = sumOf(right.up, right.down)
    const measured = {
        horizontal: sumOf(left.left, right.right),
        vertical: tallerOf(leftHeight, rightHeight),
        outerCorner: highestOf([left['up-left'], left['down-left'], right['up-right'], right['down-right']]),
        leftWidth: sumOf(left.left, left.right),
        leftHeight,
        rightWidth: sumOf(right.left, right.right),
        rightHeight,
    }

    if (ceiling.source !== 'link') return definedOnly(measured)
    const { totals } = ceiling

    return definedOnly({
        ...measured,
        renderedHorizontal: totals.binocularHorizontal,
        renderedOverlap: totals.binocularHorizontalOverlap,
        renderedLeftWidth: totals.leftHorizontal,
        renderedLeftHeight: totals.leftVertical,
        renderedRightWidth: totals.rightHorizontal,
        renderedRightHeight: totals.rightVertical,
        leftWidthPastRendered: differenceOf(measured.leftWidth, totals.leftHorizontal),
        leftHeightPastRendered: differenceOf(measured.leftHeight, totals.leftVertical),
        rightWidthPastRendered: differenceOf(measured.rightWidth, totals.rightHorizontal),
        rightHeightPastRendered: differenceOf(measured.rightHeight, totals.rightVertical),
    })
}

const largerOf = (first: number | undefined, second: number | undefined): number | undefined =>
    first === undefined || second === undefined ? (first ?? second) : Math.max(first, second)

/** Both eyes' horizontal, vertical, overlap and diagonal, for angles that all start straight ahead of the head. */
export function bothEyeFiguresOf({ left, right }: EyeMeasures): Figures {
    const leftVertical = sumOf(left.up, left.down)
    const rightVertical = sumOf(right.up, right.down)

    return definedOnly({
        horizontal: sumOf(left.left, right.right),
        vertical: tallerOf(leftVertical, rightVertical),
        overlap: sumOf(left.right, right.left),
        // Each eye's outer corners, joined across the two eyes as the horizontal joins their outer edges; the longer of the two spans.
        diagonal: largerOf(sumOf(left['up-left'], right['down-right']), sumOf(left['down-left'], right['up-right'])),
    })
}

function bothEyeFigures({ tool, measures, ceiling }: Pick<Submission, 'tool' | 'measures' | 'ceiling'>): Figures {
    const measured = hasViewArea(tool) ? definedOnly({ ...bothEyeFiguresOf(measures), ...viewAreasOf(measures) }) : bothEyeFiguresOf(measures)

    if (ceiling.source !== 'measured') return measured
    const renderedHorizontal = sumOf(ceiling.left.left, ceiling.right.right)

    return definedOnly({
        ...measured,
        renderedHorizontal,
        renderedOverlap: sumOf(ceiling.left.right, ceiling.right.left),
        horizontalPastRendered: differenceOf(measured.horizontal, renderedHorizontal),
    })
}

/** The figures a measure adds to its cell, and the site shows for a single measure. */
export function figuresOf(submission: Pick<Submission, 'tool' | 'measures' | 'ceiling'>): Figures {
    return angleOriginOf(submission.tool) === 'picture' ? perEyeFigures(submission) : bothEyeFigures(submission)
}
