import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {encodeFunctionData, parseAbi, toFunctionSelector} from 'viem'
import {HEAD} from '../../../../../mock/fixtures.js'
import {bytecode, calldata, erc20Transfer, evmAddress, evmLog, evmTx, exit, EXIT, REVERT, reviveTx, SELECTOR, token, TOPIC, topicOf, UINT256_MAX, units, word, WTMR, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {NST, PROXIED, VAULT} from '../../../../../mock/fixtures/sourcify.js'
import {MethodCalling} from '@/components/MethodCalling'
import {evmRevertReason} from '@/lib/evm'
import {decodeCallWithFourByte} from '@/lib/evmAbi'
import {callDataToUtf8, splitCallData, type DecodedCall} from '@/lib/evmCallData'
import {fmtBalance} from '@/lib/format'
import {expectAddressForm, expectFits, expectNamedNavs, expectTimesFit} from '../../../../.storybook/fit'
import {fourbyte, fourbyteDown} from '../../../../.storybook/fourbyte'
import {pageMeta} from '../../../../.storybook/page'
import {sourcify, sourcifyByAddress, sourcifyDown} from '../../../../.storybook/sourcify'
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
    play: async ({canvas, canvasElement, userEvent}) => {
        await expect(within(canvas.getByText('Contract created').nextElementSibling as HTMLElement).getByRole('link')).toHaveAttribute('href', `/address/${dust.id}`)
        await expect(canvas.queryByText('To')).toBeNull()
        const toggle = canvas.getByRole('button', {name: '0x60806040 · 4,321 bytes'})
        await expect(toggle).toBeVisible()
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(canvasElement.querySelector('[data-slot=collapsible-content]')).toBeNull()

        await userEvent.click(toggle)
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await waitFor(() => expect(canvas.getByText(creation.input)).toBeVisible())
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

export const ExtremeNumbers: StoryObj = {
    ...txPage(evmTx(HEAD - 70, 0, {value: UINT256_MAX, gasLimit: '30000000', gasUsed: '29999999', gasPrice: (10n ** 18n).toString(), nonce: 2_147_483_647, txType: 'Legacy'})),
    play: async ({canvasElement}) => {
        await expect(rowText(canvasElement, 'Value')).toBe(fmtBalance(UINT256_MAX, 18, 'NUMN'))
        await expect(rowText(canvasElement, 'Fee')).toBe('29,999,999 NUMN')
        await expect(rowText(canvasElement, 'Gas')).toBe('29,999,999 used / 30,000,000 limit · 1,000,000,000,000,000,000 wei')
        await expect(rowText(canvasElement, 'Type')).toBe('Legacy · nonce 2,147,483,647')
        await expect(rowText(canvasElement, 'Input')).toBe('0x')
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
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

// revive charges the fee apart from the storage deposit its gas also pays, so the row sums the extrinsic's fee and tip
const reviveFee = '92349936800000000'
const reviveTip = '5000000000000000'
export const ReviveCallSucceeded: StoryObj = {
    ...txPage(reviveTx(HEAD - 8, 0, {from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(1, WTMR.decimals)), gasLimit: '65000', gasUsed: '31462', extrinsic: {fee: reviveFee, tip: reviveTip}})),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('Success')).toBeVisible()
        await expect(rowText(canvasElement, 'Fee')).toBe(fmtBalance(BigInt(reviveFee) + BigInt(reviveTip), 18, 'NUMN'))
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

// failed revive call without a dispatchError renders the bare failure label without a separator
export const ReviveRevertedWithoutDetail: StoryObj = {
    ...txPage(reviveTx(HEAD - 10, 0, {success: false, dispatchError: null, from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(1, WTMR.decimals)), gasLimit: '200000', gasUsed: '21787'})),
    play: async ({canvasElement}) => {
        await expect(headerBadge(canvasElement)).toHaveTextContent('Failed')
        await expect(rowText(canvasElement, 'Error')).toBe('Revert')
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

export const OnlyBySender: StoryObj = {
    ...txPage(call),
    play: async ({canvas, userEvent}) => {
        const nav = within(canvas.getByRole('navigation', {name: 'Sender transactions'}))
        const prev = nav.getByRole('link', {name: 'No previous txn found by sender'})
        const next = nav.getByRole('link', {name: 'No new txn found by sender'})
        await expect(prev).toHaveAttribute('aria-disabled', 'true')
        await expect(prev).not.toHaveAttribute('href')
        await expect(next).toHaveAttribute('aria-disabled', 'true')
        await expect(next).not.toHaveAttribute('href')
        await userEvent.hover(prev)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No previous txn found by sender')
        await userEvent.unhover(prev)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        await userEvent.hover(next)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('No new txn found by sender')
        await userEvent.unhover(next)
    },
}

const vaultAddr = evmAddress(60)
const orderAbi = parseAbi(['function settleOrder((address maker, uint256 amount) order, address[] route)'])
const settleInput = encodeFunctionData({
    abi: orderAbi,
    functionName: 'settleOrder',
    args: [{maker: alice as `0x${string}`, amount: 42_000n}, [WTMR.id as `0x${string}`, bob as `0x${string}`]],
})

export const MethodCallingSourcify: StoryObj = {
    ...txPage(
        evmTx(HEAD - 16, 0, {from: alice, to: vaultAddr, input: settleInput, gasLimit: '180000', gasUsed: '112340', ...exit(EXIT.returned)}),
        {msw: [sourcify({body: {...VAULT, abi: [...orderAbi]}})]}
    ),
    play: async ({canvasElement}) => {
        const row = within(canvasElement).getByText('Method Calling').closest('[data-slot=card] > *')!
        await expect(row).toHaveTextContent('settleOrder((address, uint256) order, address[] route)')
        await expect(within(row as HTMLElement).queryByText('4byte')).toBeNull()
        await expect(row).toHaveTextContent('42000')
        await expect(row).toHaveTextContent('maker')
        expectFits(row)
    },
}

const proxyAddr = evmAddress(61)
const implAddr = PROXIED.proxyResolution.implementations[0].address.toLowerCase()
const claimEpochAbi = parseAbi(['function claimEpoch(uint256 epochId, address beneficiary)'])
const claimEpochInput = encodeFunctionData({
    abi: claimEpochAbi,
    functionName: 'claimEpoch',
    args: [14n, bob as `0x${string}`],
})
const proxyBody = {...PROXIED, abi: []}
const implBody = {...NST, address: implAddr, abi: [...claimEpochAbi]}

export const MethodCallingProxy: StoryObj = {
    ...txPage(
        evmTx(HEAD - 17, 0, {from: alice, to: proxyAddr, input: claimEpochInput, gasLimit: '80000', gasUsed: '51234', ...exit(EXIT.returned)}),
        {msw: [sourcifyByAddress({[proxyAddr]: {body: proxyBody}, [implAddr]: {body: implBody}})]}
    ),
    play: async ({canvasElement}) => {
        const row = within(canvasElement).getByText('Method Calling').closest('[data-slot=card] > *')!
        await expect(row).toHaveTextContent('claimEpoch(uint256 epochId, address beneficiary)')
        await expect(row).toHaveTextContent('14')
        await expect(within(row as HTMLElement).queryByText('4byte')).toBeNull()
        expectFits(row)
    },
}

export const MethodCallingSwitchBack: StoryObj = {
    ...txPage(call, {logs: [callTransfer.log], transfers: [callTransfer.transfer]}),
    play: async ({canvasElement, userEvent}) => {
        const row = within(canvasElement).getByText('Method Calling').closest('[data-slot=card] > *') as HTMLElement
        const box = within(row)
        await expect(box.getByText('transfer(address to, uint256 value)')).toBeVisible()
        await expect(box.getByRole('columnheader', {name: '#'})).toBeVisible()
        await expect(box.getByRole('columnheader', {name: 'Name'})).toBeVisible()
        await expect(box.getByRole('columnheader', {name: 'Type'})).toBeVisible()
        await expect(box.getByRole('columnheader', {name: 'Data'})).toBeVisible()

        await userEvent.click(box.getByRole('button', {name: 'Switch Back'}))
        await expect(box.getByText(/MethodID:/)).toBeVisible()
        await expect(box.getByText(/0xa9059cbb/)).toBeVisible()
        await expect(box.getByText(/\[0\]:/)).toBeVisible()

        await userEvent.click(box.getByRole('combobox', {name: 'View input as'}))
        await userEvent.click(await screen.findByRole('option', {name: 'Raw Data'}))
        await expect(box.getByText(call.input)).toBeVisible()

        await userEvent.click(box.getByRole('combobox', {name: 'View input as'}))
        await userEvent.click(await screen.findByRole('option', {name: 'UTF-8'}))
        await expect(box.queryByText(call.input)).toBeNull()

        await userEvent.click(box.getByRole('button', {name: 'Decode'}))
        await expect(box.getByRole('columnheader', {name: 'Data'})).toBeVisible()
        expectFits(row)
        expect(splitCallData('0x')).toEqual({methodId: '', chunks: []})
        expect(splitCallData('0x01')).toEqual({methodId: '0x01', chunks: []})
        expect(splitCallData('0xd0e30db0')).toEqual({methodId: '0xd0e30db0', chunks: []})
        expect(callDataToUtf8('0x68656c6c6f0000')).toBe('hello')
        expect(callDataToUtf8('0xabc')).toBe('')
    },
}

const bridgeAddr = evmAddress(62)
const transferRemoteAbi = parseAbi(['function transferRemote(uint32, bytes32, uint256)'])
const transferRemoteSel = toFunctionSelector(transferRemoteAbi[0])
const transferRemoteInput = encodeFunctionData({
    abi: transferRemoteAbi,
    functionName: 'transferRemote',
    args: [8453, `0x${word(bob)}` as `0x${string}`, BigInt(units(285, 18))],
})

const collidingWithdrawInput = encodeFunctionData({
    abi: parseAbi(['function XD060DE5A(uint256, address)']),
    functionName: 'XD060DE5A',
    args: [1n, bob as `0x${string}`],
})
const transferOwnershipInput = encodeFunctionData({
    abi: parseAbi(['function transferOwnership(address)']),
    functionName: 'transferOwnership',
    args: [bob as `0x${string}`],
})

export const MethodCallingFourByte: StoryObj = {
    ...txPage(
        evmTx(HEAD - 18, 0, {from: alice, to: bridgeAddr, input: transferRemoteInput, gasLimit: '150000', gasUsed: '98200', ...exit(EXIT.returned)}),
        {
            msw: [
                fourbyte({
                    functions: {
                        [transferRemoteSel]: [
                            {name: 'filteredOut(uint256)', filtered: true, hasVerifiedContract: true},
                            {name: 'transferRemote(uint32,bytes32,uint256)', hasVerifiedContract: true},
                        ],
                    },
                }),
            ],
        }
    ),
    play: async ({canvasElement}) => {
        const row = within(canvasElement).getByText('Method Calling').closest('[data-slot=card] > *') as HTMLElement
        await expect(row).toHaveTextContent('transferRemote(uint32, bytes32, uint256)')
        await expect(within(row).getByText('4byte')).toBeVisible()
        await expect(row).toHaveTextContent('8453')
        await expect(row).toHaveTextContent(units(285, 18))
        expectFits(row)
        // real 4-byte collision on 0x3ccfd60b: 0-arg withdraw() must reject trailing args so XD060DE5A wins
        expect(decodeCallWithFourByte(['withdraw()', 'XD060DE5A(uint256,address)'], collidingWithdrawInput)?.name).toBe('XD060DE5A')
        // strict round-trip rejects dirty high bits on address and trailing bytes
        expect(decodeCallWithFourByte(['transferOwnership(address)'], `0xf2fde38b${'11'.repeat(12)}${bob.slice(2)}`)).toBeNull()
        expect(decodeCallWithFourByte(['transferOwnership(address)'], `${transferOwnershipInput}${'00'.repeat(32)}`)).toBeNull()
    },
}

const wethDepositInput = encodeFunctionData({abi: parseAbi(['function deposit() payable']), functionName: 'deposit'})
const unknownInput = calldata('0xdeadbeef', units(77, 18))
const zeroParamDecoded: DecodedCall = {
    name: 'deposit',
    signature: 'deposit()',
    selector: wethDepositInput,
    source: 'builtin',
    params: [],
}
const fourByteUnnamedDecoded: DecodedCall = {
    name: 'transferRemote',
    signature: 'transferRemote(uint32, bytes32, uint256)',
    selector: transferRemoteSel,
    source: '4byte',
    params: [
        {index: 0, name: '', type: 'uint32', value: {kind: 'scalar', text: '8453'}},
        {index: 1, name: '', type: 'bytes32', value: {kind: 'scalar', text: `0x${word(bob)}`}},
    ],
}
const asciiCalldata = '0x68656c6c6f206e756d656e00'
const zeroBytesCalldata = '0x00000000'

export const MethodCallingStates: StoryObj = {
    ...txPage(call),
    render: () => (
        <div className="space-y-4">
            <section aria-label="Zero parameters" className="min-w-0 space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Zero parameters</div>
                <MethodCalling input={wethDepositInput} decoded={zeroParamDecoded} />
            </section>
            <section aria-label="Unknown selector" className="min-w-0 space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Unknown selector</div>
                <MethodCalling input={unknownInput} decoded={null} />
            </section>
            <section aria-label="4byte unnamed parameters" className="min-w-0 space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">4byte unnamed parameters</div>
                <MethodCalling input={transferRemoteInput} decoded={fourByteUnnamedDecoded} />
            </section>
            <section aria-label="UTF-8 readable payload" className="min-w-0 space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">UTF-8 readable payload</div>
                <MethodCalling input={asciiCalldata} decoded={null} />
            </section>
            <section aria-label="UTF-8 empty fallback" className="min-w-0 space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">UTF-8 empty fallback</div>
                <MethodCalling input={zeroBytesCalldata} decoded={null} />
            </section>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const zero = canvas.getByRole('region', {name: 'Zero parameters'})
        await expect(within(zero).getByText('deposit()')).toBeVisible()
        await expect(within(zero).getByText(/MethodID:/)).toBeVisible()
        await expect(within(zero).queryByRole('button', {name: 'Decode'})).toBeNull()
        await expect(within(zero).queryByRole('button', {name: 'Switch Back'})).toBeNull()

        const unknown = canvas.getByRole('region', {name: 'Unknown selector'})
        await expect(within(unknown).getByText(/0xdeadbeef/)).toBeVisible()
        await expect(within(unknown).queryByRole('button', {name: 'Decode'})).toBeNull()
        await expect(within(unknown).queryByText('4byte')).toBeNull()

        const unnamed = canvas.getByRole('region', {name: '4byte unnamed parameters'})
        await expect(within(unnamed).getByText('transferRemote(uint32, bytes32, uint256)')).toBeVisible()
        await expect(within(unnamed).getByText('4byte')).toBeVisible()
        expect(within(unnamed).getAllByText('—')).toHaveLength(2)
        await expect(within(unnamed).getByRole('button', {name: 'Switch Back'})).toBeVisible()

        const ascii = canvas.getByRole('region', {name: 'UTF-8 readable payload'})
        await userEvent.click(within(ascii).getByRole('combobox', {name: 'View input as'}))
        await userEvent.click(await screen.findByRole('option', {name: 'UTF-8'}))
        await waitFor(() => expect(within(ascii).getByText('hello numen')).toBeVisible())
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

        const emptyUtf8 = canvas.getByRole('region', {name: 'UTF-8 empty fallback'})
        await userEvent.click(within(emptyUtf8).getByRole('combobox', {name: 'View input as'}))
        await userEvent.click(await screen.findByRole('option', {name: 'UTF-8'}))
        await waitFor(() => expect(within(emptyUtf8).getByText('—')).toBeVisible())
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

        expectFits(zero, unknown, unnamed, ascii, emptyUtf8)
    },
}

export const MethodCallingUpstreamsDown: StoryObj = {
    ...txPage(call, {msw: [sourcifyDown, fourbyteDown]}),
    play: async ({canvasElement}) => {
        const row = within(canvasElement).getByText('Method Calling').closest('[data-slot=card] > *') as HTMLElement
        await expect(row).toHaveTextContent('transfer(address to, uint256 value)')
        expectFits(row)
    },
}
