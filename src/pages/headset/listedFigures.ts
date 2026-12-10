/** The figures a headset page's table of figures lists, in order. */

import type { FigureName } from '../../lib/figures.ts'

/** Gaps to rendered and the pictures' turn are left to other views. */
export const listedFigures = [
    'horizontal',
    'vertical',
    'overlap',
    'leftWidth',
    'rightWidth',
    'leftHeight',
    'rightHeight',
    'renderedHorizontal',
    'renderedOverlap',
    'renderedLeftWidth',
    'renderedRightWidth',
    'renderedLeftHeight',
    'renderedRightHeight',
] as const satisfies readonly FigureName[]

export type ListedFigure = (typeof listedFigures)[number]
