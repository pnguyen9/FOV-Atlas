/** The words of the page on how each measuring tool works, cut around the names and links they show. */

import { link, naming, styledMessage, unstyled, withLead, type StyledMessage } from '../../components/styledMessage.ts'
import type { Messages } from '../../i18n/messages.ts'
import type { Tool } from '../../lib/submission.ts'
import { namingWithSite } from '../externalSites.ts'

type HowToolsMeasureMessages = Messages['howToolsMeasure']

const testhmdDevlog = 'https://knob2001.itch.io/testhmd/devlog/203127/new-calibrated-version'

export interface HowToolsMeasureWords {
    /** Each tool's paragraphs, the three other tools first and FOV Atlas last, for comparison. */
    readonly tools: Readonly<Record<Tool, readonly StyledMessage[]>>
    readonly why: Readonly<Record<'line' | 'drawn' | 'eyes' | 'steps' | 'face', StyledMessage>>
}

export function howToolsMeasureWords(words: HowToolsMeasureMessages): HowToolsMeasureWords {
    const { tools, why } = words
    const { vrhp, wimfov, testhmd } = tools

    return {
        tools: {
            vrhp: [
                namingWithSite(vrhp.marker, 'vrhp'),
                unstyled(vrhp.answers),
                unstyled(vrhp.angles),
                unstyled(vrhp.eyes),
                unstyled(vrhp.table),
            ],
            wimfov: [
                namingWithSite(wimfov.marker, 'wimfov'),
                unstyled(wimfov.angles),
                unstyled(wimfov.results),
            ],
            testhmd: [
                namingWithSite(testhmd.app, 'testhmd'),
                unstyled(testhmd.markers),
                styledMessage(testhmd.calibration, { devlog: link(testhmd.devlog, testhmdDevlog) }),
            ],
            atlas: [naming(tools.atlas, 'atlas')],
        },
        why: {
            line: withLead(why.line, why.lineLead),
            drawn: withLead(why.drawn, why.drawnLead),
            eyes: withLead(why.eyes, why.eyesLead),
            steps: withLead(why.steps, why.stepsLead),
            face: withLead(why.face, why.faceLead),
        },
    }
}
