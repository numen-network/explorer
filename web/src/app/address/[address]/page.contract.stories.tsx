import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse, type RequestHandler} from 'msw'
import {expect, spyOn, waitFor, within} from 'storybook/test'
import {encodeErrorResult, type AbiFunction, type Hex} from 'viem'
import ContractTabs from '@/components/ContractTabs'
import {extractSpdxLicense, findCodeMatches, highlightCodeHtml, parseFileAnchor, parseSolidityOutline} from '@/lib/codeNav'
import {decodeConstructorArgs} from '@/lib/evmAbi'
import {appendZeroes, extractAbiErrors, extractReadFunctions, parseParamValue} from '@/lib/evmRead'
import {
    CONSTRUCTOR_RAW_ONLY,
    CONSTRUCTOR_RICH,
    DEFAULT_SETTINGS,
    LONG,
    NO_CONSTRUCTOR_ARGS,
    NOT_VERIFIED,
    NST,
    NST_PARTIAL,
    PROXIED,
    READ_RICH,
    UNSUPPORTED_CHAIN,
    VAULT,
    VAULT_FILES,
    VYPER,
} from '../../../../../mock/fixtures/sourcify.js'
import {expectFits, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {encodeReturn, encodeRevert, ethCall, PUBLIC_RPC_URL} from '../../../../.storybook/rpc'
import {sourcify, sourcifyByAddress, sourcifyDown} from '../../../../.storybook/sourcify'
import {urlUpdates} from '../../../../.storybook/url'
import EvmAddressPage from './page'
import {addressPage, alice, bob, contract, deploy, factoryBuilt} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Address/Contract', ...pageMeta(EvmAddressPage)}

const CONTRACT_TAB = {tab: 'contract'}
const PROXY_IMPL = PROXIED.proxyResolution.implementations[0].address.toLowerCase()

// the deployed contract's Contract tab, with answer standing in for Sourcify
const contractTab = (
    answer: RequestHandler | RequestHandler[],
    {
        address = contract,
        created = [deploy],
        asToken = null,
        contracts = [],
        searchParams = CONTRACT_TAB,
    }: {address?: string; created?: object[]; asToken?: object | null; contracts?: string[]; searchParams?: Record<string, string>} = {}
) => addressPage(address, {txs: created, created, asToken, contracts}, searchParams, Array.isArray(answer) ? answer : [answer])

const readFnBy = (abi: readonly unknown[], predicate: (fn: ReturnType<typeof extractReadFunctions>[number]) => boolean) => {
    const found = extractReadFunctions(abi).find(predicate)
    if (!found) throw new Error('missing read function in fixture')
    return found
}

const NST_FNS = {
    allowance: readFnBy(NST.abi, f => f.name === 'allowance'),
    balanceOf: readFnBy(NST.abi, f => f.name === 'balanceOf'),
    decimals: readFnBy(NST.abi, f => f.name === 'decimals'),
    name: readFnBy(NST.abi, f => f.name === 'name'),
    symbol: readFnBy(NST.abi, f => f.name === 'symbol'),
    totalSupply: readFnBy(NST.abi, f => f.name === 'totalSupply'),
}

const RICH_FNS = {
    owner: readFnBy(READ_RICH.abi, f => f.name === 'owner'),
    getReserves: readFnBy(READ_RICH.abi, f => f.name === 'getReserves'),
    quote: readFnBy(READ_RICH.abi, f => f.name === 'quote'),
    legacyRate: readFnBy(READ_RICH.abi, f => f.name === 'legacyRate'),
    batchBalances: readFnBy(READ_RICH.abi, f => f.name === 'batchBalances'),
    getPosition: readFnBy(READ_RICH.abi, f => f.name === 'getPosition'),
    checkHash: readFnBy(READ_RICH.abi, f => f.name === 'checkHash'),
    ping: readFnBy(READ_RICH.abi, f => f.name === 'ping'),
    feeTier: readFnBy(READ_RICH.abi, f => f.name === 'fee' && f.inputs.length === 1),
    feeAccountTier: readFnBy(READ_RICH.abi, f => f.name === 'fee' && f.inputs.length === 2),
}

const nstRpc = (onCall?: (req: {to: string; selector: Hex}) => void) =>
    ethCall(req => {
        onCall?.({to: req.to, selector: req.selector})
        switch (req.selector) {
            case NST_FNS.name.selector:
                return encodeReturn(NST_FNS.name.item as AbiFunction, 'Numen Sample Token')
            case NST_FNS.symbol.selector:
                return encodeReturn(NST_FNS.symbol.item as AbiFunction, 'NST')
            case NST_FNS.decimals.selector:
                return encodeReturn(NST_FNS.decimals.item as AbiFunction, 18)
            case NST_FNS.totalSupply.selector:
                return encodeReturn(NST_FNS.totalSupply.item as AbiFunction, 1_000_000_000_000_000_000_000_000n)
            case NST_FNS.balanceOf.selector:
                return encodeReturn(NST_FNS.balanceOf.item as AbiFunction, 1_000_000_000_000_000_000n)
            case NST_FNS.allowance.selector:
                return encodeReturn(NST_FNS.allowance.item as AbiFunction, 500n)
            default:
                return encodeRevert(`unexpected selector ${req.selector}`)
        }
    })

const cardOf = (root: HTMLElement, view: 'read' | 'proxyread', selector: Hex) => {
    const el = root.querySelector<HTMLElement>(`#read-${view}-${selector}`)
    if (!el) throw new Error(`card #read-${view}-${selector} not found`)
    return el
}

const rowValue = (root: HTMLElement, label: string) => within(root).getByText(label, {selector: 'div'}).nextElementSibling!.textContent
const codeBoxes = (root: Element) => [...root.querySelectorAll<HTMLElement>('.source-code')]
const codeTitles = (root: Element) => [...root.querySelectorAll<HTMLElement>('[data-slot=code-title]')].map(el => el.textContent)
const codeLines = (root: Element) => codeBoxes(root).map(box => box.querySelectorAll('.line').length)
const contractTabLink = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Address'})).getByRole('link', {name: 'Contract'})

export const Verified: StoryObj = {
    ...contractTab(sourcify({body: NST})),
    play: async ({canvas, canvasElement}) => {
        expect(contractTabLink(canvasElement).querySelector('[data-slot=verified]')).toBeVisible()
        expect(rowValue(canvasElement, 'Status')).toBe('Exact match')
        expect(rowValue(canvasElement, 'Compiler')).toBe('solc 0.8.24+commit.e11b9ed9')
        expect(rowValue(canvasElement, 'Optimizer')).toBe('200 runs')
        expect(rowValue(canvasElement, 'EVM version')).toBe('cancun')
        expect(rowValue(canvasElement, 'License')).toBe('MIT')
        expect(canvas.getByLabelText('The source code license of the contract')).toBeVisible()
        expect(rowValue(canvasElement, 'Contract')).toBe('project/contracts/Token.sol:Token')
        expect(rowValue(canvasElement, 'Creation code')).toBe('2,048 bytes')
        expect(canvas.getByRole('heading', {name: 'Contract Code'})).toBeVisible()
        expect(canvasElement.querySelector('#F1')).toBeVisible()
        expect(canvasElement.querySelector('#abi-container')).toBeVisible()
        expect(codeTitles(canvasElement)).toEqual(['File 1 (of 1): project/contracts/Token.sol', 'Contract ABI'])
        // the file's closing newline gets no line number of its own
        expect(codeLines(canvasElement)[0]).toBe(56)
        expect(canvas.getByText('Constructor Arguments')).toBeVisible()
        expect(canvas.getByText(NST.creationBytecode.transformationValues.constructorArguments)).toBeVisible()
        expect(canvas.getByText('Decoded View')).toBeVisible()
        expect(canvas.getByText('1000000000000000000000000')).toBeVisible()
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const PartialMatch: StoryObj = {
    ...contractTab(sourcify({body: NST_PARTIAL})),
    play: async ({canvas, canvasElement}) => {
        expect(contractTabLink(canvasElement).querySelector('[data-slot=verified]')).toBeVisible()
        expect(rowValue(canvasElement, 'Status')).toBe('Match')
        expect(rowValue(canvasElement, 'License')).toBe('MIT')
        expect(codeTitles(canvasElement)).toEqual(['File 1 (of 1): project/contracts/Token.sol'])
        expect(canvas.queryByText('Constructor Arguments')).toBeNull()
    },
}

export const ConstructorArguments: StoryObj = {
    ...contractTab(sourcify({body: CONSTRUCTOR_RICH}), {contracts: [PROXY_IMPL]}),
    play: async ({canvas, canvasElement}) => {
        // verify decoding boundaries: bare hex without 0x, empty/malformed hex, truncated payload, and 0-arg constructor
        const rawNoPrefix = NST.creationBytecode.transformationValues.constructorArguments.slice(2)
        const decodedBare = decodeConstructorArgs(NST.abi, rawNoPrefix)
        expect(decodedBare?.raw).toBe(`0x${rawNoPrefix}`)
        expect(decodedBare?.params?.[0]).toMatchObject({index: 0, name: 'initialSupply', type: 'uint256', value: {kind: 'scalar', text: '1000000000000000000000000'}})
        expect(decodeConstructorArgs(NST.abi, '0x')).toBeNull()
        expect(decodeConstructorArgs(NST.abi, '   ')).toBeNull()
        expect(decodeConstructorArgs(NST.abi, '0x123')).toBeNull()
        expect(decodeConstructorArgs(NST.abi, '0xzzzz')).toBeNull()
        expect(decodeConstructorArgs(NST.abi, '0x1234')).toEqual({raw: '0x1234', params: null})
        expect(decodeConstructorArgs([{type: 'constructor', inputs: [], stateMutability: 'nonpayable'}], `0x${rawNoPrefix}`)).toEqual({
            raw: `0x${rawNoPrefix}`,
            params: null,
        })

        const card = canvas.getByText('Constructor Arguments').closest<HTMLElement>('[data-slot=card]')!
        expect(card).toBeVisible()
        expect(within(card).getByLabelText('The constructor arguments are ABI-Encoded and are the last bytes of the creation bytecode')).toBeVisible()
        expect(within(card).getByText(CONSTRUCTOR_RICH.creationBytecode.transformationValues.constructorArguments)).toBeVisible()
        expect(within(card).getByText('Decoded View')).toBeVisible()

        // address arg resolves to a clickable link and picks up contract labels from evmLabels
        const assetLink = within(card).getByRole('link', {name: PROXY_IMPL})
        expect(assetLink).toHaveAttribute('href', `/address/${PROXY_IMPL}`)
        expect(within(assetLink.parentElement!).getByText('SC')).toBeVisible()
        expect(within(card).getByText('1000000000000000000000000')).toBeVisible()
        expect(within(card).getByText('Numen Vault Token')).toBeVisible()
        expect(within(card).getByText('true')).toBeVisible()
        expect(within(card).getAllByRole('link', {name: alice.toLowerCase()})[0]).toHaveAttribute('href', `/address/${alice.toLowerCase()}`)
        expect(within(card).getByRole('link', {name: bob.toLowerCase()})).toHaveAttribute('href', `/address/${bob.toLowerCase()}`)
        expect(within(card).getByText('feeBps')).toBeVisible()
        expect(within(card).getByText('30')).toBeVisible()
        expect(within(card).getByText('(bytes32):')).toBeVisible()
        expect(within(card).getByText(`0x${'ab'.repeat(32)}`)).toBeVisible()
        expect(within(card).getByText('[]')).toBeVisible()
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const ConstructorArgumentsRawOnly: StoryObj = {
    ...contractTab(sourcify({body: CONSTRUCTOR_RAW_ONLY})),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('Constructor Arguments')).toBeVisible()
        expect(canvas.getByText(CONSTRUCTOR_RAW_ONLY.creationBytecode.transformationValues.constructorArguments)).toBeVisible()
        expect(canvas.queryByText('Decoded View')).toBeNull()
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const NoConstructorArguments: StoryObj = {
    ...contractTab(sourcify({body: NO_CONSTRUCTOR_ARGS})),
    play: async ({canvas, canvasElement}) => {
        expect(rowValue(canvasElement, 'Status')).toBe('Exact match')
        expect(canvas.queryByText('Constructor Arguments')).toBeNull()
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const ManyFiles: StoryObj = {
    ...contractTab(sourcify({body: VAULT})),
    play: async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'License')).toBe('GPL-3.0')
        expect(codeTitles(canvasElement)).toEqual(VAULT_FILES)
        expect(canvasElement.querySelector('#F1')).toBeVisible()
        expect(canvasElement.querySelector('#F2')).toBeVisible()
        expect(canvasElement.querySelector('#F3')).toBeVisible()
        expect(canvasElement.querySelector('#abi-container')).toBeVisible()
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const CodeSearch: StoryObj = {
    ...contractTab(sourcify({body: VAULT})),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(extractSpdxLicense('/* SPDX-License-Identifier: Apache-2.0 */\npragma solidity ^0.8.0;')).toBe('Apache-2.0')
        expect(extractSpdxLicense('# @license BSD-3-Clause\n# pragma version ^0.4.0')).toBe('BSD-3-Clause')
        expect(extractSpdxLicense('pragma solidity ^0.8.0;')).toBeNull()
        expect(parseFileAnchor('#F2', '')).toEqual({fileIndex: 1, line: null})
        expect(parseFileAnchor('#F2L14', '')).toEqual({fileIndex: 1, line: 14})
        expect(parseFileAnchor('', '?tab=contract&file=F3L5')).toEqual({fileIndex: 2, line: 5})
        expect(parseFileAnchor('#F0', '')).toBeNull()
        expect(parseFileAnchor('#other', '')).toBeNull()

        const sampleHtml = '<pre><code><span class="line"><span style="color:#1">a &#x3C; b &#x26;&#x26; </span><span style="color:#2">safe</span></span></code></pre>'
        const sampleMatches = findCodeMatches([{code: 'a < b && safe'}], '&& safe').matches
        expect(sampleMatches).toHaveLength(1)
        const highlighted = highlightCodeHtml(sampleHtml, sampleMatches, 0)
        expect(highlighted).toContain('<mark data-match-idx="0" data-match-active="true"')
        expect(highlighted).toContain('&amp;&amp; </mark></span><span style="color:#2"><mark data-match-idx="0" data-match-active="true"')
        expect(findCodeMatches([{code: 'aaaa'}], 'a', 2)).toEqual({
            matches: [
                {fileIndex: 0, line: 1, start: 0, end: 1, globalIdx: 0},
                {fileIndex: 0, line: 1, start: 1, end: 2, globalIdx: 1},
            ],
            truncated: true,
        })

        expect(canvas.getByLabelText('Press Enter / Down arrow key to find next and Up arrow key for previous')).toBeVisible()
        const input = canvas.getByPlaceholderText('Search code')
        const prevBtn = canvas.getByRole('button', {name: 'Previous match'})
        const nextBtn = canvas.getByRole('button', {name: 'Next match'})
        expect(prevBtn).toBeDisabled()
        expect(nextBtn).toBeDisabled()

        await userEvent.type(input, 'transfer')
        const searchCount = () => canvasElement.querySelector<HTMLElement>('[data-slot=search-count]')
        expect(searchCount()).toHaveTextContent('0/16')
        expect(within(canvasElement.querySelector<HTMLElement>('#F1')!).getByText('6 matches')).toBeVisible()
        expect(within(canvasElement.querySelector<HTMLElement>('#F2')!).getByText('3 matches')).toBeVisible()
        expect(within(canvasElement.querySelector<HTMLElement>('#F3')!).getByText('7 matches')).toBeVisible()
        expect(canvasElement.querySelector('mark[data-match-active="true"]')).toBeNull()

        await userEvent.keyboard('{Enter}')
        expect(searchCount()).toHaveTextContent('1/16')
        expect(canvasElement.querySelector('#F1 mark[data-match-active="true"]')).toBeVisible()

        await userEvent.keyboard('{ArrowDown}')
        expect(searchCount()).toHaveTextContent('2/16')

        await userEvent.keyboard('{ArrowUp}')
        expect(searchCount()).toHaveTextContent('1/16')

        await userEvent.keyboard('{ArrowUp}')
        expect(searchCount()).toHaveTextContent('16/16')
        expect(canvasElement.querySelector('#F3 mark[data-match-active="true"]')).toBeVisible()

        await userEvent.click(nextBtn)
        expect(searchCount()).toHaveTextContent('1/16')
        expect(canvasElement.querySelector('#F1 mark[data-match-active="true"]')).toBeVisible()

        // outline shows per-file match count badges while a search is active
        await userEvent.click(canvas.getByRole('button', {name: 'Outline'}))
        const body = within(document.body)
        const item1 = await body.findByRole('menuitem', {name: /1\.\s*contracts\/Vault\.sol/})
        await waitFor(() => expect(item1).toBeVisible())
        expect(within(item1).getByText('6')).toBeVisible()
        expect(within(body.getByRole('menuitem', {name: /2\.\s*@openzeppelin\/contracts\/token\/ERC20\/IERC20\.sol/})).getByText('3')).toBeVisible()
        expect(within(body.getByRole('menuitem', {name: /3\.\s*contracts\/libraries\/transfers\/SafeTransferWithRevertReasons\.sol/})).getByText('7')).toBeVisible()
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(body.queryByRole('menuitem', {name: /1\.\s*contracts\/Vault\.sol/})).toBeNull())

        // singular match count badge
        await userEvent.clear(input)
        await userEvent.type(input, 'contract Vault')
        expect(searchCount()).toHaveTextContent('0/1')
        expect(within(canvasElement.querySelector<HTMLElement>('#F1')!).getByText('1 match')).toBeVisible()

        await userEvent.clear(input)
        await userEvent.type(input, 'zzz_no_such_symbol')
        expect(searchCount()).toHaveTextContent('0/0')
        expect(prevBtn).toBeDisabled()
        expect(nextBtn).toBeDisabled()
        expect(canvasElement.querySelectorAll('mark')).toHaveLength(0)

        await userEvent.click(canvas.getByRole('button', {name: 'Clear search'}))
        expect(input).toHaveValue('')
        expect(searchCount()).toBeNull()
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const CodeNavigation: StoryObj = {
    ...contractTab(sourcify({body: VAULT})),
    beforeEach: () => {
        const prev = `${window.location.pathname}${window.location.search}${window.location.hash}`
        const next = new URL(window.location.href)
        next.searchParams.set('file', 'F3L5')
        next.hash = ''
        window.history.replaceState(null, '', `${next.pathname}${next.search}`)
        return () => window.history.replaceState(null, '', prev)
    },
    play: async ({canvas, canvasElement, userEvent}) => {
        const writeText = spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
        try {
            // initial ?file=F3L5 deep-link highlights File 3 on mount
            await waitFor(() => expect(canvasElement.querySelector('#F3')!.className).toContain('border-primary'))
            expect(canvasElement.querySelector('#F2')!.className).not.toContain('border-primary')

            await userEvent.click(canvas.getByRole('button', {name: 'Outline'}))
            const body = within(document.body)
            const file2Item = await body.findByRole('menuitem', {name: /2\.\s*@openzeppelin\/contracts\/token\/ERC20\/IERC20\.sol/})
            await waitFor(() => expect(file2Item).toBeVisible())
            expect(body.getByRole('menuitem', {name: /1\.\s*contracts\/Vault\.sol/})).toBeVisible()
            expect(body.getByRole('menuitem', {name: /3\.\s*contracts\/libraries\/transfers\/SafeTransferWithRevertReasons\.sol/})).toBeVisible()
            await userEvent.click(file2Item)
            expect(window.location.hash).toBe('#F2')
            expect(canvasElement.querySelector('#F2')!.className).toContain('border-primary')

            await userEvent.click(canvas.getByRole('button', {name: 'Copy permalink for File 3'}))
            expect(window.location.hash).toBe('#F3')
            expect(writeText).toHaveBeenCalledTimes(1)
            const copiedUrl = new URL(writeText.mock.calls[0][0])
            expect(copiedUrl.searchParams.get('tab')).toBe('contract')
            expect(copiedUrl.searchParams.get('file')).toBeNull()
            expect(copiedUrl.hash).toBe('#F3')

            const file1Box = canvasElement.querySelector<HTMLElement>('#F1 .source-code')!
            expect(file1Box.className).toContain('max-h-112')
            await userEvent.click(canvas.getByRole('button', {name: 'Toggle Fullscreen for File 1'}))
            expect(file1Box.className).not.toContain('max-h-112')
            await userEvent.click(canvas.getByRole('button', {name: 'Cancel Fullscreen for File 1'}))
            expect(file1Box.className).toContain('max-h-112')

            const abiBox = canvasElement.querySelector<HTMLElement>('#abi-container .source-code')!
            expect(abiBox.className).toContain('max-h-112')
            await userEvent.click(canvas.getByRole('button', {name: 'Toggle Fullscreen for Contract ABI'}))
            expect(abiBox.className).not.toContain('max-h-112')
            await userEvent.click(canvas.getByRole('button', {name: 'Cancel Fullscreen for Contract ABI'}))
            expect(abiBox.className).toContain('max-h-112')
            await userEvent.click(canvas.getByRole('button', {name: 'Copy Contract ABI'}))
            expect(writeText).toHaveBeenCalledTimes(2)
            expect(JSON.parse(writeText.mock.calls[1][0])).toEqual(VAULT.abi)

            expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        } finally {
            writeText.mockRestore()
        }
    },
}

export const SingleFileOutline: StoryObj = {
    ...contractTab(sourcify({body: NST})),
    play: async ({canvas, canvasElement, userEvent}) => {
        const parsed = parseSolidityOutline('// contract Fake {}\n/* function fake() {} */\ncontract Real {\n    function ping() external {}\n}')
        expect(parsed.map(e => [e.kind, e.text, e.line])).toEqual([
            ['contract', 'contract Real', 3],
            ['function', 'function ping() external', 4],
        ])

        await userEvent.click(canvas.getByRole('button', {name: 'Outline'}))
        const body = within(document.body)
        const tokenItem = await body.findByRole('menuitem', {name: 'contract Token'})
        await waitFor(() => expect(tokenItem).toBeVisible())
        const transferItem = body.getByRole('menuitem', {name: /- function transfer\(/})
        expect(transferItem).toBeVisible()
        await userEvent.click(transferItem)
        expect(canvasElement.querySelector('#F1')!.className).toContain('border-primary')
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

// solc's defaults leave the optimizer off and name no EVM version
export const CompilerDefaults: StoryObj = {
    ...contractTab(sourcify({body: DEFAULT_SETTINGS})),
    play: async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Optimizer')).toBe('Off')
        expect(rowValue(canvasElement, 'EVM version')).toBe('—')
    },
}

export const Proxy: StoryObj = {
    ...contractTab(sourcify({body: PROXIED})),
    play: async ({canvas}) => {
        const row = canvas.getByText('Implementation', {selector: 'div'}).nextElementSibling!
        expect(row.querySelector('a')).toHaveAttribute('href', '/address/0x5fbdb2315678afecb367f032d93f642f64180aa3')
        expect(row).toHaveTextContent('EIP1967Proxy')
    },
}

export const Vyper: StoryObj = {
    ...contractTab(sourcify({body: VYPER})),
    play: async ({canvas, canvasElement}) => {
        expect(rowValue(canvasElement, 'Compiler')).toBe('vyper 0.4.0+commit.e9db8d9f')
        expect(rowValue(canvasElement, 'Optimizer')).toBe('—')
        expect(rowValue(canvasElement, 'License')).toBe('—')
        expect(codeTitles(canvasElement)).toEqual(['File 1 (of 1): contracts/token.vy', 'Contract ABI'])
        expect(canvas.queryByRole('button', {name: 'Outline'})).toBeNull()
    },
}

export const LongSource: StoryObj = {
    ...contractTab(sourcify({body: LONG})),
    play: async ({canvasElement}) => {
        const [box] = codeBoxes(canvasElement)
        expect(codeLines(canvasElement)[0]).toBe(1_344)
        expect(box.style.getPropertyValue('--digits')).toBe('4')
        expect(box.scrollHeight).toBeGreaterThan(box.clientHeight)
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

export const Unverified: StoryObj = {
    ...contractTab(sourcify({status: 404, body: NOT_VERIFIED})),
    play: async ({canvas, canvasElement}) => {
        expect(contractTabLink(canvasElement).querySelector('[data-slot=verified]')).toBeNull()
        expect(canvas.getByText('Not verified')).toBeVisible()
        expect(canvas.getByRole('link', {name: /How to verify/})).toHaveAttribute('href', 'https://docs.sourcify.dev/docs/how-to-verify/')
        expect(rowValue(canvasElement, 'Creation code')).toBe('2,048 bytes')
        expect(codeBoxes(canvasElement)).toEqual([])
    },
}

// a factory built it, so the index holds no create tx to show
export const UnverifiedFactoryBuilt: StoryObj = {
    ...contractTab(sourcify({status: 404, body: NOT_VERIFIED}), {address: factoryBuilt.id, created: [], asToken: factoryBuilt}),
    play: async ({canvas}) => {
        expect(canvas.getByText('Not verified')).toBeVisible()
        expect(canvas.queryByText('Creation tx')).toBeNull()
    },
}

export const ChainUnsupported: StoryObj = {
    ...contractTab(sourcify({status: 400, body: UNSUPPORTED_CHAIN})),
    play: async ({canvas}) => {
        expect(canvas.getByText('Unavailable')).toBeVisible()
        expect(canvas.getByText('Chain 32026 not found')).toBeVisible()
    },
}

export const SourcifyDown: StoryObj = {
    ...contractTab(sourcifyDown),
    play: async ({canvas, canvasElement}) => {
        expect(contractTabLink(canvasElement).querySelector('[data-slot=verified]')).toBeNull()
        expect(canvas.getByText('Unavailable')).toBeVisible()
        expect(rowValue(canvasElement, 'Creation code')).toBe('2,048 bytes')
    },
}

const calledTargets: {to: string; selector: Hex}[] = []

export const ReadContract: StoryObj = {
    ...contractTab([sourcify({body: NST}), nstRpc(req => calledTargets.push(req))], {searchParams: {tab: 'contract', view: 'read'}}),
    play: async ({canvas, canvasElement, userEvent}) => {
        calledTargets.length = 0
        expect(canvas.getByRole('tab', {name: 'Code'})).toHaveAttribute('aria-selected', 'false')
        expect(canvas.getByRole('tab', {name: 'Read Contract'})).toHaveAttribute('aria-selected', 'true')
        expect(canvas.getByText('6 functions')).toBeVisible()

        // 0-arg function auto-calls when expanded
        const nameCard = cardOf(canvasElement, 'read', NST_FNS.name.selector)
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        await waitFor(() => expect(within(nameCard).getByText('Numen Sample Token')).toBeVisible())
        expect(within(nameCard).getByText('string')).toBeVisible()

        // parameterized function validates inputs before hitting RPC
        const balCard = cardOf(canvasElement, 'read', NST_FNS.balanceOf.selector)
        await userEvent.click(within(balCard).getByRole('button', {name: /2\.\s*balanceOf/}))
        const callsBefore = calledTargets.length
        const addrInput = within(balCard).getByPlaceholderText('address')
        await userEvent.type(addrInput, 'not-an-address')
        await userEvent.click(within(balCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(balCard).getByRole('alert')).toHaveTextContent('Invalid address for address'))
        expect(calledTargets.length).toBe(callsBefore)

        // valid address sends eth_call to the contract address and decodes uint256
        await userEvent.clear(addrInput)
        await userEvent.type(addrInput, alice)
        await userEvent.click(within(balCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(balCard).getByText('1000000000000000000')).toBeVisible())
        expect(calledTargets.at(-1)).toEqual({to: contract.toLowerCase(), selector: NST_FNS.balanceOf.selector})
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

const expandCalls: Hex[] = []

export const ReadExpandAndReset: StoryObj = {
    ...contractTab([sourcify({body: NST}), nstRpc(req => expandCalls.push(req.selector))], {searchParams: {tab: 'contract', view: 'read'}}),
    play: async ({canvas, canvasElement, userEvent}) => {
        expandCalls.length = 0
        await userEvent.click(canvas.getByRole('button', {name: 'Expand'}))
        expect(canvas.getByRole('button', {name: 'Collapse'})).toBeVisible()

        // all four 0-arg getters auto-call; parameterized ones wait for user input
        await waitFor(() => expect(within(cardOf(canvasElement, 'read', NST_FNS.name.selector)).getByText('Numen Sample Token')).toBeVisible())
        await waitFor(() => expect(within(cardOf(canvasElement, 'read', NST_FNS.symbol.selector)).getByText('NST')).toBeVisible())
        await waitFor(() => expect(within(cardOf(canvasElement, 'read', NST_FNS.decimals.selector)).getByText('18')).toBeVisible())
        await waitFor(() => expect(within(cardOf(canvasElement, 'read', NST_FNS.totalSupply.selector)).getByText('1000000000000000000000000')).toBeVisible())
        expect(expandCalls).not.toContain(NST_FNS.balanceOf.selector)
        expect(expandCalls).not.toContain(NST_FNS.allowance.selector)

        const balCard = cardOf(canvasElement, 'read', NST_FNS.balanceOf.selector)
        await userEvent.type(within(balCard).getByPlaceholderText('address'), alice)

        // reset collapses every card and wipes inputs and decoded results
        await userEvent.click(canvas.getByRole('button', {name: 'Reset'}))
        expect(canvas.getByRole('button', {name: 'Expand'})).toBeVisible()
        expect(within(cardOf(canvasElement, 'read', NST_FNS.name.selector)).queryByText('Numen Sample Token')).toBeNull()
        await userEvent.click(within(balCard).getByRole('button', {name: /2\.\s*balanceOf/}))
        expect(within(balCard).getByPlaceholderText('address')).toHaveValue('')
    },
}

export const ReadAddZeroes: StoryObj = {
    ...contractTab(
        [
            sourcify({body: READ_RICH}),
            ethCall({[RICH_FNS.quote.selector]: encodeReturn(RICH_FNS.quote.item as AbiFunction, 1_500_000_000_000_000_000n)}),
        ],
        {searchParams: {tab: 'contract', view: 'read'}}
    ),
    play: async ({canvasElement, userEvent}) => {
        // pure decimal shift boundaries beyond IEEE-754 float precision
        expect(appendZeroes('', 18)).toBe('1000000000000000000')
        expect(appendZeroes('1.5', 18)).toBe('1500000000000000000')
        expect(appendZeroes('0.001', 18)).toBe('1000000000000000')
        expect(appendZeroes('1.23456', 2)).toBe('123.456')
        expect(appendZeroes('0.000', 6)).toBe('0')
        expect(appendZeroes('12345678901234567890.123456', 18)).toBe('12345678901234567890123456000000000000')
        expect(appendZeroes('abc', 18)).toBe('abc')

        const quoteCard = cardOf(canvasElement, 'read', RICH_FNS.quote.selector)
        await userEvent.click(within(quoteCard).getByRole('button', {name: /3\.\s*quote/}))

        // only uint256 param carries the + 0 button, not bool
        const triggers = within(quoteCard).getAllByRole('button', {name: '+ 0'})
        expect(triggers).toHaveLength(1)

        const amountInput = within(quoteCard).getByPlaceholderText('amount (uint256)')
        await userEvent.type(amountInput, '1.5')
        await userEvent.click(triggers[0])

        const body = within(document.body)
        const dialog = await body.findByRole('dialog')
        await waitFor(() => expect(within(dialog).getByText('Add Zeroes')).toBeVisible())
        expect(within(dialog).getByText('Add eighteen zeroes')).toBeVisible()

        // switch across 10^6 and 10^8 presets before applying 10^18
        const selectTrigger = () => within(dialog).getByRole('combobox', {name: 'Power of ten'})
        await userEvent.click(selectTrigger())
        await userEvent.click(await body.findByRole('option', {name: /^10[\s^]?6$/}))
        await waitFor(() => expect(body.queryByRole('listbox')).toBeNull())
        expect(within(dialog).getByText('Add six zeroes')).toBeVisible()
        await userEvent.click(selectTrigger())
        await userEvent.click(await body.findByRole('option', {name: /^10[\s^]?8$/}))
        await waitFor(() => expect(body.queryByRole('listbox')).toBeNull())
        expect(within(dialog).getByText('Add eight zeroes')).toBeVisible()
        await userEvent.click(selectTrigger())
        await userEvent.click(await body.findByRole('option', {name: /^10[\s^]?18$/}))
        await waitFor(() => expect(body.queryByRole('listbox')).toBeNull())
        await userEvent.click(within(dialog).getByRole('button', {name: 'Add'}))
        await waitFor(() => expect(amountInput).toHaveValue('1500000000000000000'))
        await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())

        // custom zeroes: disabled on empty and 0, strips non-digits and clamps to 77, Cancel resets and leaves input untouched
        await userEvent.click(triggers[0])
        const clampedDialog = await body.findByRole('dialog')
        await waitFor(() => expect(within(clampedDialog).getByRole('combobox', {name: 'Power of ten'})).toBeVisible())
        await userEvent.click(within(clampedDialog).getByRole('combobox', {name: 'Power of ten'}))
        await userEvent.click(await body.findByRole('option', {name: 'Custom'}))
        await waitFor(() => expect(body.queryByRole('listbox')).toBeNull())
        expect(within(clampedDialog).getByText('Example: 3 to add three (000) zeroes.')).toBeVisible()
        const customInput = within(clampedDialog).getByPlaceholderText('Enter the number of zeroes to add')
        const addBtn = within(clampedDialog).getByRole('button', {name: 'Add'})
        expect(addBtn).toBeDisabled()
        await userEvent.type(customInput, '0')
        expect(addBtn).toBeDisabled()
        await userEvent.clear(customInput)
        await userEvent.type(customInput, '99abc')
        expect(customInput).toHaveValue('77')
        expect(addBtn).toBeEnabled()
        await userEvent.click(within(clampedDialog).getByRole('button', {name: 'Cancel'}))
        await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())
        expect(amountInput).toHaveValue('1500000000000000000')

        // reopen confirms Cancel reset preset back to 10^18, then apply custom 3 zeroes
        await userEvent.click(triggers[0])
        const customDialog = await body.findByRole('dialog')
        await waitFor(() => expect(within(customDialog).getByText('Add eighteen zeroes')).toBeVisible())
        await userEvent.click(within(customDialog).getByRole('combobox', {name: 'Power of ten'}))
        await userEvent.click(await body.findByRole('option', {name: 'Custom'}))
        await waitFor(() => expect(body.queryByRole('listbox')).toBeNull())
        await userEvent.type(within(customDialog).getByPlaceholderText('Enter the number of zeroes to add'), '3')
        await userEvent.click(within(customDialog).getByRole('button', {name: 'Add'}))
        await waitFor(() => expect(amountInput).toHaveValue('1500000000000000000000'))
    },
}

const LEN_15_NOTE = 'a'.repeat(15)
const LEN_16_NOTE = 'b'.repeat(16)
const LEN_200_NOTE = 'c'.repeat(200)
const LEN_201_NOTE = 'n'.repeat(201)
const HASH_EMPTY = `0x${'00'.repeat(32)}`
const HASH_LEN_15 = `0x${'15'.repeat(32)}`
const HASH_LEN_16 = `0x${'16'.repeat(32)}`
const HASH_HEX_SHORT = `0x${'17'.repeat(32)}`
const HASH_LEN_200 = `0x${'20'.repeat(32)}`
const HASH_LONG = `0x${'ab'.repeat(32)}`

export const ReadComplexTypes: StoryObj = {
    ...contractTab(
        [
            sourcify({body: READ_RICH}),
            ethCall({
                [RICH_FNS.owner.selector]: encodeReturn(RICH_FNS.owner.item as AbiFunction, alice),
                [RICH_FNS.getReserves.selector]: encodeReturn(RICH_FNS.getReserves.item as AbiFunction, [123456n, 789012n, 1700000000]),
                [RICH_FNS.legacyRate.selector]: encodeReturn(RICH_FNS.legacyRate.item as AbiFunction, 42n),
                [RICH_FNS.batchBalances.selector]: encodeReturn(RICH_FNS.batchBalances.item as AbiFunction, [100n, 250n]),
                [RICH_FNS.getPosition.selector]: encodeReturn(RICH_FNS.getPosition.item as AbiFunction, {owner: bob, shares: 999n, active: true}),
                [RICH_FNS.checkHash.selector]: req => {
                    const tail = req.data.slice(-64)
                    const value =
                        tail === '00'.repeat(32)
                            ? ''
                            : tail === '15'.repeat(32)
                              ? LEN_15_NOTE
                              : tail === '16'.repeat(32)
                                ? LEN_16_NOTE
                                : tail === '17'.repeat(32)
                                  ? '0x12'
                                  : tail === '20'.repeat(32)
                                    ? LEN_200_NOTE
                                    : LEN_201_NOTE
                    return encodeReturn(RICH_FNS.checkHash.item as AbiFunction, value)
                },
                [RICH_FNS.ping.selector]: {result: '0x'},
                [RICH_FNS.feeTier.selector]: encodeReturn(RICH_FNS.feeTier.item as AbiFunction, 30n),
                [RICH_FNS.feeAccountTier.selector]: encodeReturn(RICH_FNS.feeAccountTier.item as AbiFunction, 15n),
            }),
        ],
        {searchParams: {tab: 'contract', view: 'read'}}
    ),
    play: async ({canvasElement, userEvent}) => {
        // verify non-UI scalar coercions: negative hex rejected, empty string allowed, fixed array length enforced
        expect(() => parseParamValue({name: 'x', type: 'int256'}, '-0xff')).toThrow('Invalid integer')
        expect(parseParamValue({name: 's', type: 'string'}, '')).toBe('')
        expect(() => parseParamValue({name: 'a', type: 'uint256[2]'}, '[1]')).toThrow('Expected array of length 2')

        // address output links to /address/...
        const ownerCard = cardOf(canvasElement, 'read', RICH_FNS.owner.selector)
        await userEvent.click(within(ownerCard).getByRole('button', {name: /1\.\s*owner/}))
        await waitFor(() => expect(within(ownerCard).getByRole('link')).toHaveAttribute('href', `/address/${alice.toLowerCase()}`))

        // multi-output with named fields
        const reservesCard = cardOf(canvasElement, 'read', RICH_FNS.getReserves.selector)
        await userEvent.click(within(reservesCard).getByRole('button', {name: /2\.\s*getReserves/}))
        await waitFor(() => expect(within(reservesCard).getByText('123456')).toBeVisible())
        expect(within(reservesCard).getByText('789012')).toBeVisible()
        expect(within(reservesCard).getByText('1700000000')).toBeVisible()

        // legacy constant: true getter
        const legacyCard = cardOf(canvasElement, 'read', RICH_FNS.legacyRate.selector)
        await userEvent.click(within(legacyCard).getByRole('button', {name: /4\.\s*legacyRate/}))
        await waitFor(() => expect(within(legacyCard).getByText('42')).toBeVisible())

        // comma-separated address[] input + list output
        const batchCard = cardOf(canvasElement, 'read', RICH_FNS.batchBalances.selector)
        await userEvent.click(within(batchCard).getByRole('button', {name: /5\.\s*batchBalances/}))
        await userEvent.type(within(batchCard).getByPlaceholderText('accounts (address[])'), `${alice}, ${bob}`)
        await userEvent.click(within(batchCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(batchCard).getByText('100')).toBeVisible())
        expect(within(batchCard).getByText('250')).toBeVisible()

        // JSON object tuple input + tuple output
        const posCard = cardOf(canvasElement, 'read', RICH_FNS.getPosition.selector)
        await userEvent.click(within(posCard).getByRole('button', {name: /6\.\s*getPosition/}))
        await userEvent.click(within(posCard).getByPlaceholderText(/req \(/))
        await userEvent.paste(JSON.stringify({token: alice, amount: '500'}))
        await userEvent.click(within(posCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(posCard).getByText('999')).toBeVisible())
        expect(within(posCard).getByRole('link')).toHaveAttribute('href', `/address/${bob.toLowerCase()}`)

        // empty string, COPY_MIN_LEN (15 vs 16 and 0x prefix), and LONG_SCALAR_LEN (200 vs 201) cutoffs
        const hashCard = cardOf(canvasElement, 'read', RICH_FNS.checkHash.selector)
        await userEvent.click(within(hashCard).getByRole('button', {name: /7\.\s*checkHash/}))
        const hashInput = within(hashCard).getByPlaceholderText('digest (bytes32)')
        const callHash = async (digest: string) => {
            await userEvent.clear(hashInput)
            await userEvent.type(hashInput, digest)
            await userEvent.click(within(hashCard).getByRole('button', {name: 'Call'}))
        }
        await callHash(HASH_EMPTY)
        await waitFor(() => expect(within(hashCard).getByText('""')).toBeVisible())
        expect(within(hashCard).queryByRole('button', {name: 'copy'})).toBeNull()

        await callHash(HASH_LEN_15)
        await waitFor(() => expect(within(hashCard).getByText(LEN_15_NOTE)).toBeVisible())
        expect(within(hashCard).queryByRole('button', {name: 'copy'})).toBeNull()

        await callHash(HASH_LEN_16)
        await waitFor(() => expect(within(hashCard).getByText(LEN_16_NOTE)).toBeVisible())
        expect(within(hashCard).getByRole('button', {name: 'copy'})).toBeVisible()

        await callHash(HASH_HEX_SHORT)
        await waitFor(() => expect(within(hashCard).getByText('0x12')).toBeVisible())
        expect(within(hashCard).getByRole('button', {name: 'copy'})).toBeVisible()

        await callHash(HASH_LEN_200)
        await waitFor(() => expect(within(hashCard).getByText(LEN_200_NOTE)).toBeVisible())
        expect(within(hashCard).queryByRole('button', {name: 'More'})).toBeNull()

        await callHash(HASH_LONG)
        const moreBtn = await within(hashCard).findByRole('button', {name: 'More'})
        await userEvent.click(moreBtn)
        expect(within(hashCard).getByRole('button', {name: 'Less'})).toBeVisible()

        // zero-output function shows No value return
        const pingCard = cardOf(canvasElement, 'read', RICH_FNS.ping.selector)
        await userEvent.click(within(pingCard).getByRole('button', {name: /8\.\s*ping/}))
        await waitFor(() => expect(within(pingCard).getByText('No value return')).toBeVisible())

        // overloaded functions remain separate cards by selector
        const fee1 = cardOf(canvasElement, 'read', RICH_FNS.feeTier.selector)
        const fee2 = cardOf(canvasElement, 'read', RICH_FNS.feeAccountTier.selector)
        expect(fee1).not.toBe(fee2)
        await userEvent.click(within(fee1).getByRole('button', {name: /9\.\s*fee/}))
        await userEvent.type(within(fee1).getByPlaceholderText('tier (uint256)'), '1')
        await userEvent.click(within(fee1).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(fee1).getByText('30')).toBeVisible())

        // copy dropdown exposes exact TronScan menu labels
        await userEvent.click(within(ownerCard).getByRole('button', {name: 'Copy owner'}))
        const body = within(document.body)
        await waitFor(() => expect(body.getByRole('menuitem', {name: 'Copy Function Name'})).toBeVisible())
        expect(body.getByRole('menuitem', {name: 'Copy Method ID'})).toBeVisible()
        await userEvent.keyboard('{Escape}')

        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

const PANIC_OVERFLOW = encodeErrorResult({
    abi: [{type: 'error', name: 'Panic', inputs: [{name: 'code', type: 'uint256'}]}],
    errorName: 'Panic',
    args: [0x11n],
})

const PANIC_UNKNOWN = encodeErrorResult({
    abi: [{type: 'error', name: 'Panic', inputs: [{name: 'code', type: 'uint256'}]}],
    errorName: 'Panic',
    args: [0x99n],
})

const CUSTOM_ERR = encodeErrorResult({
    abi: extractAbiErrors(READ_RICH.abi),
    errorName: 'InsufficientLiquidity',
    args: [10n, 50n],
})

const readErrorsRpc = http.post(PUBLIC_RPC_URL, async ({request}) => {
    const body = (await request.json()) as {id?: unknown; params?: [{data?: string}]}
    const id = body.id ?? 1
    const data = ((body.params?.[0]?.data ?? '0x') as string).toLowerCase() as Hex
    const selector = data.slice(0, 10) as Hex
    switch (selector) {
        case RICH_FNS.owner.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, ...encodeRevert('insufficient balance')})
        case RICH_FNS.getReserves.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: 3, message: 'execution reverted', data: PANIC_OVERFLOW}})
        case RICH_FNS.legacyRate.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: 3, message: 'execution reverted', data: CUSTOM_ERR}})
        case RICH_FNS.quote.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: 3, message: 'execution reverted: ', data: '0x'}})
        case RICH_FNS.batchBalances.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: 3, message: 'execution reverted', data: PANIC_UNKNOWN}})
        case RICH_FNS.getPosition.selector:
            return new HttpResponse('not json', {status: 200, headers: {'content-type': 'text/plain'}})
        case RICH_FNS.checkHash.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, result: 123})
        case RICH_FNS.ping.selector:
            return HttpResponse.error()
        case RICH_FNS.feeTier.selector:
            return HttpResponse.json({jsonrpc: '2.0', id, result: data.endsWith('02') ? '0x1234' : '0x'})
        case RICH_FNS.feeAccountTier.selector:
            return HttpResponse.json({error: 'rpc error'}, {status: 500})
        default:
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: -32000, message: `No mock handler for ${selector}`}})
    }
})

