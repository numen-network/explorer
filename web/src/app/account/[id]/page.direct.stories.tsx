import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {accountTransfers, subUnder} from '../../../../../mock/fixtures/accounts.js'
import {identity, PEOPLE} from '../../../../../mock/fixtures.js'
import {tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, story, rowValue, AURORA, named} from './page.stories.helpers'

export default {title: 'Pages/Account/Identity | Direct', ...pageMeta(AccountPage), decorators: [wellKnown]}

export const WithoutDisplay: StoryObj = {
    ...story({account: named(identity(null, AURORA)), transfers: accountTransfers(3)}, {tab: 'direct'}),
    play: async ({canvasElement}) => expect(rowValue(canvasElement, 'Display')).toBe('—'),
}

export const SubWithOwnRegistration: StoryObj = {
    ...story({account: named({...identity('Aurora Payouts'), ...subUnder(PEOPLE[0], 'payouts')}), transfers: accountTransfers(3)}, {tab: 'direct'}),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Identity')
        const [direct, sub] = [...panel.querySelectorAll<HTMLElement>('[data-slot=card]')]
        expect(direct).toBeDefined()
        expect(sub).toBeDefined()
        expect(within(panel).queryByText('No direct identity')).toBeNull()
        expect(rowValue(direct, 'Display')).toBe('Aurora Payouts')
        expect(rowValue(sub, 'Display')).toBe('Polaris Guild/payouts')
        expect(rowValue(sub, 'Sub of')).toBe('Polaris Guild')
    },
}
