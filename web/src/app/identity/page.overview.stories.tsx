import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, tileText} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import IdentityPage from './page'
import {EVERY_VERDICT, MANY, identities, registered, request, withSubs} from './page.stories.helpers'

export default {title: 'Pages/Identity/Overview', ...pageMeta(IdentityPage)}

export const Empty: StoryObj = {
    ...identities([], {registrars: []}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Direct identities')).toEqual(['Direct identities', '0', 'Sub identities', '0', '0 · verified0 · unverified0 · flagged'])
        expect(tileText(canvasElement, 'Registrars').map(s => s!.trim())).toEqual(['Registrars', '0', 'Pending requests', '0', '0 · retired— · latest judgement'])
    }),
}

const POPULATED = EVERY_VERDICT.map((r, i) => (i === 3 ? withSubs(r, 'known-good', ['payouts', 'treasury desk', null]) : r))

export const PopulatedOverview: StoryObj = {
    ...identities(POPULATED, {
        pending: [
            request(registered(40, 'Liquidity'), {index: 0, account: person(0)}, HEAD - 26_000),
            request(registered(41, 'Orbit Labs'), {index: 1, account: person(1)}, HEAD - 12_000),
        ],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Direct identities')).toEqual(['Direct identities', '11', 'Sub identities', '3', '3 · verified5 · unverified3 · flagged'])
        const latest = HEAD - 3_000
        const latestLabel = `#${latest.toLocaleString('en-US')}`
        expect(tileText(canvasElement, 'Registrars').map(s => s!.trim())).toEqual(['Registrars', '2', 'Pending requests', '2', `1 · retired${latestLabel} · latest judgement`])
        expect(within(canvasElement).getByRole('link', {name: /Pending requests/})).toHaveAttribute('href', '/identity?tab=pending')
        expect(within(canvasElement).getByRole('link', {name: latestLabel})).toHaveAttribute('href', `/block/${latest}`)
    }),
}

export const IdentitiesExtremeCounts: StoryObj = {
    ...identities(MANY, {
        counts: {direct: 2_147_483_647, good: 1_234_567_890, bad: 98_765_432, both: 1_234_567, subs: 1_000_000},
        registrarCounts: {total: 12_345, retired: 1_234},
        pendingCount: 987_654,
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Direct identities')).toEqual([
            'Direct identities',
            '2,147,483,647',
            'Sub identities',
            '1,000,000',
            '1,233,333,323 · verified815,384,892 · unverified98,765,432 · flagged',
        ])
        const latest = HEAD - 3_000
        const latestLabel = `#${latest.toLocaleString('en-US')}`
        expect(tileText(canvasElement, 'Registrars').map(s => s!.trim())).toEqual([
            'Registrars',
            '11,111',
            'Pending requests',
            '987,654',
            `1,234 · retired${latestLabel} · latest judgement`,
        ])
    }),
}
