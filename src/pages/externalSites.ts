/** The other sites the pages link to. */

import type { ImportTool } from '../lib/measureDraft.ts'

/** The home page of each measuring tool whose results can be imported. */
export const toolSites: Readonly<Record<ImportTool, string>> = {
    vrhp: 'https://vrheadsetpicker.com/',
    wimfov: 'https://boll.itch.io/wimfov',
    testhmd: 'https://knob2001.itch.io/testhmd',
}

export const githubSignupUrl = 'https://github.com/signup'
