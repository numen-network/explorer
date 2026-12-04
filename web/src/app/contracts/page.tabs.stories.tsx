import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {numn} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import ContractsPage from './page'
import {callerDays, contractDay, HYPERLANE_BRIDGE, wellKnown, windowStory} from './page.stories.helpers'

export default {title: 'Pages/Contracts/Tabs', ...pageMeta(ContractsPage), decorators: [wellKnown]}

const SAMPLE_DAYS = [contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 12, callers: 3, gasUsed: '650000', fees: numn(2.4)})]
const SAMPLE_CALLERS = callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3])

const expectTabs =
    (active: string): StoryObj['play'] =>
    async ({canvas}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Contracts'}))
        const expected = ['Calls', 'Callers', 'Fees', 'Gas']
        await expect(nav.getAllByRole('link')).toHaveLength(expected.length)
        for (const label of expected) await expect(nav.getByRole('link', {name: label})).toBeVisible()
        await expect(nav.getByRole('link', {current: 'page'})).toHaveAccessibleName(active)
    }

export const EveryTab: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS),
    play: expectTabs('Calls'),
}

export const CallersOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'callers'}),
    play: expectTabs('Callers'),
}

export const FeesOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'fees'}),
    play: expectTabs('Fees'),
}

export const GasOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'gas'}),
    play: expectTabs('Gas'),
}
