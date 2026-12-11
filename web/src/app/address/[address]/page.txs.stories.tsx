import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {encodeFunctionData, parseAbi, toFunctionSelector} from 'viem'
import {chainInfo, HEAD, rows} from '../../../../../mock/fixtures.js'
import {bytecode, calldata, evmAddress, evmTx, exit, EXIT, REVERT, reviveTx, SELECTOR, token, UINT256_MAX, units, word, WTMR} from '../../../../../mock/fixtures/evm.js'
import {VAULT} from '../../../../../mock/fixtures/sourcify.js'
import {fmtBalance, shortHash} from '@/lib/format'
import {all, cardsFit, columnTexts, expectPagersFit, expectShortHashes, tabCount} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import {sourcifyByAddress} from '../../../../.storybook/sourcify'
import EvmAddressPage from './page'
import {addressPage, alice, bob, contract, deploy, everyTx} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Address/Transactions', ...pageMeta(EvmAddressPage)}

const activePage = (root: Element) => within(root.querySelector<HTMLElement>('[data-slot=pagination]')!).getByRole('link', {current: 'page'}).textContent

export const EoaEmpty: StoryObj = {
    ...addressPage(alice),
    play: async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'txs')).toBe('0')
        await expect(canvas.getByText('No transactions.')).toBeVisible()
    },
}

export const EoaOne: StoryObj = {
    ...addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])]}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'txs')).toBe('1')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(1)
        const pager = canvasElement.querySelector<HTMLElement>('[data-slot=pagination]')!
        expect(within(pager).getByRole('link', {current: 'page'}).textContent).toBe('1')
        expect(pager.querySelector('[aria-label="previous page"]')).toHaveAttribute('aria-disabled', 'true')
        expect(pager.querySelector('[aria-label="next page"]')).toHaveAttribute('aria-disabled', 'true')
        expectPagersFit(canvasElement)
    },
}

const everyCaseTxs = [
    ...rows(everyTx.length, (h: number, i: number) => evmTx(h, 0, everyTx[i])),
    evmTx(HEAD - everyTx.length * 7, 0, {
        from: alice,
        to: null,
        contractAddress: null,
        input: bytecode(1_024),
        gasLimit: '3000000',
        gasUsed: '3000000',
        ...exit(EXIT.reverted),
    }),
    reviveTx(HEAD - (everyTx.length + 1) * 7, 0, {
        from: alice,
        to: WTMR.id,
        input: calldata(SELECTOR.transfer, bob, units(5, 1)),
        dispatchError: REVERT.contractReverted,
    }),
]

export const EoaEveryCase: StoryObj = {
    ...addressPage(alice, {txs: everyCaseTxs}),
    play: async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        const txLinks = [...table.querySelectorAll('a[href^="/tx/"]')]
        expect(txLinks).toHaveLength(everyCaseTxs.length)
        expectShortHashes(...txLinks.map(link => link.textContent!))
        expect(columnTexts(table, 'Type')).toEqual([
            'Legacy',
            'EIP-1559',
            'EIP-2930',
            'EIP-1559',
            'EIP-1559',
            'EIP-1559',
            'EIP-7702',
            'EIP-1559',
            'EIP-1559',
            'EIP-1559',
            'EIP-1559',
        ])
        expect(columnTexts(table, 'Result')).toEqual(['OK', 'OK', 'OK', 'OK', 'Revert', 'Error', 'Fatal', 'OK', 'OK', 'Revert', 'Revert'])
        const froms = columnTexts(table, 'From')
        const tos = columnTexts(table, 'To')
        expect(froms[0]).toBe('self')
        expect(tos[1]).toBe('self')
        expect(tos[3]).toBe(`create → ${shortHash(evmAddress(40))}`)
        expect(froms[7]).toBe('self')
        expect(tos[7]).toBe('self')
        expect(tos[9]).toBe('create')
        expect(columnTexts(table, 'Value')[8]).toBe(fmtBalance(UINT256_MAX, chainInfo.decimals))
        const bodyRows = [...table.querySelectorAll<HTMLElement>('tbody tr')]
        expect(within(bodyRows[3]).getByRole('link', {name: shortHash(evmAddress(40))})).toHaveAttribute('href', `/address/${evmAddress(40)}`)
        const toIndex = [...table.querySelectorAll('thead th')].findIndex(th => th.textContent === 'To')
        expect(within(bodyRows[9].children[toIndex] as HTMLElement).queryByRole('link')).toBeNull()
    },
}

