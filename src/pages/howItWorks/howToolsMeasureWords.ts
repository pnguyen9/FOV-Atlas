/** The words of the page on how each measuring tool works, cut around the names, code and links they show. */

import { bold, code, link, styledMessage, type StyledMessage } from '../../components/styledMessage.ts'
import type { Messages } from '../../i18n/messages.ts'
import { toolNameOf, type Tool } from '../../lib/submission.ts'
import { toolSites, toolSources } from '../externalSites.ts'
import { linkTo, naming, withLead } from './howItWorksWords.ts'

type HowToolsMeasureMessages = Messages['howToolsMeasure']

/** A paragraph with no value in it, as a styled message so every paragraph renders the same way. */
const plain = (words: string): StyledMessage => ({ runs: [], after: words })

const toolInBold = (tool: Tool) => bold(toolNameOf(tool))

export interface HowToolsMeasureWords {
    /** Each tool's paragraphs, the three other tools first and FOV Atlas last, for comparison. */
    readonly tools: Readonly<Record<Tool, readonly StyledMessage[]>>
    readonly why: Readonly<Record<'line' | 'drawn' | 'eyes' | 'steps' | 'face', StyledMessage>>
    readonly coverage: StyledMessage
    readonly read: Readonly<Record<Exclude<Tool, 'atlas'>, StyledMessage>>
}

export function howToolsMeasureWords(words: HowToolsMeasureMessages): HowToolsMeasureWords {
    const { tools, why, read } = words
    const { vrhp, wimfov, testhmd } = tools

    return {
        tools: {
            vrhp: [
                naming(vrhp.marker, 'vrhp', linkTo(toolSites.vrhp, { inBold: true })),
                plain(vrhp.answers),
                styledMessage(vrhp.angles, { formula: code(vrhp.formula) }),
                plain(vrhp.eyes),
                plain(vrhp.table),
            ],
            wimfov: [
                naming(wimfov.marker, 'wimfov', linkTo(toolSites.wimfov, { inBold: true })),
                plain(wimfov.angles),
                plain(wimfov.results),
            ],
            testhmd: [
                naming(testhmd.app, 'testhmd', linkTo(toolSites.testhmd, { inBold: true })),
                plain(testhmd.markers),
                styledMessage(testhmd.calibration, { devlog: link(testhmd.devlog, toolSources.testhmdDevlog) }),
            ],
            atlas: [naming(tools.atlas, 'atlas', bold)],
        },
        why: {
            line: withLead(why.line, why.lineLead),
            drawn: withLead(why.drawn, why.drawnLead),
            eyes: withLead(why.eyes, why.eyesLead),
            steps: withLead(why.steps, why.stepsLead),
            face: withLead(why.face, why.faceLead),
        },
        coverage: styledMessage(words.coverage.how, { setup: code(words.coverage.setup) }),
        read: {
            vrhp: styledMessage(read.vrhp, {
                tool: toolInBold('vrhp'),
                measurePage: link(read.measurePage, toolSources.vrhpMeasurePage),
                headsets: link(read.headsets, toolSources.vrhpHeadsets),
                verified: link(read.verified, toolSources.vrhpVerified),
            }),
            wimfov: styledMessage(read.wimfov, {
                tool: toolInBold('wimfov'),
                app: link(read.app, toolSites.wimfov),
                results: link(read.results, toolSources.wimfovResults),
                renderer: link(read.renderer, toolSources.wimfovRenderer),
                utils: link(read.utils, toolSources.wimfovUtils),
            }),
            testhmd: styledMessage(read.testhmd, {
                tool: toolInBold('testhmd'),
                page: link(read.page, toolSites.testhmd),
                devlog: link(read.devlog, toolSources.testhmdDevlog),
            }),
        },
    }
}
