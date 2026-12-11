import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {RECEIPT_TOKEN_TIP} from '@/lib/evmLabels'
import {shortHash} from '@/lib/format'
import {NUMN, pair, token} from '../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {list} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Tokens/LP', ...pageMeta(TokensPage)}

// what each row's pair badge reads, null for a token that pools nothing
const badges = (root: HTMLElement) => [...root.querySelectorAll('tbody tr')].map(row => row.querySelector('[data-variant]')?.textContent ?? null)
const linked = (root: HTMLElement) => [...root.querySelectorAll('tbody a[href^="/token/"]')].map(link => link.getAttribute('href'))
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

const TEST = token(2).id
const NDEX = token(3).id
const FIRST_PAIR = pair(10, NUMN, {address: TEST, symbol: 'TEST', decimals: 18})

export const Empty: StoryObj = {
    ...list([], 5, 0, 'lp'),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No tokens seen yet.')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...list([FIRST_PAIR], 5, 1, 'lp'),
    play: async ({canvasElement}) => {
        expect(linked(canvasElement)).toEqual([`/token/${FIRST_PAIR.id}`])
        expect(columnTexts(canvasElement, 'Contract')).toEqual([`SC ${shortHash(FIRST_PAIR.id)}`])
        expect(badges(canvasElement)).toEqual(['LP NUMN/TEST'])
    },
}

export const Many: StoryObj = {
    ...list(
        Array.from({length: 20}, (_, i) => {
            const counter = token(i)
            return pair(10 + i, NUMN, {address: counter.id, symbol: counter.symbol, decimals: counter.decimals})
        }),
        38,
        25,
        'lp'
    ),
    play: async ({canvas, canvasElement}) => {
        expect(linked(canvasElement)).toHaveLength(20)
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'lp'})
        expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

// a pair names the two tokens it pools in the order it keeps them, and either
// side answering no symbol falls back to its shortened address
export const PairBadges: StoryObj = {
    ...list(
        [
            FIRST_PAIR,
            pair(11, {address: NDEX, symbol: 'NDEX', decimals: 18}, {address: TEST, symbol: 'TEST', decimals: 18}),
            pair(12, NUMN, {address: NDEX, symbol: null, decimals: 18}),
            pair(13, {address: TEST, symbol: null, decimals: 18}, NUMN),
            pair(14, {address: TEST, symbol: null, decimals: 18}, {address: NDEX, symbol: null, decimals: 18}),
        ],
        5,
        5,
        'lp'
    ),
    play: async ({canvasElement, userEvent}) => {
        expect(badges(canvasElement)).toEqual([
            'LP NUMN/TEST',
            'LP NDEX/TEST',
            `LP NUMN/${shortHash(NDEX)}`,
            `LP ${shortHash(TEST)}/NUMN`,
            `LP ${shortHash(TEST)}/${shortHash(NDEX)}`,
        ])
        const firstBadge = canvasElement.querySelector<HTMLElement>('tbody tr [data-variant]')!
        await userEvent.hover(firstBadge)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(RECEIPT_TOKEN_TIP)
        await userEvent.unhover(firstBadge)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}
