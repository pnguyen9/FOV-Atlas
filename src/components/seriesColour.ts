/** The class that colours a series, its swatch and its curves alike, by its colour slot. */
export const colourClass = (colour: number): string => `series-${String(colour)}`

/** The class of a swatch beside something that may have a colour slot: none while it has none. */
export const swatchClassOf = (slot: number | undefined): string | undefined => (slot === undefined ? undefined : colourClass(slot))