export const ReadErrors: StoryObj = {
    ...contractTab([sourcify({body: READ_RICH}), readErrorsRpc], {searchParams: {tab: 'contract', view: 'read'}}),
    play: async ({canvasElement, userEvent}) => {
        const ownerCard = cardOf(canvasElement, 'read', RICH_FNS.owner.selector)
        await userEvent.click(within(ownerCard).getByRole('button', {name: /1\.\s*owner/}))
        await waitFor(() => expect(within(ownerCard).getByRole('alert')).toHaveTextContent('Execution reverted: insufficient balance'))

        const reservesCard = cardOf(canvasElement, 'read', RICH_FNS.getReserves.selector)
        await userEvent.click(within(reservesCard).getByRole('button', {name: /2\.\s*getReserves/}))
        await waitFor(() => expect(within(reservesCard).getByRole('alert')).toHaveTextContent('Execution reverted: Panic(0x11) (Arithmetic overflow or underflow)'))

        const legacyCard = cardOf(canvasElement, 'read', RICH_FNS.legacyRate.selector)
        await userEvent.click(within(legacyCard).getByRole('button', {name: /4\.\s*legacyRate/}))
        await waitFor(() => expect(within(legacyCard).getByRole('alert')).toHaveTextContent('Execution reverted: InsufficientLiquidity(10, 50)'))

        // trailing colon from pallet-revive bare revert is trimmed cleanly
        const quoteCard = cardOf(canvasElement, 'read', RICH_FNS.quote.selector)
        await userEvent.click(within(quoteCard).getByRole('button', {name: /3\.\s*quote/}))
        await userEvent.type(within(quoteCard).getByPlaceholderText('amount (uint256)'), '1')
        await userEvent.type(within(quoteCard).getByPlaceholderText('includeFee (bool)'), 'true')
        await userEvent.click(within(quoteCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(quoteCard).getByRole('alert')).toHaveTextContent(/^execution reverted$/))

        // unknown Panic code omits parenthesized reason
        const batchCard = cardOf(canvasElement, 'read', RICH_FNS.batchBalances.selector)
        await userEvent.click(within(batchCard).getByRole('button', {name: /5\.\s*batchBalances/}))
        await userEvent.type(within(batchCard).getByPlaceholderText('accounts (address[])'), alice)
        await userEvent.click(within(batchCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(batchCard).getByRole('alert')).toHaveTextContent(/^Execution reverted: Panic\(0x99\)$/))

        // invalid JSON payload
        const posCard = cardOf(canvasElement, 'read', RICH_FNS.getPosition.selector)
        await userEvent.click(within(posCard).getByRole('button', {name: /6\.\s*getPosition/}))
        await userEvent.click(within(posCard).getByPlaceholderText(/req \(/))
        await userEvent.paste(JSON.stringify({token: alice, amount: '1'}))
        await userEvent.click(within(posCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(posCard).getByRole('alert')).toHaveTextContent('Invalid JSON response from RPC'))

        // non-hex RPC result format
        const hashCard = cardOf(canvasElement, 'read', RICH_FNS.checkHash.selector)
        await userEvent.click(within(hashCard).getByRole('button', {name: /7\.\s*checkHash/}))
        await userEvent.type(within(hashCard).getByPlaceholderText('digest (bytes32)'), HASH_EMPTY)
        await userEvent.click(within(hashCard).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(hashCard).getByRole('alert')).toHaveTextContent('Unexpected RPC result format'))

        // network failure
        const pingCard = cardOf(canvasElement, 'read', RICH_FNS.ping.selector)
        await userEvent.click(within(pingCard).getByRole('button', {name: /8\.\s*ping/}))
        await waitFor(() => expect(within(pingCard).getByRole('alert')).toHaveTextContent(/RPC request failed:/))

        // empty 0x return and truncated undecodable output
        const fee1 = cardOf(canvasElement, 'read', RICH_FNS.feeTier.selector)
        await userEvent.click(within(fee1).getByRole('button', {name: /9\.\s*fee/}))
        const tierInput = within(fee1).getByPlaceholderText('tier (uint256)')
        await userEvent.type(tierInput, '1')
        await userEvent.click(within(fee1).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(fee1).getByRole('alert')).toHaveTextContent('No data returned (0x)'))
        await userEvent.clear(tierInput)
        await userEvent.type(tierInput, '2')
        await userEvent.click(within(fee1).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(fee1).getByRole('alert')).toHaveTextContent(/^Failed to decode output:/))

        // non-2xx HTTP status
        const fee2 = cardOf(canvasElement, 'read', RICH_FNS.feeAccountTier.selector)
        await userEvent.click(within(fee2).getByRole('button', {name: /10\.\s*fee/}))
        await userEvent.type(within(fee2).getByPlaceholderText('account (address)'), alice)
        await userEvent.type(within(fee2).getByPlaceholderText('tier (uint256)'), '1')
        await userEvent.click(within(fee2).getByRole('button', {name: 'Call'}))
        await waitFor(() => expect(within(fee2).getByRole('alert')).toHaveTextContent('RPC HTTP 500'))
    },
}

