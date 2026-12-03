import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {numn, PEOPLE} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import AccountsPage from './page'
import {balanceRow, balanceStory, dayWindowStory, feeDay, lockedRow, lockedStory, transferDay, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Accounts/Tabs', ...pageMeta(AccountsPage), decorators: [wellKnown]}

const expectTabs =
    (active: string): StoryObj['play'] =>
    async ({canvas}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Accounts'}))
        const expected = ['Balance', 'Locked', 'Sent', 'Received', 'Fees']
        await expect(nav.getAllByRole('link')).toHaveLength(expected.length)
        for (const label of expected) await expect(nav.getByRole('link', {name: label})).toBeVisible()
        await expect(nav.getByRole('link', {current: 'page'})).toHaveAccessibleName(active)
    }

export const EveryTab: StoryObj = {
    ...balanceStory([balanceRow(PEOPLE[0], numn(2_400_000), 0)]),
    play: expectTabs('Balance'),
}

export const LockedOpen: StoryObj = {
    ...lockedStory([lockedRow(PEOPLE[0], {locked: numn(2_124_000)})]),
    play: expectTabs('Locked'),
}

export const SentOpen: StoryObj = {
    ...dayWindowStory([transferDay(PEOPLE[0], '2026-11-20', {outVol: numn(50_000), outCnt: 4})], {tab: 'sent'}),
    play: expectTabs('Sent'),
}

export const ReceivedOpen: StoryObj = {
    ...dayWindowStory([transferDay(PEOPLE[0], '2026-11-20', {inVol: numn(50_000), inCnt: 4})], {tab: 'received'}),
    play: expectTabs('Received'),
}

export const FeesOpen: StoryObj = {
    ...dayWindowStory([feeDay(PEOPLE[0], '2026-11-20', {treasury: numn(8), miner: numn(2)})], {tab: 'fees'}),
    play: expectTabs('Fees'),
}
