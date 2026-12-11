import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {expectTimesFit} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {expectActivityFit, far, firstBlock, genesisOnly, home, listCard, listRows, many, viewAll} from './page.stories.helpers'

export default {title: 'Pages/Home/Transfers', ...pageMeta(Home)}

export const Empty: StoryObj = {
    ...pageStory(home(genesisOnly)),
    play: async ({canvasElement}) => expect(within(listCard(canvasElement, 'Activity')).getByText('No transfers yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...pageStory(home(firstBlock)),
    play: async ({canvasElement}) => expect(listRows(canvasElement, 'Activity').map(row => within(row).getByText(/ NUMN$/).textContent)).toEqual(['17 NUMN']),
}

export const Many: StoryObj = {
    ...pageStory(home(many)),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Activity')
        expect(rows).toHaveLength(5)
        expect(viewAll(canvasElement, 'Activity')).toHaveAttribute('href', '/transfers')
        expect(within(rows[0]).getByRole('link', {name: '1000000-2'})).toHaveAttribute('href', '/extrinsic/1000000-2')
        expect(rows[0].querySelector('[data-variant="primary"]')).toHaveTextContent('transfer_keep_alive')
        expect(rows[1].querySelector('a[href^="/extrinsic/"]')).toBeNull()
        expect(rows[1].querySelector('[data-variant]')).toBeNull()
        expect(within(rows[1]).getAllByText('—')).toHaveLength(2)
        expect(within(rows[2]).getByRole('link', {name: '999991-4'})).toHaveAttribute('href', '/extrinsic/999991-4')
        expect(rows[2].querySelector('[data-variant="primary"]')).toHaveTextContent('transfer_allow_death')
        expectActivityFit(canvasElement)
        expectTimesFit(listCard(canvasElement, 'Activity'))
    },
}

// the largest amounts a row carries, between the accounts with the longest names
export const Extremes: StoryObj = {...pageStory(home(far)), play: async ({canvasElement}) => expectActivityFit(canvasElement)}