export const ReadSearch: StoryObj = {
    ...contractTab([sourcify({body: NST}), nstRpc()], {searchParams: {tab: 'contract', view: 'read'}}),
    play: async ({canvas, canvasElement, userEvent}) => {
        const input = canvas.getByPlaceholderText('Search by Method Name / ID')
        await userEvent.type(input, 'bal')
        expect(canvas.getByText('1 of 6 functions')).toBeVisible()
        expect(cardOf(canvasElement, 'read', NST_FNS.balanceOf.selector)).toHaveTextContent('2.balanceOf')

        await userEvent.click(canvas.getByRole('button', {name: 'Clear search'}))
        expect(canvas.getByText('6 functions')).toBeVisible()

        // match by bare 4-byte selector without 0x
        await userEvent.type(input, NST_FNS.name.selector.slice(2))
        expect(canvas.getByText('1 of 6 functions')).toBeVisible()
        expect(cardOf(canvasElement, 'read', NST_FNS.name.selector)).toHaveTextContent('4.name')

        // empty result shows No Data
        await userEvent.clear(input)
        await userEvent.type(input, 'zzz_no_such_method')
        expect(within(tabPanel(canvasElement, 'Address')).getByText('No Data')).toBeVisible()
    },
}

export const ReadPermalink: StoryObj = {
    ...contractTab([sourcify({body: NST}), nstRpc()], {searchParams: {tab: 'contract', view: 'read', func: NST_FNS.name.selector}}),
    play: async ({canvasElement, userEvent}) => {
        const writeText = spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
        try {
            const nameCard = cardOf(canvasElement, 'read', NST_FNS.name.selector)
            await waitFor(() => expect(within(nameCard).getByText('Numen Sample Token')).toBeVisible())
            await userEvent.click(within(nameCard).getByRole('button', {name: 'Copy permalink for name'}))
            expect(writeText).toHaveBeenCalledTimes(1)
            const copied = new URL(writeText.mock.calls[0][0])
            expect(copied.searchParams.get('tab')).toBe('contract')
            expect(copied.searchParams.get('view')).toBe('read')
            expect(copied.searchParams.get('func')).toBe(NST_FNS.name.selector)
        } finally {
            writeText.mockRestore()
        }
    },
}

