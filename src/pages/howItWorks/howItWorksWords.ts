/** The How it works page's sentences that put a name in bold, as code or as a link, cut around it. */

import { bold, code, link, linkTo, naming, styledMessage, withLead, type StyledMessage } from '../../components/styledMessage.ts'
import type { Messages } from '../../i18n/messages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { withdrawCommand } from '../../lib/issueForm.ts'
import type { Tool } from '../../lib/submission.ts'
import { githubSignupUrl, namingWithSite, toolSites } from '../externalSites.ts'

type HowItWorksMessages = Messages['howItWorks']

/** The sites the page links to, by what they are. */
const sites = {
    hmdq: 'https://github.com/risa2000/hmdq',
    ...toolSites,
    githubSignup: githubSignupUrl,
    cockpitPhoto: 'https://commons.wikimedia.org/wiki/File:Eesti_Lennundusmuuseum._H%C3%A4vitaja_F-4C_Phantom_II_kabiin.jpg',
    carModel: 'https://vinish.dev/free-3d-models/premium-track-racers',
    ccBySa: 'https://creativecommons.org/licenses/by-sa/4.0/',
    ccBy: 'https://creativecommons.org/licenses/by/4.0/',
} as const

export interface HowItWorksWords {
    readonly why: Readonly<Record<'ceiling' | 'tools' | 'faces', StyledMessage>>
    readonly oneTool: Readonly<Record<Tool, StyledMessage>>
    readonly oneToolWhy: StyledMessage
    readonly numbers: Readonly<Record<'horizontal' | 'vertical' | 'overlap' | 'eyeSize', StyledMessage>>
    readonly rendered: Readonly<Record<'atlas' | 'vrhp' | 'others', StyledMessage>>
    readonly publishingAccount: StyledMessage
    readonly credits: Readonly<Record<'vrhp' | 'wimfov' | 'cockpit' | 'car' | 'hmdq', StyledMessage>>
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
            atlas: naming(oneTool.atlas, 'atlas'),
            vrhp: namingWithSite(oneTool.vrhp, 'vrhp'),
            wimfov: namingWithSite(oneTool.wimfov, 'wimfov'),
            testhmd: namingWithSite(oneTool.testhmd, 'testhmd'),
        },
        oneToolWhy: styledMessage(oneTool.why, { more: link(oneTool.more, routeHref({ page: 'tools' }), { newTab: false }) }),
        numbers: {
            horizontal: withLead(numbers.horizontal, numbers.horizontalLead),
            vertical: withLead(numbers.vertical, numbers.verticalLead),
            overlap: withLead(numbers.overlap, numbers.overlapLead),
            eyeSize: withLead(numbers.eyeSize, numbers.eyeSizeLead),
        },
        rendered: {
            atlas: naming(rendered.atlas, 'atlas'),
            vrhp: naming(rendered.vrhp, 'vrhp'),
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
            car: styledMessage(credits.car, {
                model: link(credits.modelLink, sites.carModel),
                licence: link(credits.carLicenceLink, sites.ccBy),
            }),
            hmdq: styledMessage(credits.hmdq, { hmdq }),
        },
    }
}
