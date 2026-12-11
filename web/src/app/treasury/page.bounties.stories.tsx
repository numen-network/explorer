import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import data from '../../../../mock/data.js'
import {bounty, BOUNTY_STATUSES, counted, listed} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import TreasuryPage from './page'

export default {title: 'Pages/Treasury/Bounties', ...pageMeta(TreasuryPage)}

const list = (rows: object[], page = '1') =>
    pageStory({...data, bounties: listed(rows), bountiesConnection: counted(rows)}, {searchParams: {tab: 'bounties', page}})

const LONG_DESCRIPTION = 'Maintain the community archive node, the snapshot mirror and the public RPC endpoint for twelve months'

const EVERY_CASE_TRAITS: Record<string, object> = {
    Proposed: {description: null, referendum: null},
    Active: {description: LONG_DESCRIPTION},
    BountyClaimed: {value: '987654321098765432109876543210'},
    BountyRejected: {value: '0'},
}

const many = Array.from({length: 120}, (_, i) => bounty(119 - i, BOUNTY_STATUSES[i % BOUNTY_STATUSES.length]))

export const Empty: StoryObj = {
    ...list([]),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No bounties yet.')).toBeInTheDocument()
    }),
}

export const One: StoryObj = {
    ...list([bounty(0, 'Active')]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Active'])
    }),
}

export const EveryCase: StoryObj = {
    ...list(BOUNTY_STATUSES.map((status, i) => bounty(BOUNTY_STATUSES.length - 1 - i, status, EVERY_CASE_TRAITS[status]))),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(columnTexts(canvasElement, 'Status')).toEqual([
            'Proposed',
            'Approved',
            'Approved with curator',
            'Funded',
            'Curator proposed',
            'Active',
            'Pending payout',
            'Bounty claimed',
            'Bounty rejected',
            'Bounty cancelled',
        ])
        const titles = columnTexts(canvasElement, 'Bounty')
        expect(titles[0]).toBe('Bounty #9')
        expect(titles[5]).toBe(LONG_DESCRIPTION)
        expect(canvas.getByRole('link', {name: 'Bounty #9'})).toHaveAttribute('href', '/bounty/9')
        expect(columnTexts(canvasElement, 'Curator')).toEqual([
            '—',
            '—',
            'Polaris Guild',
            '—',
            'Polaris Guild/payouts',
            'Longest display a chain can hold',
            'Muddy Waters',
            'Nova Fund',
            '—',
            '—',
        ])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual(['—', '#208', '#207', '#206', '#205', '#204', '#203', '#202', '#201', '#200'])
        expect(canvas.getByRole('link', {name: '#208'})).toHaveAttribute('href', '/referendum/208')
        const values = columnTexts(canvasElement, 'Value')
        expect(values[7]).toBe('987,654,321,098.76543210987654321 NUMN')
        expect(values[8]).toBe('0 NUMN')
    }),
}

export const Many: StoryObj = {
    ...list(many),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/treasury?tab=bounties&page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...list(many, lastPage(many.length)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^6$/)
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}