const proxyTargets: string[] = []
const PROXY_IMPL_2 = '0xe7f1725e7734ce288f8367e1bb143e90bb3f0512'
const FACET_FN: AbiFunction = {
    name: 'facetVersion',
    type: 'function',
    inputs: [],
    outputs: [{name: '', type: 'uint256', internalType: 'uint256'}],
    stateMutability: 'view',
}
const FACET_READ_FN = readFnBy([FACET_FN], f => f.name === 'facetVersion')
const PROXIED_MULTI = {
    ...PROXIED,
    proxyResolution: {
        isProxy: true,
        proxyType: 'DiamondProxy',
        implementations: [
            {address: PROXIED.proxyResolution.implementations[0].address, name: 'Token'},
            {address: PROXY_IMPL_2, name: 'VersionFacet'},
        ],
    },
}

export const ReadAsProxy: StoryObj = {
    ...contractTab(
        [
            sourcifyByAddress({
                [contract]: {body: PROXIED},
                [PROXY_IMPL]: {body: NST},
            }),
            nstRpc(req => proxyTargets.push(req.to)),
        ],
        {searchParams: {tab: 'contract', view: 'proxyread'}}
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        proxyTargets.length = 0
        expect(canvas.getByRole('tab', {name: 'Read as proxy'})).toHaveAttribute('aria-selected', 'true')
        expect(canvas.getByText('ABI for the implementation contract at:')).toBeVisible()
        const implLink = canvas.getByText('ABI for the implementation contract at:').parentElement!.querySelector('a')!
        expect(implLink).toHaveAttribute('href', `/address/${PROXY_IMPL}`)

        // proxy calls MUST target the proxy contract address, never the implementation
        const nameCard = cardOf(canvasElement, 'proxyread', NST_FNS.name.selector)
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        await waitFor(() => expect(within(nameCard).getByText('Numen Sample Token')).toBeVisible())
        expect(proxyTargets).toEqual([contract.toLowerCase()])
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

// multi-implementation proxy lists comma-separated implementation links and merges their read ABIs
export const ReadAsProxyMultiImpl: StoryObj = {
    ...contractTab(
        [
            sourcifyByAddress({
                [contract]: {body: PROXIED_MULTI},
                [PROXY_IMPL]: {body: NST},
                [PROXY_IMPL_2]: {body: {...NST, abi: [FACET_FN]}},
            }),
            ethCall(req => {
                proxyTargets.push(req.to)
                if (req.selector === FACET_READ_FN.selector) return encodeReturn(FACET_FN, 7n)
                return encodeReturn(NST_FNS.name.item as AbiFunction, 'Numen Sample Token')
            }),
        ],
        {searchParams: {tab: 'contract', view: 'proxyread'}}
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        proxyTargets.length = 0
        const notice = canvas.getByText('ABI for the implementation contract at:').parentElement!
        const links = [...notice.querySelectorAll('a')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([`/address/${PROXY_IMPL}`, `/address/${PROXY_IMPL_2}`])
        expect(within(notice).getByText(',')).toBeVisible()

        const facetCard = cardOf(canvasElement, 'proxyread', FACET_READ_FN.selector)
        await userEvent.click(within(facetCard).getByRole('button', {name: /7\.\s*facetVersion/}))
        await waitFor(() => expect(within(facetCard).getByText('7')).toBeVisible())
        expect(proxyTargets).toEqual([contract.toLowerCase()])
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
    },
}

// verified proxy implementation with no view/pure functions renders No Data without Expand/Reset controls
export const ReadAsProxyNoFunctions: StoryObj = {
    ...contractTab(
        sourcifyByAddress({
            [contract]: {body: PROXIED},
            [PROXY_IMPL]: {body: VAULT},
        }),
        {searchParams: {tab: 'contract', view: 'proxyread'}}
    ),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('ABI for the implementation contract at:')).toBeVisible()
        expect(within(tabPanel(canvasElement, 'Address')).getByText('No Data')).toBeVisible()
        expect(canvas.queryByText('Implementation contract is not verified.')).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Expand'})).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Reset'})).toBeNull()
    },
}

