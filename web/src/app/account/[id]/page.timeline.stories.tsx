import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {identitySet, identityTimeline, SUBJECT, timelineVerdicts} from '../../../../../mock/fixtures/accounts.js'
import {account, chainInfo, hashOf, HEAD} from '../../../../../mock/fixtures.js'
import {expectFits, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, activePage, pagerHrefs, named} from './page.stories.helpers'

export default {title: 'Pages/Account/Identity | Timeline', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

const timelineWithFallbacks = () => [
    ...identityTimeline().map(e => {
        if (e.method !== 'SubIdentitiesSet') return e
        const call = e.call as unknown as {method: string; args: {subs: unknown[]}}
        return {...e, call: {...call, args: {subs: [...call.args.subs, [account(303), {__kind: 'None'}]]}}}
    }),
    identitySet(HEAD - 12_000),
    {...identitySet(HEAD - 16_000), call: null},
]

const stepAt = (panel: HTMLElement, index: number) => panel.querySelectorAll<HTMLLIElement>('ol > li')[index]

export const EmptyPastLastPage: StoryObj = {
    ...story({account: named(), timeline: [], counts: {timeline: 41}}, {tab: 'timeline', page: '4'}),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Identity')
        expect(within(panel).getByText('None')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...story({account: named(), timeline: [identitySet(HEAD - 10_000)]}, {tab: 'timeline'}),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Identity')
        expect(panel.querySelectorAll('ol > li')).toHaveLength(1)
        expect(within(panel).getByText('IdentitySet')).toBeVisible()
        expect(within(panel).getByText('Aurora Labs')).toBeVisible()
        expect(activePage(canvasElement)).toBe('1')
    },
}

export const Many: StoryObj = {
    ...story(
        {
            account: named(),
            timeline: timelineWithFallbacks(),
            verdicts: timelineVerdicts(),
            counts: {timeline: 41},
        },
        {tab: 'timeline'},
    ),
    play: async ({canvas, canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Identity')
        expect(panel.querySelectorAll('ol > li')).toHaveLength(20)

        // SubIdentitiesSet (index 2) lists raw name, hashed data and Data None
        const subsItem = stepAt(panel, 2)
        expect(within(subsItem).getByText('payouts')).toBeVisible()
        expect(within(subsItem).getByText(`BlakeTwo256 ${shortHash(hashOf('sub', 1))}`)).toBeVisible()
        expect(within(subsItem).getByText('—')).toBeVisible()

        // unsigned UsernameSet (index 8) decodes hex username and omits extrinsic link
        const usernameItem = stepAt(panel, 8)
        expect(within(usernameItem).getByText('aurora.numen')).toBeVisible()
        expect(usernameItem.querySelectorAll('[data-slot=step-link]')).toHaveLength(2)

        // longest event name wraps cleanly inside its card
        expectFits(canvas.getByText('DanglingUsernameRemoved'))

        // cleared in the same block (index 11): JudgementGiven with verdict.kind === null shows no badge
        const clearedVerdict = stepAt(panel, 11)
        expect(within(clearedVerdict).queryByText('Judgement')).toBeNull()

        // KnownGood with fee and active registrar account (index 12)
        const paidVerdict = stepAt(panel, 12)
        expect(within(paidVerdict).getByText('KnownGood')).toHaveAttribute('data-variant', 'pos')
        expect(within(paidVerdict).getByText('12.5 NUMN')).toBeVisible()
        expect(within(paidVerdict).getByText('Orbit Labs')).toBeVisible()

        // retired registrar 3 shows Retired badge (index 13)
        expect(within(stepAt(panel, 13)).getByText('Retired')).toBeVisible()

        // bare IdentitySet with no call and only who=self renders no detail list (index 19)
        expect(stepAt(panel, 19).querySelector('dl')).toBeNull()

        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=timeline&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=timeline&page=3&size=20`)
    },
}
