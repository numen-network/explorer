import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {numn} from '../../../../mock/fixtures.js'
import {pageMeta} from '../../../.storybook/page'
import ContractsPage from './page'
import {callerDays, contractDay, contractListRow, contractsListStory, HYPERLANE_BRIDGE, wellKnown, windowStory} from './page.stories.helpers'

export default {title: 'Pages/Contracts/Tabs', ...pageMeta(ContractsPage), decorators: [wellKnown]}

const SAMPLE_ROWS = [contractListRow(HYPERLANE_BRIDGE, {calls: 12})]
const SAMPLE_DAYS = [contractDay(HYPERLANE_BRIDGE, '2026-11-20', {calls: 12, callers: 3, gasUsed: '650000', fees: numn(2.4)})]
const SAMPLE_CALLERS = callerDays(HYPERLANE_BRIDGE, '2026-11-20', [1, 2, 3])

const expectTabs =
    (activeHref: string, activeName: string | RegExp): StoryObj['play'] =>
    async ({canvas}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Contracts'}))
        const links = nav.getAllByRole('link')
        expect(links.map(a => [a.getAttribute('href'), a.querySelector('[data-slot=badge]')?.textContent ?? null, a.getAttribute('aria-current')])).toEqual([
            ['/contracts', '1', activeHref === '/contracts' ? 'page' : null],
            ['/contracts?tab=calls', null, activeHref === '/contracts?tab=calls' ? 'page' : null],
            ['/contracts?tab=callers', null, activeHref === '/contracts?tab=callers' ? 'page' : null],
            ['/contracts?tab=fees', null, activeHref === '/contracts?tab=fees' ? 'page' : null],
            ['/contracts?tab=gas', null, activeHref === '/contracts?tab=gas' ? 'page' : null],
        ])
        for (const label of [/^Contracts\s*1$/, 'Calls', 'Callers', 'Fees', 'Gas']) {
            await expect(nav.getByRole('link', {name: label})).toBeVisible()
        }
        await expect(nav.getByRole('link', {current: 'page'})).toHaveAccessibleName(activeName)
    }

export const EveryTab: StoryObj = {
    ...contractsListStory(SAMPLE_ROWS),
    play: expectTabs('/contracts', /^Contracts\s*1$/),
}

export const CallsOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'calls'}),
    play: expectTabs('/contracts?tab=calls', 'Calls'),
}

export const CallersOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'callers'}),
    play: expectTabs('/contracts?tab=callers', 'Callers'),
}

export const FeesOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'fees'}),
    play: expectTabs('/contracts?tab=fees', 'Fees'),
}

export const GasOpen: StoryObj = {
    ...windowStory(SAMPLE_DAYS, SAMPLE_CALLERS, {tab: 'gas'}),
    play: expectTabs('/contracts?tab=gas', 'Gas'),
}

export const UnknownTab: StoryObj = {
    ...contractsListStory(SAMPLE_ROWS, {searchParams: {tab: 'bogus'}}),
    play: expectTabs('/contracts', /^Contracts\s*1$/),
}
