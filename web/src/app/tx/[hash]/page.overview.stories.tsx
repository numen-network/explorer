import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {HEAD} from '../../../../../mock/fixtures.js'
import {bytecode, calldata, erc20Transfer, evmLog, evmTx, exit, EXIT, REVERT, reviveTx, SELECTOR, token, TOPIC, topicOf, UINT256_MAX, units, word, WTMR, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {evmRevertReason} from '@/lib/evm'
import {fmtBalance} from '@/lib/format'
import {expectAddressForm, expectFits, expectNamedNavs, expectTimesFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import EvmTxPage from './page'
import {txPage, alice, bob, call, callTransfer, swap, wrap, payout, swapLogs} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Transaction/Overview', ...pageMeta(EvmTxPage)}

const headerBadge = (canvasElement: HTMLElement) => canvasElement.querySelector('h1 + [data-slot=badge]')!

export const CallSucceeded: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log], transfers: [callTransfer.transfer]}),
    play: async ({canvas, canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Success')
        await expect(canvas.queryByText('Error')).toBeNull()
    },
}

export const Reverted: StoryObj = {
    ...txPage(
        evmTx(HEAD - 10, 1, {from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(9_999_999, WTMR.decimals)), gasLimit: '65000', gasUsed: '24871', nonce: 42, ...exit(EXIT.reverted)})
    ),
    play: async ({canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Failed')
        await expect(rowText(canvasElement, 'Error')).toBe('Revert · Reverted')
    },
}

const REVERT_REASON = 'NumenDEXRouter: EXPIRED'
const REVERT_HEX = '0x' + Buffer.from(REVERT_REASON).toString('hex')
const ABI_ERROR_HEX = '0x08c379a0' + word(32) + word(REVERT_REASON.length) + Buffer.from(REVERT_REASON).toString('hex').padEnd(64, '0')
const ABI_EMPTY_ERROR = '0x08c379a0' + word(32) + word(0)
const PANIC_ARITHMETIC = '0x4e487b71' + word(0x11)

export const RevertedWithReason: StoryObj = {
    ...txPage(
        evmTx(HEAD - 12, 0, {
            from: alice,
            to: WTMR.id,
            input: calldata(SELECTOR.swapExactETHForTokens, units(10, 18), 0x80, bob, 1_790_000_000, 2, WTMR.id, token(0).id),
            gasLimit: '1000000',
            gasUsed: '98350',
            txType: 'Legacy',
            nonce: 7,
            ...exit(EXIT.reverted),
            extrinsic: {calls: [{events: [{args: {extraData: REVERT_HEX}}]}]},
        })
    ),
    play: async ({canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Failed')
        await expect(rowText(canvasElement, 'Error')).toBe(REVERT_REASON)
        expectFits(within(canvasElement).getByText('Error').closest('[data-slot=card] > *')!)
        expect(evmRevertReason(ABI_ERROR_HEX)).toBe(REVERT_REASON)
        expect(evmRevertReason(ABI_EMPTY_ERROR)).toBeNull()
        expect(evmRevertReason(PANIC_ARITHMETIC)).toBeNull()
        expect(evmRevertReason('0x')).toBeNull()
    },
}

export const OutOfGas: StoryObj = {
    ...txPage(
        evmTx(HEAD - 20, 0, {from: bob, to: token(0).id, input: calldata(SELECTOR.approve, alice, UINT256_MAX), gasLimit: '30000', gasUsed: '30000', txType: 'EIP2930', ...exit(EXIT.outOfGas)})
    ),
    play: async ({canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Failed')
        await expect(rowText(canvasElement, 'Error')).toBe('Error · OutOfGas')
    },
}

export const FatalError: StoryObj = {
    ...txPage(evmTx(HEAD - 30, 0, {from: bob, to: alice, value: units(1, 18), txType: 'EIP7702', ...exit(EXIT.notSupported)})),
    play: async ({canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Failed')
        await expect(rowText(canvasElement, 'Error')).toBe('Fatal · NotSupported')
    },
}

export const InputShorterThanSelector: StoryObj = {
    ...txPage(evmTx(HEAD - 35, 0, {from: bob, to: alice, input: '0x01', gasLimit: '25000', gasUsed: '21016'})),
    play: async ({canvas}) => expect(canvas.getByRole('button', {name: '0x · 1 byte'})).toBeVisible(),
}

const dust = token(9)
const creation = evmTx(HEAD - 40, 0, {from: alice, to: null, contractAddress: dust.id, input: bytecode(4_321), nonce: 12_345, gasLimit: '3000000', gasUsed: '2456789', txType: 'Legacy', ...exit(EXIT.returned)})
const mint = erc20Transfer(creation, 1, dust, ZERO_ADDRESS, alice, dust.totalSupply)
const ownership = evmLog(creation, 0, {topics: [TOPIC.ownershipTransferred, topicOf(ZERO_ADDRESS), topicOf(alice)]})

// a create names the contract it made where a call names its recipient, and its input is the init code
export const ContractCreation: StoryObj = {
    ...txPage(creation, {logs: [ownership, mint.log], transfers: [mint.transfer]}),
    play: async ({canvas}) => {
        await expect(within(canvas.getByText('Contract created').nextElementSibling as HTMLElement).getByRole('link')).toHaveAttribute('href', `/address/${dust.id}`)
        await expect(canvas.queryByText('To')).toBeNull()
        await expect(canvas.getByRole('button', {name: '0x60806040 · 4,321 bytes'})).toBeVisible()
    },
}

export const ContractCreationInputOpen: StoryObj = {
    ...txPage(creation, {logs: [ownership, mint.log], transfers: [mint.transfer]}),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByText(/bytes$/))
    },
}

export const ExtremeNumbers: StoryObj = {
    ...txPage(evmTx(HEAD - 70, 0, {value: UINT256_MAX, gasLimit: '30000000', gasUsed: '29999999', gasPrice: (10n ** 18n).toString(), nonce: 2_147_483_647, txType: 'Legacy'})),
    play: async ({canvas}) => expect(canvas.getByText('Legacy · nonce 2,147,483,647')).toBeVisible(),
}

// from and to keep their full form and wrap inside their rows, the timestamp
// breaks after its age inside its own
export const AddressesAndTimeFit: StoryObj = {
    ...txPage(swap, {logs: swapLogs, transfers: [wrap.transfer, payout.transfer]}),
    play: async ({canvasElement}) => {
        const card = canvasElement.querySelector('[data-slot=card]')!
        expectAddressForm(card)
        expectFits(...[...card.querySelectorAll('a[href^="/address/"]')].map(link => link.closest('[data-slot=card] > *')!))
        expectTimesFit(card)
    },
}

const rowText = (root: HTMLElement, label: string) => (within(root).getByText(label).nextElementSibling as HTMLElement).textContent

// revive charges the fee apart from the storage deposit its gas also pays, so the row reads the extrinsic's fee
const reviveFee = '92349936800000000'
export const ReviveCallSucceeded: StoryObj = {
    ...txPage(reviveTx(HEAD - 8, 0, {from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(1, WTMR.decimals)), gasLimit: '65000', gasUsed: '31462', extrinsic: {fee: reviveFee}})),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Success')).toBeVisible()
        await expect(rowText(canvasElement, 'Fee')).toBe(fmtBalance(reviveFee, 18, 'NUMN'))
    },
}

