/** The How it works page's sentences that put a name in bold, as code or as a link, cut around it. */

import { styledMessage, type StyledMessage, type StyledValue, type ValueLook } from '../../components/styledMessage.ts'
import type { Messages } from '../../i18n/messages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { withdrawCommand } from '../../lib/issueForm.ts'
import { toolNameOf, type Tool } from '../../lib/submission.ts'

type HowItWorksMessages = Messages['howItWorks']

/** The sites the page links to, by what they are. */
const sites = {
    hmdq: 'https://github.com/risa2000/hmdq',
    vrhp: 'https://vrheadsetpicker.com/',
    wimfov: 'https://boll.itch.io/wimfov',
    testhmd: 'https://knob2001.itch.io/testhmd',
    githubSignup: 'https://github.com/signup',
    cockpitPhoto: 'https://commons.wikimedia.org/wiki/File:Eesti_Lennundusmuuseum._H%C3%A4vitaja_F-4C_Phantom_II_kabiin.jpg',
    ccBySa: 'https://creativecommons.org/licenses/by-sa/4.0/',
} as const

const bold: ValueLook = { tag: 'b' }
const link = (href: string): ValueLook => ({ link: { href, newTab: true } })
const boldLink = (href: string): ValueLook => ({ tag: 'b', link: { href, newTab: true } })

type LeadMessage = (values: { readonly lead: string }) => string
type ToolMessage = (values: { readonly tool: string }) => string

/** An item whose first words, `lead`, are shown in bold. */
const withLead = (message: LeadMessage, lead: string): StyledMessage => styledMessage(message, { lead: { words: lead, look: bold } })

/** A sentence naming a measuring tool, the name shown as `look` says. */
const naming = (message: ToolMessage, tool: Tool, look: ValueLook): StyledMessage =>
    styledMessage(message, { tool: { words: toolNameOf(tool), look } })

export interface HowItWorksWords {
    readonly why: Readonly<Record<'ceiling' | 'tools' | 'faces', StyledMessage>>
    readonly oneTool: Readonly<Record<Tool, StyledMessage>>
    readonly numbers: Readonly<Record<'horizontal' | 'vertical' | 'overlap' | 'eyeSize', StyledMessage>>
    readonly rendered: Readonly<Record<'atlas' | 'vrhp' | 'others', StyledMessage>>
    readonly publishingAccount: StyledMessage
    readonly credits: Readonly<Record<'vrhp' | 'wimfov' | 'cockpit' | 'hmdq', StyledMessage>>
}

export function howItWorksWords(words: HowItWorksMessages): HowItWorksWords {
    const hmdq: StyledValue = { words: words.hmdq, look: link(sites.hmdq) }
    const { why, numbers, rendered, oneTool, credits } = words

    return {
        why: {
            ceiling: styledMessage(why.ceiling, { lead: { words: why.ceilingLead, look: bold }, hmdq }),
            tools: withLead(why.tools, why.toolsLead),
            faces: withLead(why.faces, why.facesLead),
        },
        oneTool: {
            atlas: naming(oneTool.atlas, 'atlas', bold),
            vrhp: naming(oneTool.vrhp, 'vrhp', boldLink(sites.vrhp)),
            wimfov: naming(oneTool.wimfov, 'wimfov', boldLink(sites.wimfov)),
            testhmd: naming(oneTool.testhmd, 'testhmd', boldLink(sites.testhmd)),
        },
        numbers: {
            horizontal: withLead(numbers.horizontal, numbers.horizontalLead),
            vertical: withLead(numbers.vertical, numbers.verticalLead),
            overlap: withLead(numbers.overlap, numbers.overlapLead),
            eyeSize: withLead(numbers.eyeSize, numbers.eyeSizeLead),
        },
        rendered: {
            atlas: naming(rendered.atlas, 'atlas', bold),
            vrhp: naming(rendered.vrhp, 'vrhp', bold),
            others: withLead(rendered.others, rendered.othersLead),
        },
        publishingAccount: styledMessage(words.publishing.account, {
            account: { words: words.publishing.accountLink, look: link(sites.githubSignup) },
            command: { words: withdrawCommand, look: { tag: 'code' } },
            addMeasure: { words: words.publishing.addMeasure, look: { link: { href: routeHref({ page: 'submit', measure: null }), newTab: false } } },
        }),
        credits: {
            vrhp: naming(credits.vrhp, 'vrhp', link(sites.vrhp)),
            wimfov: naming(credits.wimfov, 'wimfov', link(sites.wimfov)),
            cockpit: styledMessage(credits.cockpit, {
                photo: { words: credits.photoLink, look: link(sites.cockpitPhoto) },
                licence: { words: credits.licenceLink, look: link(sites.ccBySa) },
            }),
            hmdq: styledMessage(credits.hmdq, { hmdq }),
        },
    }
}
