/** A measure's headset name, shared by the tables, lists and the form. */

import { catalogHeadset, otherHeadset } from '../lib/headsets.ts'

/** A catalog model's name, the typed name of another model, or the id itself when unknown. */
export function headsetName({ headset, otherHeadsetName = '' }: { readonly headset: string; readonly otherHeadsetName?: string }): string {
    if (headset === otherHeadset) return otherHeadsetName
    return catalogHeadset(headset)?.name ?? headset
}