// the module error of EthExtrinsicRevert, named by the runtime that ran the block
export const ReviveReverted: StoryObj = {
    ...txPage(reviveTx(HEAD - 9, 0, {dispatchError: REVERT.contractReverted, from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(9_999_999, WTMR.decimals)), gasLimit: '200000', gasUsed: '21787'})),
    play: async ({canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Failed')
        await expect(rowText(canvasElement, 'Error')).toBe('Revert · Revive.ContractReverted')
    },
}

// revive names no contract for a creation that failed, the row stays to say none came of it
export const ReviveCreationFailed: StoryObj = {
    ...txPage(reviveTx(HEAD - 11, 0, {dispatchError: REVERT.contractReverted, from: alice, to: null, input: '0x60006000fd', gasLimit: '500000', gasUsed: '28984'})),
    play: async ({canvas, canvasElement}) => {
        await expect(rowText(canvasElement, 'Contract created')).toBe('—')
        await expect(canvas.queryByText('To')).toBeNull()
    },
}

const prevTxHash = evmTx(HEAD - 15, 0, {from: alice}).id
const nextTxHash = evmTx(HEAD - 1, 0, {from: alice}).id

export const AdjacentBySender: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log], transfers: [callTransfer.transfer], prev: prevTxHash, next: nextTxHash}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expectNamedNavs(canvasElement)
        expectFits(canvasElement.querySelector('h1')!.parentElement!)
        const nav = within(canvas.getByRole('navigation', {name: 'Sender transactions'}))
        const prev = nav.getByRole('link', {name: 'View previous txn by sender'})
        const next = nav.getByRole('link', {name: 'View next txn by sender'})
        await expect(prev).toHaveAttribute('href', `/tx/${prevTxHash}`)
        await expect(next).toHaveAttribute('href', `/tx/${nextTxHash}`)
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('View previous txn by sender')
        await userEvent.hover(next)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('View next txn by sender')
    },
}

export const EarliestBySender: StoryObj = {
    ...txPage(call, {next: nextTxHash}),
    play: async ({canvas, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Sender transactions'}))
        const prev = nav.getByRole('link', {name: 'No previous txn found by sender'})
        const next = nav.getByRole('link', {name: 'View next txn by sender'})
        await expect(prev).toHaveAttribute('aria-disabled', 'true')
        await expect(prev).not.toHaveAttribute('href')
        await expect(next).toHaveAttribute('href', `/tx/${nextTxHash}`)
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No previous txn found by sender')
    },
}

export const LatestBySender: StoryObj = {
    ...txPage(call, {prev: prevTxHash}),
    play: async ({canvas, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Sender transactions'}))
        const prev = nav.getByRole('link', {name: 'View previous txn by sender'})
        const next = nav.getByRole('link', {name: 'No new txn found by sender'})
        await expect(prev).toHaveAttribute('href', `/tx/${prevTxHash}`)
        await expect(next).toHaveAttribute('aria-disabled', 'true')
        await expect(next).not.toHaveAttribute('href')
        await userEvent.hover(next)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No new txn found by sender')
    },
}
