/** The How it works page's sentences that put a name in bold, as code or as a link, cut around it. */

import { bold, code, link, styledMessage, type LinkOptions, type StyledMessage, type StyledValue } from '../../components/styledMessage.ts'
import type { Messages } from '../../i18n/messages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { withdrawCommand } from '../../lib/issueForm.ts'
import { toolNameOf, type Tool } from '../../lib/submission.ts'
import { githubSignupUrl, toolSites } from '../externalSites.ts'

type HowItWorksMessages = Messages['howItWorks']

/** The sites the page links to, by what they are. */
const sites = {
    hmdq: 'https://github.com/risa2000/hmdq',
    ...toolSites,
    githubSignup: githubSignupUrl,
    cockpitPhoto: 'https://commons.wikimedia.org/wiki/File:Eesti_Lennundusmuuseum._H%C3%A4vitaja_F-4C_Phantom_II_kabiin.jpg',
    ccBySa: 'https://creativecommons.org/licenses/by-sa/4.0/',
} as const

/** Words shown as a link to `href`, as `options` say. */
export const linkTo = (href: string, options: LinkOptions = {}) => (words: string): StyledValue => link(words, href, options)

type LeadMessage = (values: { readonly lead: string }) => string
type ToolMessage = (values: { readonly tool: string }) => string

/** An item whose first words, `lead`, are shown in bold. */
export const withLead = (message: LeadMessage, lead: string): StyledMessage => styledMessage(message, { lead: bold(lead) })

/** A sentence naming a measuring tool, the name shown as `styled` makes it. */
export const naming = (message: ToolMessage, tool: Tool, styled: (words: string) => StyledValue): StyledMessage =>
    styledMessage(message, { tool: styled(toolNameOf(tool)) })

export interface HowItWorksWords {
    readonly why: Readonly<Record<'ceiling' | 'tools' | 'faces', StyledMessage>>
    readonly oneTool: Readonly<Record<Tool, StyledMessage>>
    readonly oneToolWhy: StyledMessage
    readonly numbers: Readonly<Record<'horizontal' | 'vertical' | 'overlap' | 'eyeSize', StyledMessage>>
    readonly rendered: Readonly<Record<'atlas' | 'vrhp' | 'others', StyledMessage>>
    readonly publishingAccount: StyledMessage
    readonly credits: Readonly<Record<'vrhp' | 'wimfov' | 'cockpit' | 'hmdq', StyledMessage>>
}

export function howItWorksWords(words: HowItWorksMessages): HowItWorksWords {
    const hmdq = link(words.hmdq, sites.hmdq)
    const { why, numbers, rendered, oneTool, credits } = words

    return {
        why: {
            ceiling: styledMessage(why.ceiling, { lead: bold(why.ceilingLead), hmdq }),
            tools: withLead(why.tools, why.toolsLead),
            faces: withLead(why.faces, why.facesLead),
        },
        oneTool: {
            atlas: naming(oneTool.atlas, 'atlas', bold),
            vrhp: naming(oneTool.vrhp, 'vrhp', linkTo(sites.vrhp, { inBold: true })),
            wimfov: naming(oneTool.wimfov, 'wimfov', linkTo(sites.wimfov, { inBold: true })),
            testhmd: naming(oneTool.testhmd, 'testhmd', linkTo(sites.testhmd, { inBold: true })),
        },
        oneToolWhy: styledMessage(oneTool.why, { more: link(oneTool.more, routeHref({ page: 'tools' }), { newTab: false }) }),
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
            account: link(words.publishing.accountLink, sites.githubSignup),
            command: code(withdrawCommand),
            addMeasure: link(words.publishing.addMeasure, routeHref({ page: 'submit', measure: null }), { newTab: false }),
        }),
        credits: {
            vrhp: naming(credits.vrhp, 'vrhp', linkTo(sites.vrhp)),
            wimfov: naming(credits.wimfov, 'wimfov', linkTo(sites.wimfov)),
            cockpit: styledMessage(credits.cockpit, {
                photo: link(credits.photoLink, sites.cockpitPhoto),
                licence: link(credits.licenceLink, sites.ccBySa),
            }),
            hmdq: styledMessage(credits.hmdq, { hmdq }),
        },
    }
}
