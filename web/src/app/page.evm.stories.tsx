import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {EXIT, evmAddress, evmTx, exit, token} from '../../../mock/fixtures/evm.js'
import {HEAD, numn} from '../../../mock/fixtures.js'
import {shortHash} from '@/lib/format'
import {expectTimesFit} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {NDEX, PAIR, SENDER, coin, expectActivityFit, far, firstBlock, genesisOnly, home, legs, listCard, listRows, many, native, reviveMany, timeAt, viewAll} from './page.stories.helpers'

export default {title: 'Pages/Home/EVM txs', ...pageMeta(Home)}

const open = {searchParams: {activity: 'evm'}}
const amounts = (root: HTMLElement) => listRows(root, 'Activity').map(row => row.querySelector('[data-slot=activity-amount]')!.textContent)

export const Empty: StoryObj = {
    ...pageStory(home(genesisOnly), open),
    play: async ({canvasElement}) => expect(within(listCard(canvasElement, 'Activity')).getByText('No EVM transactions yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...pageStory(home(firstBlock), open),
    play: async ({canvasElement}) => expect(amounts(canvasElement)).toEqual(['17 NUMN']),
}

// what the sender paid comes first, the rest of its legs behind a count, a deployment
// names the contract it created, and a tx that moved nothing shows the value it carried
export const Many: StoryObj = {
    ...pageStory(home(many), open),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Activity')
        expect(rows).toHaveLength(5)
        expect(viewAll(canvasElement, 'Activity')).toHaveAttribute('href', '/txs')
        expect(amounts(canvasElement)).toEqual(['≈29.01K NDEX+2', '66.35 NDEX-LP+2', '2,500 NUMN', '0 NUMN', '0 NUMN'])
        expect(rows[3]).toHaveTextContent(/To\s*create → 0x/)
        expect(rows.map(row => row.querySelector('[data-variant]')!.textContent)).toEqual(['OK', 'OK', 'OK', 'OK', 'Revert'])
        expectActivityFit(canvasElement)
        expectTimesFit(listCard(canvasElement, 'Activity'))
    },
}

// adding liquidity pays a token and the native coin and gets the pool's share token back
export const LegsHovered: StoryObj = {
    ...pageStory(home(many), open),
    play: async ({canvasElement, userEvent}) => {
        await userEvent.hover(within(listRows(canvasElement, 'Activity')[0]).getByText('+2'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Out≈29.01K NDEXOut1 NUMNIn166.66 NDEX-LP')
    },
}

const RAW_TOKEN = evmAddress(1099)
const movedEdges = [
    evmTx(HEAD - 1, 0, {from: SENDER, timestamp: timeAt(HEAD, HEAD - 1), ...legs(HEAD - 1, 0, [coin(NDEX, PAIR, 250)], [native(PAIR, SENDER, numn(4))])}),
    evmTx(HEAD - 3, 0, {
        from: SENDER,
        timestamp: timeAt(HEAD, HEAD - 3),
        ...legs(HEAD - 3, 0, [{from: SENDER, amount: '4200', token: {id: RAW_TOKEN, symbol: null, decimals: null}}]),
    }),
    evmTx(HEAD - 5, 0, {...exit(EXIT.outOfGas), value: numn(12.5), timestamp: timeAt(HEAD, HEAD - 5), ...legs(HEAD - 5, 0, [])}),
    evmTx(HEAD - 7, 0, {...exit(EXIT.notSupported), timestamp: timeAt(HEAD, HEAD - 7), ...legs(HEAD - 7, 0, [])}),
]

// inbound-only legs lead with In, untyped tokens fall back to base units and short hashes,
// and Frontier Error and Fatal exits show their variant names
export const MovedEdges: StoryObj = {
    ...pageStory(home({...many, evmTxs: movedEdges}), open),
    play: async ({canvasElement, userEvent}) => {
        const rows = listRows(canvasElement, 'Activity')
        expect(amounts(canvasElement)).toEqual(['250 NDEX+1', `4,200 ${shortHash(RAW_TOKEN)}`, '12.5 NUMN', '0 NUMN'])
        expect(rows.map(row => row.querySelector('[data-variant]')!.textContent)).toEqual(['OK', 'OK', 'Error', 'Fatal'])
        expectActivityFit(canvasElement)
        await userEvent.hover(within(rows[0]).getByText('+1'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('In250 NDEXIn4 NUMN')
    },
}

const KNOWN_TOKEN = token(0)
const DEPLOYED_CONTRACT = evmAddress(22)
const labeledEvm = [
    evmTx(HEAD - 1, 0, {from: SENDER, to: KNOWN_TOKEN.id, timestamp: timeAt(HEAD, HEAD - 1), ...legs(HEAD - 1, 0, [])}),
    evmTx(HEAD - 4, 0, {from: SENDER, to: null, contractAddress: DEPLOYED_CONTRACT, timestamp: timeAt(HEAD, HEAD - 4), ...legs(HEAD - 4, 0, [])}),
]

export const KnownLabels: StoryObj = {
    ...pageStory(home({...many, evmTxs: labeledEvm, tokens: [KNOWN_TOKEN], contracts: [KNOWN_TOKEN.id, DEPLOYED_CONTRACT]}), open),
    play: async ({canvasElement}) => {
        const [tokenRow, deployRow] = listRows(canvasElement, 'Activity')
        expect(within(tokenRow).getByRole('link', {name: 'oUSD'})).toHaveAttribute('href', `/address/${KNOWN_TOKEN.id}`)
        expect(within(tokenRow).getByText('SC')).toBeVisible()
        expect(within(deployRow).getByText('SC')).toBeVisible()
        expect(within(deployRow).getByRole('link', {name: shortHash(DEPLOYED_CONTRACT)})).toHaveAttribute('href', `/address/${DEPLOYED_CONTRACT}`)
        expect(deployRow).toHaveTextContent(/To\s*create → SC 0x/)
        expectActivityFit(canvasElement)
    },
}

// the largest amounts and the longest symbol a row carries, and an exit reason longer than OK
export const Extremes: StoryObj = {
    ...pageStory(home(far), open),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Activity')
        expectActivityFit(canvasElement)
        expect(amounts(canvasElement)).toEqual(['≈987.65M NDEX-LP-WRAPPED+1', '≈0 NUMN', '≈549.92M NUMN'])
        expect(rows.map(row => row.querySelector('[data-variant]')!.textContent)).toEqual(['OK', 'OK', 'Fatal'])
    },
}

// under revive the native leg leaves the sender's padded account, a failure reads Revert and a failed creation names no contract
export const UnderRevive: StoryObj = {
    ...pageStory(home(reviveMany), open),
    play: async ({canvasElement}) => {
        const rows = listRows(canvasElement, 'Activity')
        expect(viewAll(canvasElement, 'Activity')).toHaveAttribute('href', '/txs')
        expect(amounts(canvasElement)).toEqual(['2,500 NUMN', '0 NUMN', '0 NUMN'])
        expect(rows.map(row => row.querySelector('[data-variant]')!.textContent)).toEqual(['OK', 'Revert', 'Revert'])
        expect(within(rows[1]).getByText('create')).toBeVisible()
        expect(rows[1].textContent).not.toContain('→')
        expectActivityFit(canvasElement)
    },
}

const LONG_SYMBOL = 'SUPERLONGUNBREAKABLETOKENSYMBOLWITHOUTGAP'
const LONG_CREATED = token(15, {name: 'SuperLongUnbreakableCreatedContractName', symbol: 'SUPERLONGCREATEDCONTRACT'})
const longSymbolAndCreated = [
    evmTx(HEAD - 1, 0, {
        from: SENDER,
        timestamp: timeAt(HEAD, HEAD - 1),
        ...legs(HEAD - 1, 0, [coin({...NDEX, symbol: LONG_SYMBOL}, SENDER, 987_654_321.12)], [native(SENDER, PAIR, numn(4))]),
    }),
    evmTx(HEAD - 4, 0, {
        from: SENDER,
        to: null,
        contractAddress: LONG_CREATED.id,
        timestamp: timeAt(HEAD, HEAD - 4),
        ...legs(HEAD - 4, 0, []),
    }),
]

// a pathological token symbol truncates inside the amount track without crushing col 2,
// and a long created-contract label truncates cleanly inside create → on narrow viewports
export const LongSymbolAndCreatedLabel: StoryObj = {
    ...pageStory(home({...many, evmTxs: longSymbolAndCreated, tokens: [LONG_CREATED], contracts: [LONG_CREATED.id]}), open),
    play: async ({canvasElement, userEvent}) => {
        const [symbolRow, deployRow] = listRows(canvasElement, 'Activity')
        expectActivityFit(canvasElement)
        const symbolEl = within(symbolRow).getByText(LONG_SYMBOL)
        expect(symbolEl.scrollWidth).toBeGreaterThan(symbolEl.clientWidth)
        expect(deployRow).toHaveTextContent(/To\s*create → SC /)
        await userEvent.hover(symbolEl)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(LONG_SYMBOL)
        await userEvent.unhover(symbolEl)
    },
}
