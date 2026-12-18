/** Angles as the site stores and shows them. */

/** Hundredths of a degree, the finest step any tool reports, so that sums of them stay exact. */
export const toCenti = (degrees: number): number => Math.round(degrees * 100)

/** What a table cell shows for a figure or an answer that doesn't exist. */
export const missingValue = '—'

/** Degrees with one decimal, or a dash for a figure that doesn't exist. A value that rounds to zero shows without a minus sign. */
export function formatDegrees(value: number | undefined, unit = '°'): string {
    if (value === undefined || !Number.isFinite(value)) return missingValue
    const text = value.toFixed(1)

    return `${Number(text) === 0 ? '0.0' : text}${unit}`
}

export const radians = (degrees: number): number => (degrees * Math.PI) / 180
export const degreesOf = (angle: number): number => (angle * 180) / Math.PI
/** Hundredths of a degree, the finest step stored. */
export const roundCenti = (degrees: number): number => toCenti(degrees) / 100

/**
 * Angles are radial, measured from straight ahead of the head, and can reach straight behind.
 * VR Headset Picker links are the exception: they store each angle per rendered view, projected
 * onto a flat plane in hmdq's tangent convention, where 90° from the view's own axis lies at
 * infinity. A link value of 90 or more is therefore malformed, not a wide field of view; the
 * format simply cannot express one, while a canted view still reaches past 90° in the head frame.
 */
export const maximumRadialDegrees = 180
/** A total across a view (a width, or both eyes' horizontal) adds two radial angles. */
export const maximumTotalDegrees = maximumRadialDegrees * 2
/** A total within range: finite, from zero up to `maximumTotalDegrees`. */
export const isTotalDegrees = (value: number): boolean => Number.isFinite(value) && value >= 0 && value <= maximumTotalDegrees
export const projectedLimitDegrees = 90
