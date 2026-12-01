import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {tokenTransferCases, tokenTransferPoisoning, tokenTransferSources} from '../../../../../mock/fixtures/accounts.js'
import {token, tokenTransfer, WTMR} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit, poisonedRows} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {BUSY, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Transfers | Tokens', ...pageMeta(BlockPage)}

const H = BUSY.block.height
const TOKENS = [WTMR, token(0), token(1), token(4)]
const CROWD = Array.from({length: 45}, (_, i) => tokenTransfer(TOKENS[i % TOKENS.length], H, i))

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

export const Many = detail(BUSY, {tab: 'tokens', tokenTransfers: CROWD})

export const ManyPage2 = detail(BUSY, {tab: 'tokens', page: 2, tokenTransfers: CROWD})

export const ManyLastPage = detail(BUSY, {tab: 'tokens', page: Number(lastPage(CROWD.length)), tokenTransfers: CROWD})

export const EdgeCases = detail(BUSY, {
    tab: 'tokens',
    tokenTransfers: tokenTransferCases(H).map(t => ({...t, block: {height: H}})),
})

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
