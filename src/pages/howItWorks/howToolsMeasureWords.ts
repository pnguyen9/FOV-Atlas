/** The words of the page on how each measuring tool works, cut around the names, code and links they show. */

import { code, link, naming, styledMessage, toolName, unstyled, withLead, type StyledMessage } from '../../components/styledMessage.ts'
import type { Messages } from '../../i18n/messages.ts'
import type { Tool } from '../../lib/submission.ts'
import { namingWithSite, toolSites } from '../externalSites.ts'

type HowToolsMeasureMessages = Messages['howToolsMeasure']

/** What was read of each tool to explain how it measures: its pages, data and code. */
const toolSources = {
    vrhpMeasurePage: 'https://vrheadsetpicker.com/measure-your-fov/',
    vrhpHeadsets: 'https://vrheadsetpicker.com/headset-data/headsets.json',
    vrhpVerified: 'https://vrheadsetpicker.com/api/fov/verified',
    wimfovResults: 'https://andreasaronsson.com/!apps/wimfov/',
    wimfovRenderer: 'https://andreasaronsson.com/!apps/wimfov/embed/fovrenderer.js',
    wimfovUtils: 'https://andreasaronsson.com/!apps/wimfov/embed/fovutils.js',
    testhmdDevlog: 'https://knob2001.itch.io/testhmd/devlog/203127/new-calibrated-version',
} as const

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
                namingWithSite(vrhp.marker, 'vrhp'),
                unstyled(vrhp.answers),
                styledMessage(vrhp.angles, { formula: code(vrhp.formula) }),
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
                styledMessage(testhmd.calibration, { devlog: link(testhmd.devlog, toolSources.testhmdDevlog) }),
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
        coverage: styledMessage(words.coverage.how, { setup: code(words.coverage.setup) }),
        read: {
            vrhp: styledMessage(read.vrhp, {
                tool: toolName('vrhp'),
                measurePage: link(read.measurePage, toolSources.vrhpMeasurePage),
                headsets: link(read.headsets, toolSources.vrhpHeadsets),
                verified: link(read.verified, toolSources.vrhpVerified),
            }),
            wimfov: styledMessage(read.wimfov, {
                tool: toolName('wimfov'),
                app: link(read.app, toolSites.wimfov),
                results: link(read.results, toolSources.wimfovResults),
                renderer: link(read.renderer, toolSources.wimfovRenderer),
                utils: link(read.utils, toolSources.wimfovUtils),
            }),
            testhmd: styledMessage(read.testhmd, {
                tool: toolName('testhmd'),
                page: link(read.page, toolSites.testhmd),
                devlog: link(read.devlog, toolSources.testhmdDevlog),
            }),
        },
    }
}