export const ReadAsProxyUnverifiedImpl: StoryObj = {
    ...contractTab(
        sourcifyByAddress({
            [contract]: {body: PROXIED},
            [PROXY_IMPL]: {status: 404, body: NOT_VERIFIED},
        }),
        {searchParams: {tab: 'contract', view: 'proxyread'}}
    ),
    play: async ({canvas}) => {
        expect(canvas.getByText('ABI for the implementation contract at:')).toBeVisible()
        expect(canvas.getByText('Implementation contract is not verified.')).toBeVisible()
        expect(canvas.getByRole('link', {name: /How to verify/})).toHaveAttribute('href', 'https://docs.sourcify.dev/docs/how-to-verify/')
    },
}

export const ReadNoFunctions: StoryObj = {
    ...contractTab(sourcify({body: VAULT}), {searchParams: {tab: 'contract', view: 'read'}}),
    play: async ({canvas, canvasElement}) => {
        expect(within(tabPanel(canvasElement, 'Address')).getByText('No Data')).toBeVisible()
        expect(canvas.queryByRole('button', {name: 'Expand'})).toBeNull()
    },
}

// switching between Code, Read Contract, and Read as proxy clears active search state and syncs URL params
export const ViewSwitching: StoryObj = {
    ...contractTab(
        [
            sourcifyByAddress({
                [contract]: {body: PROXIED},
                [PROXY_IMPL]: {body: NST},
            }),
            nstRpc(),
        ],
        {searchParams: {tab: 'contract', view: 'code', func: NST_FNS.name.selector}}
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const codeTab = canvas.getByRole('tab', {name: 'Code'})
        const readTab = canvas.getByRole('tab', {name: 'Read Contract'})
        const proxyTab = canvas.getByRole('tab', {name: 'Read as proxy'})
        expect(codeTab).toHaveAttribute('aria-selected', 'true')

        const codeSearch = canvas.getByPlaceholderText('Search code')
        await userEvent.type(codeSearch, 'Token')
        expect(canvasElement.querySelector('[data-slot=search-count]')).not.toBeNull()

        await userEvent.click(readTab)
        await waitFor(() => expect(readTab).toHaveAttribute('aria-selected', 'true'))
        await waitFor(() => expect(urlUpdates.mock.lastCall?.[0].searchParams.get('view')).toBe('read'))
        expect(urlUpdates.mock.lastCall![0].searchParams.get('func')).toBeNull()
        const methodSearch = canvas.getByPlaceholderText('Search by Method Name / ID')
        expect(methodSearch).toHaveValue('')
        await userEvent.type(methodSearch, 'name')
        expect(canvas.getByText('1 of 6 functions')).toBeVisible()

        await userEvent.click(proxyTab)
        await waitFor(() => expect(proxyTab).toHaveAttribute('aria-selected', 'true'))
        await waitFor(() => expect(urlUpdates.mock.lastCall?.[0].searchParams.get('view')).toBe('proxyread'))
        expect(canvas.getByPlaceholderText('Search by Method Name / ID')).toHaveValue('')

        await userEvent.click(codeTab)
        await waitFor(() => expect(codeTab).toHaveAttribute('aria-selected', 'true'))
        await waitFor(() => expect(urlUpdates.mock.lastCall?.[0].searchParams.get('view')).toBeNull())
        expect(canvas.getByPlaceholderText('Search code')).toHaveValue('')
    },
}

// requesting an unavailable view (proxyread on a non-proxy contract) falls back to Code
export const UnavailableViewFallback: StoryObj = {
    ...contractTab(sourcify({body: NST}), {searchParams: {tab: 'contract', view: 'proxyread'}}),
    play: async ({canvas}) => {
        expect(canvas.getByRole('tab', {name: 'Code'})).toHaveAttribute('aria-selected', 'true')
        expect(canvas.queryByRole('tab', {name: 'Read as proxy'})).toBeNull()
        expect(canvas.getByRole('heading', {name: 'Contract Code'})).toBeVisible()
    },
}

export const ReadRpcUnconfigured: StoryObj = {
    ...contractTab(sourcify({body: NST}), {searchParams: {tab: 'contract', view: 'read'}}),
    render: () => (
        <ContractTabs
            address={contract}
            verified
            readFunctions={extractReadFunctions(NST.abi)}
            readErrors={[]}
            proxyRead={null}
            rpcUrl={null}
            codeContent={null}
        />
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(canvas.getByText('RPC endpoint is not configured.')).toBeVisible()
        const nameCard = cardOf(canvasElement, 'read', NST_FNS.name.selector)
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        expect(within(nameCard).getByRole('button', {name: 'Call'})).toBeDisabled()
    },
}
