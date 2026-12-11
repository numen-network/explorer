import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {HEAD, squidId} from '../../../../../mock/fixtures.js'
import {calldata, erc20Transfer, evmAddress, evmTx, exit, EXIT, SELECTOR, token, units, WTMR, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectPagersFit, poisonedRows, tabPanel, tokenLabels} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import EvmTxPage from './page'
import {txPage, alice, bob, wrapped, ore, swap, wrap, payout, swapLogs, drops, airdropPage, crowdedPage} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Transaction/ERC20 transfers', ...pageMeta(EvmTxPage)}

const rows = (root: HTMLElement) => [...tabPanel(root, 'Transaction').querySelectorAll<HTMLElement>('[data-slot=card] .divide-y > *')]

const bare = token(3, {name: null, symbol: null, decimals: null})
const bareSent = units(77, 12)
const bareCall = evmTx(HEAD - 45, 0, {from: alice, to: bare.id, input: calldata(SELECTOR.transfer, bob, bareSent), gasLimit: '65000', gasUsed: '48000', ...exit(EXIT.returned)})
const bareTransfer = erc20Transfer(bareCall, 0, bare, alice, bob, bareSent)

export const TokenWithoutMetadata: StoryObj = {
    ...txPage(bareCall, {logs: [bareTransfer.log], transfers: [bareTransfer.transfer]}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('77,000,000,000,000')).toBeVisible()
        await expect(scope.getByRole('link', {name: shortHash(bare.id)})).toHaveAttribute('href', `/token/${bare.id}`)
        expect(panel.querySelectorAll('img')).toHaveLength(0)
        expectPagersFit(canvasElement)
    }),
}

// isPoisoning = thirdParty && amount === 0: only the zero-value third-party row is flagged
const lookalike = evmAddress(70)
const poisonSender = evmAddress(71)
const poisonTx = evmTx(HEAD - 70, 0, {
    from: poisonSender,
    to: WTMR.id,
    input: calldata(SELECTOR.transferFrom, alice, lookalike, 0),
    gasLimit: '90000',
    gasUsed: '52000',
    ...exit(EXIT.returned),
})
const poisonTransfers = [
    erc20Transfer(poisonTx, 0, WTMR, alice, lookalike, '0'),
    erc20Transfer(poisonTx, 1, WTMR, alice, bob, units(25, WTMR.decimals)),
    erc20Transfer(poisonTx, 2, WTMR, poisonSender, bob, '0'),
]

export const PoisoningBoundary: StoryObj = {
    ...txPage(poisonTx, {logs: poisonTransfers.map(t => t.log), transfers: poisonTransfers.map(t => t.transfer)}, {tab: 'transfers'}),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        expect(poisonedRows(rows(canvasElement))).toEqual([true, false, false])
        const icon = within(panel).getByRole('img', {name: 'Suspected address poisoning'})
        await userEvent.hover(icon)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(/suspected to be a malicious attack/i)
        await userEvent.unhover(icon)
    }),
}

// in log order, the wrap ahead of the payout
export const Swap: StoryObj = {
    ...txPage(swap, {logs: swapLogs, transfers: [wrap.transfer, payout.transfer]}, {tab: 'transfers'}),
    play: all(cardsFit, async ({canvasElement}) => expect(tokenLabels(canvasElement)).toEqual([shortHash(wrapped.id), shortHash(ore.id)])),
}

const AIRDROP_LAST = Number(lastPage(drops.length))

const checkAirdropPage = (page: number, firstAmount: string, lastAmount: string): StoryObj['play'] =>
    all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const listRows = rows(canvasElement)
        expect(listRows).toHaveLength(20)
        await expect(within(listRows[0]).getByText(firstAmount)).toBeVisible()
        await expect(within(listRows.at(-1)!).getByText(lastAmount)).toBeVisible()
        const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
        expect(pager.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', String(page === 1))
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', String(page === AIRDROP_LAST))
        expectPagersFit(canvasElement)
    })

export const Airdrop: StoryObj = {
    ...airdropPage('transfers'),
    play: checkAirdropPage(1, '10 wWTMR', '29 wWTMR'),
}

export const AirdropPage2: StoryObj = {
    ...airdropPage('transfers', '2'),
    play: checkAirdropPage(2, '30 wWTMR', '49 wWTMR'),
}

export const AirdropLastPage: StoryObj = {
    ...airdropPage('transfers', lastPage(drops.length)),
    play: checkAirdropPage(AIRDROP_LAST, '110 wWTMR', '129 wWTMR'),
}

// in log order, 10,000 right after 9,999
export const CrowdedBlock: StoryObj = {
    ...crowdedPage('transfers'),
    play: all(cardsFit, async ({canvas}) =>
        expect(canvas.getAllByText(/^[\d,]+ wWTMR$/).map(amount => amount.textContent)).toEqual(['9,997 wWTMR', '9,998 wWTMR', '9,999 wWTMR', '10,000 wWTMR', '10,001 wWTMR', '10,002 wWTMR'])
    ),
}

const mintRecipient = '0x0db8300836bd652c361c4158a8e69167cf33571f'
const mintTx = evmTx(67_508, 0, {
    id: '0x01c43f721a3e2ed3d8be9177ccba6faf677f8ba7fed9f47f938e11538d0ec810',
    from: mintRecipient,
    to: WTMR.id,
    input: '0xa358864a0000000000000000000000000db8300836bd652c361c4158a8e69167cf33571f00000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000003e3cb1433a0e534a520ae99e240711fec3a5486d2b73ad54a3d68e167bdf771bcc57c23',
    gasLimit: '130262',
    gasUsed: '72170',
    gasPrice: '500000000000',
    nonce: 12,
    timestamp: '2026-09-21T16:17:51.000Z',
    extrinsic: {id: squidId(67_508, 2)},
    ...exit(EXIT.stopped),
})
const mintTransfer = erc20Transfer(mintTx, 0, WTMR, ZERO_ADDRESS, mintRecipient, '1')

export const Mint: StoryObj = {
    ...txPage(mintTx, {logs: [mintTransfer.log], transfers: [mintTransfer.transfer], tokens: [WTMR]}, {tab: 'transfers'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByRole('link', {name: 'Zero Address'})).toHaveAttribute('href', `/address/${ZERO_ADDRESS}`)
        await expect(scope.getByRole('link', {name: shortHash(mintRecipient)})).toHaveAttribute('href', `/address/${mintRecipient}`)
        await expect(scope.getByText('0.1 wWTMR')).toBeVisible()
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...airdropPage('transfers', '99'),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('None')).toBeVisible()
        expect(panel.querySelector('[data-slot=card]')!.getBoundingClientRect().height).toBeGreaterThan(0)
        const pager = within(scope.getByRole('navigation', {name: 'pagination'}))
        await expect(pager.getByRole('link', {name: `last page, page ${AIRDROP_LAST}`})).toBeVisible()
        expect(pager.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

const extremeToken = token(9, {name: 'Extreme Token', symbol: 'SUPERLONGUNBREAKABLEERC20TOKENSYMBOL1234', decimals: 18})
const extremeTransfer = erc20Transfer(bareCall, 0, extremeToken, alice, bob, ((1n << 256n) - 1n).toString())

export const ExtremeValues: StoryObj = {
    ...txPage(bareCall, {logs: [extremeTransfer.log], transfers: [extremeTransfer.transfer], tokens: [extremeToken]}, {tab: 'transfers'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        await expect(within(panel).getByText(/SUPERLONGUNBREAKABLEERC20TOKENSYMBOL1234/)).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
