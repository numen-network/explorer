import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {spend} from '../../../mock/fixtures/governance.js'
import {fmtInt} from '@/lib/format'
import {expectNamedNavs} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {genesisOnly, home, many} from './page.stories.helpers'

export default {title: 'Pages/Home/Tabs', ...pageMeta(Home)}

const scene = home({...many, spends: [spend(0, 'Paid'), spend(1, 'Awarded')], windows: {...many.windows, evm: [3_629, 71, 1_448]}})
const strip = (root: HTMLElement, name = 'Governance') => within(within(root).getByRole('navigation', {name}))

// Transfers and Referenda open first, each tab counting every row the index holds
export const EveryTab: StoryObj = {
    ...pageStory(scene),
    play: async ({canvasElement}) => {
        expectNamedNavs(canvasElement)
        const chart = strip(canvasElement, 'Home chart')
        expect(chart.getAllByRole('link').map(a => a.textContent)).toEqual(['Daily transactions', 'Uniswap'])
        expect(chart.getByRole('link', {name: 'Daily transactions'})).toHaveAttribute('aria-current', 'page')
        expect(chart.getByRole('link', {name: 'Uniswap'})).toHaveAttribute('href', '/?chart=uniswap')
        const activity = strip(canvasElement, 'Activity')
        expect(activity.getAllByRole('link').map(a => a.textContent)).toEqual([`Transfers${fmtInt(many.days.at(-1)!.cumTransfers)}`, 'EVM txs3,629'])
        expect(activity.getByRole('link', {name: /^Transfers/})).toHaveAttribute('aria-current', 'page')
        expect(activity.getByRole('link', {name: /^EVM txs/})).toHaveAttribute('href', '/?activity=evm')
        const gov = strip(canvasElement)
        expect(gov.getAllByRole('link').map(a => a.textContent)).toEqual(['Referenda5', 'Spends2'])
        expect(gov.getByRole('link', {name: /^Referenda/})).toHaveAttribute('aria-current', 'page')
        expect(gov.getByRole('link', {name: /^Spends/})).toHaveAttribute('href', '/?tab=spends')
    },
}

export const Empty: StoryObj = {
    ...pageStory(home(genesisOnly)),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Activity').getAllByRole('link').map(a => a.textContent)).toEqual(['Transfers0', 'EVM txs0'])
        expect(strip(canvasElement).getAllByRole('link').map(a => a.textContent)).toEqual(['Referenda0', 'Spends0'])
    },
}

export const SpendsOpen: StoryObj = {
    ...pageStory(scene, {searchParams: {tab: 'spends'}}),
    play: async ({canvasElement}) => {
        const gov = strip(canvasElement)
        expect(gov.getByRole('link', {name: /^Spends/})).toHaveAttribute('aria-current', 'page')
        expect(gov.getByRole('link', {name: /^Referenda/})).toHaveAttribute('href', '/')
        const activity = strip(canvasElement, 'Activity')
        expect(activity.getByRole('link', {name: /^Transfers/})).toHaveAttribute('aria-current', 'page')
        expect(activity.getByRole('link', {name: /^EVM txs/})).toHaveAttribute('href', '/?tab=spends&activity=evm')
    },
}

export const EvmOpen: StoryObj = {
    ...pageStory(scene, {searchParams: {activity: 'evm'}}),
    play: async ({canvasElement}) => {
        const activity = strip(canvasElement, 'Activity')
        expect(activity.getByRole('link', {name: /^EVM txs/})).toHaveAttribute('aria-current', 'page')
        expect(activity.getByRole('link', {name: /^Transfers/})).toHaveAttribute('href', '/')
        const gov = strip(canvasElement)
        expect(gov.getByRole('link', {name: /^Referenda/})).toHaveAttribute('aria-current', 'page')
        expect(gov.getByRole('link', {name: /^Spends/})).toHaveAttribute('href', '/?tab=spends&activity=evm')
    },
}

// switching one strip keeps the tab the other strip has open
export const BothOpen: StoryObj = {
    ...pageStory(scene, {searchParams: {tab: 'spends', activity: 'evm'}}),
    play: async ({canvasElement}) => {
        const gov = strip(canvasElement)
        expect(gov.getByRole('link', {name: /^Spends/})).toHaveAttribute('aria-current', 'page')
        expect(gov.getByRole('link', {name: /^Referenda/})).toHaveAttribute('href', '/?activity=evm')
        const activity = strip(canvasElement, 'Activity')
        expect(activity.getByRole('link', {name: /^EVM txs/})).toHaveAttribute('aria-current', 'page')
        expect(activity.getByRole('link', {name: /^Transfers/})).toHaveAttribute('href', '/?tab=spends')
        const chart = strip(canvasElement, 'Home chart')
        expect(chart.getByRole('link', {name: 'Uniswap'})).toHaveAttribute('href', '/?chart=uniswap&tab=spends&activity=evm')
    },
}

export const UnknownParams: StoryObj = {
    ...pageStory(scene, {searchParams: {chart: 'bogus', tab: 'bogus', activity: 'bogus'}}),
    play: async ({canvasElement}) => {
        const chart = strip(canvasElement, 'Home chart')
        expect(chart.getByRole('link', {name: 'Daily transactions'})).toHaveAttribute('aria-current', 'page')
        expect(chart.getByRole('link', {name: 'Daily transactions'})).toHaveAttribute('href', '/')
        expect(chart.getByRole('link', {name: 'Uniswap'})).toHaveAttribute('href', '/?chart=uniswap')
        const activity = strip(canvasElement, 'Activity')
        expect(activity.getByRole('link', {name: /^Transfers/})).toHaveAttribute('aria-current', 'page')
        expect(activity.getByRole('link', {name: /^Transfers/})).toHaveAttribute('href', '/')
        expect(activity.getByRole('link', {name: /^EVM txs/})).toHaveAttribute('href', '/?activity=evm')
        const gov = strip(canvasElement)
        expect(gov.getByRole('link', {name: /^Referenda/})).toHaveAttribute('aria-current', 'page')
        expect(gov.getByRole('link', {name: /^Referenda/})).toHaveAttribute('href', '/')
        expect(gov.getByRole('link', {name: /^Spends/})).toHaveAttribute('href', '/?tab=spends')
    },
}
