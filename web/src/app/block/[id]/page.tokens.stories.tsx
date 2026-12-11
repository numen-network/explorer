import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {tokenTransferCases, tokenTransferPoisoning, tokenTransferSources} from '../../../../../mock/fixtures/accounts.js'
import {token, tokenTransfer, WTMR} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectPagersFit, poisonedRows, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {BUSY, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Transfers | ERC20', ...pageMeta(BlockPage)}

const H = BUSY.block.height
const TOKENS = [WTMR, token(0), token(1), token(4)]
const CROWD = Array.from({length: 45}, (_, i) => tokenTransfer(TOKENS[i % TOKENS.length], H, i))
const EDGE_ROWS = tokenTransferCases(H).map(t => ({...t, block: {height: H}}))
const LABELED_TO = EDGE_ROWS[0].to
const CONTRACT_FROM = EDGE_ROWS[1].from

export const One: StoryObj = {
    ...detail(BUSY, {tab: 'tokens'}),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const headers = within(table).getAllByRole('columnheader').map(h => h.textContent)
        expect(headers).toEqual(['Transaction', 'From', 'To', 'Token', 'Amount'])
        expect(columnTexts(table, 'Token')).toEqual(['wWTMR'])
        expectPagersFit(canvasElement)
    },
}

export const Many: StoryObj = {
    ...detail(BUSY, {tab: 'tokens', tokenTransfers: CROWD}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(columnTexts(table, 'Token')).toHaveLength(20)
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const ManyPage2: StoryObj = {
    ...detail(BUSY, {tab: 'tokens', page: 2, tokenTransfers: CROWD}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(columnTexts(table, 'Token')).toHaveLength(20)
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const ManyLastPage: StoryObj = {
    ...detail(BUSY, {tab: 'tokens', page: Number(lastPage(CROWD.length)), tokenTransfers: CROWD}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(columnTexts(table, 'Token')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(BUSY, {tab: 'tokens', page: 99, tokenTransfers: CROWD}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transfers')
        const scope = within(panel)
        await expect(scope.getByText('No transfers yet.')).toBeVisible()
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const EdgeCases: StoryObj = {
    ...detail(BUSY, {
        tab: 'tokens',
        tokenTransfers: EDGE_ROWS,
        tokens: [token(0, {id: LABELED_TO})],
        evmAddresses: [{id: CONTRACT_FROM}],
    }),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(columnTexts(table, 'Token')).toEqual([shortHash(EDGE_ROWS[0].token.id), 'LONGNAME'])
        expect(columnTexts(table, 'Amount')).toEqual(['42', '340,282,366,920,938,463,463.374607431768211455'])
        await expect(within(table).getByRole('link', {name: 'oUSD'})).toHaveAttribute('href', `/address/${LABELED_TO}`)
        await expect(within(table).getByText('SC')).toBeVisible()
    }),
}

// a transfer with neither an Ethereum transaction nor an extrinsic prints no self-link to this block
export const Sources: StoryObj = {
    ...detail(BUSY, {
        tab: 'tokens',
        tokenTransfers: tokenTransferSources(H).map(t => ({...t, block: {height: H}})),
    }),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        const cells = [...table.querySelectorAll('tbody tr')].map(tr => tr.firstElementChild!)
        expect(cells.map(td => td.querySelector('a')?.getAttribute('href')?.split('/')[1] ?? td.textContent)).toEqual(['tx', 'extrinsic', '—'])
    },
}

export const Poisoning: StoryObj = {
    ...detail(BUSY, {
        tab: 'tokens',
        tokenTransfers: [
            ...tokenTransferPoisoning(H).map(t => ({...t, block: {height: H}})),
            {...tokenTransferSources(H)[2], block: {height: H}, amount: '0', thirdParty: true},
        ],
    }),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Transaction'}).closest('table')!
        expect(poisonedRows([...table.querySelectorAll('tbody tr')])).toEqual([false, true, true, false, false, true])
        expect(canvas.getAllByRole('img', {name: 'Suspected address poisoning'})).toHaveLength(3)
    },
}
