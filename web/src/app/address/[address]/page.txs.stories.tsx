import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {encodeFunctionData, parseAbi, toFunctionSelector} from 'viem'
import {HEAD, rows} from '../../../../../mock/fixtures.js'
import {bytecode, calldata, evmAddress, evmTx, exit, EXIT, SELECTOR, token, units, word, WTMR} from '../../../../../mock/fixtures/evm.js'
import {VAULT} from '../../../../../mock/fixtures/sourcify.js'
import {columnTexts, expectShortHashes} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import {sourcifyByAddress} from '../../../../.storybook/sourcify'
import EvmAddressPage from './page'
import {addressPage, alice, bob, everyTx} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Address/Transactions', ...pageMeta(EvmAddressPage)}

export const EoaEmpty = addressPage(alice)

export const EoaOne = addressPage(alice, {txs: [evmTx(999_990, 0, everyTx[0])]})

export const EoaEveryCase = addressPage(alice, {txs: rows(everyTx.length, (h: number, i: number) => evmTx(h, 0, everyTx[i]))})

const manyTxs = rows(63, (h: number, i: number) => evmTx(h, i % 3, i % 2 ? {from: bob, to: alice, value: units(i * 1.5, 18)} : {from: alice, to: evmAddress(2 + (i % 5)), value: units(i, 18)}))

export const EoaMany = addressPage(alice, {txs: manyTxs})

export const EoaPage2 = addressPage(alice, {txs: manyTxs}, {page: '2'})

export const EoaLastPage = addressPage(alice, {txs: manyTxs}, {page: lastPage(manyTxs.length)})

// each transaction hash shortens to 0x4…4
export const EoaShortHashes: StoryObj = {
    ...addressPage(alice, {txs: rows(3, (h: number, i: number) => evmTx(h, i, {from: alice, to: bob, value: units(i + 1, 18)}))}),
    play: async ({canvasElement}) => expectShortHashes(...[...canvasElement.querySelectorAll('a[href^="/tx/"]')].map(link => link.textContent!)),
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
