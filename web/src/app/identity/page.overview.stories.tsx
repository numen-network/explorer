import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD, person} from '../../../../mock/fixtures.js'
import {tileText} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import IdentityPage from './page'
import {EVERY_VERDICT, MANY, WITH_SUBS, identities, registered, request} from './page.stories.helpers'

export default {title: 'Pages/Identity/Overview', ...pageMeta(IdentityPage)}

export const IdentitiesEveryVerdict: StoryObj = {
    ...identities(EVERY_VERDICT),
    play: async ({canvasElement}) => expect(tileText(canvasElement, 'Direct identities')).toEqual(['Direct identities', '11', 'Sub identities', '0', '3 · verified5 · unverified3 · flagged']),
}

export const IdentitiesWithSubs: StoryObj = {
    ...identities(WITH_SUBS),
    play: async ({canvasElement}) => expect(tileText(canvasElement, 'Direct identities')).toEqual(['Direct identities', '4', 'Sub identities', '104', '4 · verified0 · unverified0 · flagged']),
}

export const IdentitiesExtremeCounts = identities(MANY, {counts: {direct: 2_147_483_647, good: 1_234_567_890, bad: 98_765_432, both: 1_234_567, subs: 1_000_000}})

export const RegistrarsAndPending: StoryObj = {
    ...identities(EVERY_VERDICT, {
        pending: [
            request(registered(40, 'Liquidity'), {index: 0, account: person(0)}, HEAD - 26_000),
            request(registered(41, 'Orbit Labs'), {index: 1, account: person(1)}, HEAD - 12_000),
        ],
    }),
    play: async ({canvasElement}) => {
        const text = tileText(canvasElement, 'Registrars')
        expect(text.slice(0, 4).map(s => s.trim())).toEqual(['Registrars', '2', 'Pending requests', '2'])
        const link = within(canvasElement).getByRole('link', {name: /Pending requests/})
        expect(link).toHaveAttribute('href', '/identity?tab=pending')
    },
}
