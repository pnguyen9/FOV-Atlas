/** The other sites the pages link to, and the sentences linking to them that several pages share. */

import { link, linkTo, naming, styledMessage, type StyledMessage, type ToolMessage } from '../components/styledMessage.ts'
import { wordsFor } from '../i18n/messages.ts'
import type { ImportTool } from '../lib/measureDraft.ts'

/** The home page of each measuring tool whose results can be imported. */
export const toolSites: Readonly<Record<ImportTool, string>> = {
    vrhp: 'https://vrheadsetpicker.com/',
    wimfov: 'https://boll.itch.io/wimfov',
    testhmd: 'https://knob2001.itch.io/testhmd',
}

/** A sentence naming a measuring tool other than FOV Atlas, its name in bold and linking to the tool's site. */
export const namingWithSite = (message: ToolMessage, tool: ImportTool): StyledMessage =>
    naming(message, tool, linkTo(wordsFor(toolSites, tool), { inBold: true }))

export const githubSignupUrl = 'https://github.com/signup'

/** A sentence asking to create a GitHub account, its `link` worded by `linkWords` and opening GitHub's sign-up page in a new tab. */
export const createAccountWords = (message: (values: { readonly link: string }) => string, linkWords: string): StyledMessage =>
    styledMessage(message, { link: link(linkWords, githubSignupUrl) })
