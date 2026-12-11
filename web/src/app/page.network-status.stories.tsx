import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {HEAD} from '../../../mock/fixtures.js'
import {DAILY, chainDays} from '../../../mock/fixtures/home.js'
import {expectFits} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {far, genesisOnly, home, minedUpTo, many} from './page.stories.helpers'

export default {title: 'Pages/Home/Network status', ...pageMeta(Home)}

const card = (root: HTMLElement) => within(root).getByRole('heading', {name: 'Network status'}).closest<HTMLElement>('[data-slot=card]')!
const row = (root: HTMLElement, label: string) => within(card(root)).getByText(label, {selector: 'dt'}).nextElementSibling!

// only genesis is indexed, with no timestamp and no validator row, in the
// genesis session
export const GenesisOnly: StoryObj = {
    ...pageStory(home(genesisOnly)),
    play: async ({canvasElement}) => {
        await expect(row(canvasElement, 'Latest block')).toHaveTextContent(/^0$/)
        await expect(row(canvasElement, 'Avg block time')).toHaveTextContent(/^—$/)
        await expect(row(canvasElement, 'Session')).toHaveTextContent(/^#0$/)
    },
}

// ten blocks behind stays within BEHIND_BLOCKS, so the card still reads Operational
export const Operational: StoryObj = {
    ...pageStory(home({...many, best: HEAD + 10})),
    play: async ({canvasElement}) => {
        const status = within(card(canvasElement))
        await expect(status.getByText('Operational')).toBeVisible()
        await expect(status.queryByText('Indexing')).toBeNull()
        await expect(status.queryByText('Catching up')).toBeNull()
        await expect(row(canvasElement, 'Latest block')).toHaveTextContent(/^1,000,000$/)
        await expect(row(canvasElement, 'Finalized')).toHaveTextContent(/^999,998$/)
    },
}

// eleven blocks behind crosses BEHIND_BLOCKS, so catch-up opens and every other figure still counts from the indexed head
export const Indexing: StoryObj = {
    ...pageStory(home({head: 30_955, best: 30_966, finalized: 30_953, days: chainDays(30_955), objects: minedUpTo(30_955, 5, 30_953)})),
    play: async ({canvasElement}) => {
        const status = within(card(canvasElement))
        await expect(status.getByText('Indexing')).toBeVisible()
        await expect(status.getByText('Catching up').nextElementSibling).toHaveTextContent(/^30,955 \/ 30,966$/)
        await expect(row(canvasElement, 'Latest block')).toHaveTextContent(/^30,955$/)
        await expect(row(canvasElement, 'Latest block').querySelector('a')).toHaveAttribute('href', '/block/30955')
        await expect(row(canvasElement, 'Finalized')).toHaveTextContent(/^30,953$/)
        await expect(row(canvasElement, 'Session')).toHaveTextContent(/^#515$/)
        await expect(status.getByText('Block 56 / 60')).toBeVisible()
    },
}

// a single block in the current UTC day leaves no interval to average
const oneBlockDays = [...DAILY.slice(0, -1), {...DAILY.at(-1)!, blocks: 1, tsLast: DAILY.at(-1)!.tsFirst}]

export const OneBlockToday: StoryObj = {
    ...pageStory(home({...many, days: oneBlockDays})),
    play: async ({canvasElement}) => expect(row(canvasElement, 'Avg block time')).toHaveTextContent(/^—$/),
}

// the day's thousand and one blocks came 9.96s apart, which reads cut at the tenth
const pacedDays = [...DAILY.slice(0, -1), {...DAILY.at(-1)!, blocks: 1_001, tsLast: new Date(Date.parse(DAILY.at(-1)!.tsFirst) + 9_960_000).toISOString()}]

export const BlockTimeTruncated: StoryObj = {
    ...pageStory(home({...many, days: pacedDays})),
    play: async ({canvasElement}) => expect(row(canvasElement, 'Avg block time')).toHaveTextContent(/^9\.9s$/),
}

// the widest figures the card takes, a nine digit head, a thousand validators and a session of 14,400 blocks
export const Extremes: StoryObj = {
    ...pageStory(home(far)),
    play: async ({canvasElement}) => {
        expectFits(card(canvasElement), ...card(canvasElement).querySelectorAll('dl > div'))
        await expect(row(canvasElement, 'Latest block')).toHaveTextContent(/^987,654,321$/)
        await expect(row(canvasElement, 'Validators')).toHaveTextContent(/^1,000$/)
        await expect(within(card(canvasElement)).getByText('Block 1,522 / 14,400')).toBeVisible()
    },
}

// before any session row is indexed, Session falls back to a dash
export const NoSession: StoryObj = {
    ...pageStory({...home(many), sessions: []}),
    play: async ({canvasElement}) => {
        await expect(row(canvasElement, 'Session')).toHaveTextContent(/^—$/)
        expectFits(card(canvasElement), ...card(canvasElement).querySelectorAll('dl > div'))
    },
}
