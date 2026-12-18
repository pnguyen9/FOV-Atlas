/** The other sites the pages link to, and the sentences linking to them that several pages share. */

import { link, styledMessage, type StyledMessage } from '../components/styledMessage.ts'
import type { ImportTool } from '../lib/measureDraft.ts'

/** The home page of each measuring tool whose results can be imported. */
export const toolSites: Readonly<Record<ImportTool, string>> = {
    vrhp: 'https://vrheadsetpicker.com/',
    wimfov: 'https://boll.itch.io/wimfov',
    testhmd: 'https://knob2001.itch.io/testhmd',
}

/** What was read of each tool to explain how it measures: its pages, data and code. */
export const toolSources = {
    vrhpMeasurePage: 'https://vrheadsetpicker.com/measure-your-fov/',
    vrhpHeadsets: 'https://vrheadsetpicker.com/headset-data/headsets.json',
    vrhpVerified: 'https://vrheadsetpicker.com/api/fov/verified',
    wimfovResults: 'https://andreasaronsson.com/!apps/wimfov/',
    wimfovRenderer: 'https://andreasaronsson.com/!apps/wimfov/embed/fovrenderer.js',
    wimfovUtils: 'https://andreasaronsson.com/!apps/wimfov/embed/fovutils.js',
    testhmdDevlog: 'https://knob2001.itch.io/testhmd/devlog/203127/new-calibrated-version',
} as const

export const githubSignupUrl = 'https://github.com/signup'

/** A sentence asking to create a GitHub account, its `link` worded by `linkWords` and opening GitHub's sign-up page in a new tab. */
export const createAccountWords = (message: (values: { readonly link: string }) => string, linkWords: string): StyledMessage =>
    styledMessage(message, { link: link(linkWords, githubSignupUrl) })