const manyTxs = rows(63, (h: number, i: number) => evmTx(h, i % 3, i % 2 ? {from: bob, to: alice, value: units(i * 1.5, 18)} : {from: alice, to: evmAddress(2 + (i % 5)), value: units(i, 18)}))

export const EoaMany: StoryObj = {
    ...addressPage(alice, {txs: manyTxs}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'txs')).toBe('63')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('1')
        expectPagersFit(canvasElement)
    },
}

export const EoaPage2: StoryObj = {
    ...addressPage(alice, {txs: manyTxs}, {page: '2'}),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expect(activePage(canvasElement)).toBe('2')
        expectPagersFit(canvasElement)
    },
}

export const EoaLastPage: StoryObj = {
    ...addressPage(alice, {txs: manyTxs}, {page: lastPage(manyTxs.length)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(3)
        expect(activePage(canvasElement)).toBe('4')
        expectPagersFit(canvasElement)
    }),
}

export const EoaEmptyPastLastPage: StoryObj = {
    ...addressPage(alice, {txs: manyTxs}, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No transactions.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const vaultAddr = evmAddress(60)
const bridgeAddr = evmAddress(62)
const routerAddr = evmAddress(30)
const depositInput = encodeFunctionData({abi: parseAbi(['function deposit(uint256 amount)']), functionName: 'deposit', args: [100n]})
const remoteAbi = parseAbi(['function transferRemote(uint32, bytes32, uint256)'])
const remoteSel = toFunctionSelector(remoteAbi[0])
const remoteInput = encodeFunctionData({abi: remoteAbi, functionName: 'transferRemote', args: [8453, `0x${word(bob)}` as `0x${string}`, 10n]})

const methodRows = [
    evmTx(HEAD - 1, 0, {from: alice, to: vaultAddr, input: depositInput, ...exit(EXIT.returned)}),
    evmTx(HEAD - 2, 0, {from: alice, to: routerAddr, input: calldata(SELECTOR.swapExactETHForTokens, units(1, 18), 0x80, bob, 1_790_000_000, 2, WTMR.id, token(0).id), ...exit(EXIT.returned)}),
    evmTx(HEAD - 3, 0, {from: alice, to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(5, 1)), ...exit(EXIT.returned)}),
    evmTx(HEAD - 4, 0, {from: alice, to: bridgeAddr, input: remoteInput, ...exit(EXIT.returned)}),
    evmTx(HEAD - 5, 0, {from: bob, to: alice, value: units(12, 18)}),
    evmTx(HEAD - 6, 0, {from: alice, to: null, contractAddress: evmAddress(88), input: bytecode(512), ...exit(EXIT.returned)}),
    evmTx(HEAD - 7, 0, {from: alice, to: bridgeAddr, input: calldata('0xdeadbeef', 1), ...exit(EXIT.returned)}),
    evmTx(HEAD - 8, 0, {from: alice, to: bob, input: '0x01'}),
]

export const MethodColumnEveryState: StoryObj = {
    ...addressPage(
        alice,
        {txs: methodRows},
        {},
        [
            sourcifyByAddress({[vaultAddr]: {body: VAULT}}),
            fourbyte({functions: {[remoteSel]: [{name: 'transferRemote(uint32,bytes32,uint256)', hasVerifiedContract: true}]}}),
        ]
    ),
    play: async ({canvasElement, userEvent}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Method')).toEqual([
            'deposit',
            'swapExactETHForTokens',
            'transfer',
            'transferRemote',
            'Transfer',
            'Create Contract',
            '0xdeadbeef',
            '—',
        ])
        await userEvent.hover(within(table).getByText('Transfer'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Transfer NUMN')
    },
}

// a verified contract's Transactions tab renders create -> self for its deployment and decodes incoming calls from its own ABI
export const ContractTxs: StoryObj = {
    ...addressPage(
        contract,
        {
            created: [deploy],
            txs: [evmTx(HEAD - 1, 0, {from: bob, to: contract, input: depositInput, ...exit(EXIT.returned)}), deploy],
        },
        {},
        [sourcifyByAddress({[contract]: {body: VAULT}}), fourbyte()]
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = canvasElement.querySelector('table')!
        expect(columnTexts(table, 'Method')).toEqual(['deposit', 'Create Contract'])
        expect(columnTexts(table, 'To')).toEqual(['self', 'create → self'])
    }),
}
