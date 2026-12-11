import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {evmAddress, FRONTIER_SPEC, NUMN, pair, REVIVE_SPEC, token, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectPagersFit, tabCount} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import {sourcifyByAddress, sourcifyContracts, sourcifyContractsDown, sourcifyContractsEmpty, type SourcifyListItem} from '../../../../.storybook/sourcify'
import EvmAddressPage from './page'
import {addressPage, alice, type PublishedContractMock} from './page.stories.helpers'

export default {title: 'Pages/EVM Address/Contracts Published', ...pageMeta(EvmAddressPage)}

const CONTRACTS_TAB = {tab: 'contracts'}
const DEPLOYER = '0xc72c05f9a8605f69a05c4f88c386454fc9522778'
const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const FACTORY_ADDR = '0x059e1b38e1d3e7daa5630a3c9aa2a81aab006423'
const UNVERIFIED_ADDR = evmAddress(91)
const LP_PAIR = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
const UNNAMED_TOKEN = token(2, {name: null, symbol: null})
const PARTIAL_ADDR = UNNAMED_TOKEN.id

const summaryBody = (name: string, fqn = `contracts/${name}.sol:${name}`) => ({
    compilation: {
        language: 'Solidity',
        compiler: 'solc',
        compilerVersion: '0.8.24+commit.e11b9ed9',
        name,
        fullyQualifiedName: fqn,
        compilerSettings: {optimizer: {enabled: true, runs: 200}},
    },
})

const ONE_ROW: PublishedContractMock[] = [
    {
        id: FACTORY_ADDR,
        deployBlock: 681_335,
        deployTimestamp: '2026-11-29T18:10:04.000Z',
        txCount: 1,
        balance: '0',
    },
]

const ONE_VERIFIED: SourcifyListItem[] = [
    {address: FACTORY_ADDR, match: 'exact_match', verifiedAt: '2026-11-29T18:33:05Z', matchId: '60246150'},
]

const EVERY_ROW: PublishedContractMock[] = [
    {
        id: FACTORY_ADDR,
        deployBlock: 681_335,
        deployTimestamp: '2026-11-29T18:10:04.000Z',
        txCount: 1,
        balance: '0',
    },
    {
        id: UNVERIFIED_ADDR,
        deployBlock: 640_120,
        deployTimestamp: '2026-11-22T09:15:30.000Z',
        txCount: 7,
        balance: '12500048192000000000',
    },
    {
        id: PARTIAL_ADDR,
        deployBlock: 600_400,
        deployTimestamp: '2026-11-05T12:00:00.000Z',
        token: UNNAMED_TOKEN,
        txCount: 19,
        balance: '0',
    },
    {
        id: LP_PAIR.id,
        deployBlock: 550_200,
        deployTimestamp: '2026-10-19T16:48:22.000Z',
        token: LP_PAIR,
        txCount: 349,
        balance: units(125, 18),
    },
    {
        id: HYPERLANE_BRIDGE,
        deployBlock: 490_010,
        deployTimestamp: '2026-09-26T11:20:41.000Z',
        txCount: 1_204,
        balance: '6940536307730914544655083',
    },
    {
        id: WTMR.id,
        deployBlock: 412_000,
        deployTimestamp: '2026-09-20T08:35:06.000Z',
        token: WTMR,
        txCount: 48_312,
        balance: '0',
    },
]

const EVERY_VERIFIED: SourcifyListItem[] = [
    {address: FACTORY_ADDR, match: 'exact_match', verifiedAt: '2026-11-29T18:33:05Z', matchId: '101'},
    {address: PARTIAL_ADDR, match: 'match', verifiedAt: '2026-11-05T13:15:00Z', matchId: '102'},
    {address: LP_PAIR.id, match: 'exact_match', verifiedAt: '2026-10-19T17:02:11Z', matchId: '103'},
    {address: HYPERLANE_BRIDGE, match: 'exact_match', verifiedAt: '2026-09-26T12:05:19Z', matchId: '104'},
    {address: WTMR.id, match: 'exact_match', verifiedAt: '2026-09-21T14:12:08Z', matchId: '105'},
]

const EVERY_SUMMARIES = {
    [FACTORY_ADDR]: {body: summaryBody('NumenFungibleFactory', 'contracts/assets/fungible/NumenFungibleFactory.sol:NumenFungibleFactory')},
    [PARTIAL_ADDR]: {body: summaryBody('CrossChainTokenMessengerUpgradeable')},
    [LP_PAIR.id]: {body: summaryBody('UniswapV2Pair')},
    [HYPERLANE_BRIDGE]: {body: summaryBody('HypNative')},
    [WTMR.id]: {body: summaryBody('WrappedWTMR')},
}

const MANY_ROWS: PublishedContractMock[] = Array.from({length: 45}, (_, i) => {
    const height = 400_000 + i * 2_500
    const ts = new Date(Date.UTC(2026, 8, 15, 0, i * 37, 0)).toISOString()
    return {
        id: evmAddress(200 + i),
        deployBlock: height,
        deployTimestamp: ts,
        txCount: (i + 1) * 13,
        balance: i % 3 === 0 ? units((i + 1) * 10, 18) : '0',
    }
})

// one published contract still renders the full 7-column header and 1-page pager
export const One: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {published: ONE_ROW, specVersion: REVIVE_SPEC},
        CONTRACTS_TAB,
        [sourcifyContracts(ONE_VERIFIED), sourcifyByAddress({[FACTORY_ADDR]: {body: summaryBody('NumenFungibleFactory')}})]
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(tabCount(canvasElement, 'contracts')).toBe('1')
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent?.trim())).toEqual([
            'Address',
            'Name',
            'Created At(UTC)',
            'Token Name',
            'Result/Verified At (UTC)',
            'NUMN Balance',
            'Transactions',
        ])
        expect(columnTexts(table, 'Name')).toEqual(['NumenFungibleFactory'])
        expect(columnTexts(table, 'Transactions')).toEqual(['1'])
        expectPagersFit(canvasElement)
    }),
}

// verified token, LP pair, well-known contract, unverified contract, partial match, tooltips, and synced timezone switch
export const EveryCase: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {published: EVERY_ROW, specVersion: REVIVE_SPEC},
        CONTRACTS_TAB,
        [sourcifyContracts(EVERY_VERIFIED), sourcifyByAddress(EVERY_SUMMARIES)]
    ),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(tabCount(canvasElement, 'contracts')).toBe('6')
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'Name')).toEqual([
            'NumenFungibleFactory',
            '—',
            'CrossChainTokenMessengerUpgradeable',
            'UniswapV2Pair',
            'HypNative',
            'WrappedWTMR',
        ])
        expect(columnTexts(table, 'Transactions')).toEqual(['1', '7', '19', '349', '1,204', '48,312'])

        // token rows show plain address so Token Name does not repeat the token symbol; well-known non-token keeps its label
        const addrCells = columnTexts(table, 'Address')
        expect(addrCells[4]).toContain('Hyperlane Bridge')
        expect(addrCells[5]).toContain(shortHash(WTMR.id))

        const tokenCells = columnTexts(table, 'Token Name')
        expect(tokenCells[2]).toContain('Unknown')
        expect(tokenCells[3]).toContain('NumenDEX LP Token')
        expect(tokenCells[3]).toContain('LP NUMN/wWTMR')
        expect(tokenCells[5]).toContain('Wrapped WTMR')
        expect(tokenCells[5]).toContain('(wWTMR)')

        const verifiedCells = columnTexts(table, 'Result/Verified At (UTC)')
        expect(verifiedCells[0]).toContain('Verified')
        expect(verifiedCells[1]).toBe('Unverified')
        expect(verifiedCells[2]).toContain('Verified')
        expect(verifiedCells[3]).toContain('Verified')
        expect(verifiedCells[4]).toContain('Verified')
        expect(verifiedCells[5]).toContain('Verified')

        const balances = columnTexts(table, 'NUMN Balance')
        expect(balances).toEqual(['0', '≈12.5', '0', '125', '≈6.94M', '0'])

        const bodyRows = [...table.querySelectorAll('tbody tr')] as HTMLElement[]
        const exactBadge = within(bodyRows[0]).getByRole('link', {name: 'Verified'})
        await userEvent.hover(exactBadge)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Exact match via Sourcify')
        await userEvent.unhover(exactBadge)

        const partialBadge = within(bodyRows[2]).getByRole('link', {name: 'Verified'})
        await userEvent.hover(partialBadge)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Match via Sourcify')
        await userEvent.unhover(partialBadge)

        const fqnLink = within(bodyRows[0]).getByRole('link', {name: 'NumenFungibleFactory'})
        await userEvent.hover(fqnLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('contracts/assets/fungible/NumenFungibleFactory.sol:NumenFungibleFactory')
        await userEvent.unhover(fqnLink)

        const balHelp = canvas.getByLabelText('Only contains the number of NUMN within the contract')
        await userEvent.hover(balHelp)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Only contains the number of NUMN within the contract')
        await userEvent.unhover(balHelp)

        const approxBal = within(table).getByText('6.94M')
        await userEvent.hover(approxBal)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('6,940,536.307730914544655083 NUMN')
        await userEvent.unhover(approxBal)

        const toggle = canvas.getByRole('button', {name: 'Switch timezone'})
        const verifiedHead = canvas.getByRole('columnheader', {name: /Result\/Verified At/})
        expect(verifiedHead).toHaveTextContent('Result/Verified At (UTC)')
        await userEvent.click(toggle)
        await expect(verifiedHead).toHaveTextContent('Result/Verified At (Local)')
        await userEvent.click(toggle)
        await expect(verifiedHead).toHaveTextContent('Result/Verified At (UTC)')

        expectPagersFit(canvasElement)
    }),
}

// ascending order lists oldest deployments first, points the sort link back to clean default, and keeps order=asc in pager links
export const AscendingOrder: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {published: EVERY_ROW, specVersion: REVIVE_SPEC},
        {...CONTRACTS_TAB, order: 'asc'},
        [sourcifyContracts(EVERY_VERIFIED), sourcifyByAddress(EVERY_SUMMARIES)]
    ),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'Name')).toEqual([
            'WrappedWTMR',
            'HypNative',
            'UniswapV2Pair',
            'CrossChainTokenMessengerUpgradeable',
            '—',
            'NumenFungibleFactory',
        ])
        const sortLink = within(table).getByRole('link', {name: 'Created At'})
        expect(sortLink).toHaveAttribute('href', `/address/${DEPLOYER}?tab=contracts`)
        expect(sortLink.querySelector('.lucide-arrow-up')).not.toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        for (const a of pages) expect(new URL((a as HTMLAnchorElement).href).searchParams.get('order')).toBe('asc')
    },
}

// Sourcify outage degrades Name to dashes and Result/Verified At to Unavailable while keeping all on-chain columns intact
export const SourcifyUnavailable: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {published: EVERY_ROW.slice(0, 2), specVersion: REVIVE_SPEC},
        CONTRACTS_TAB,
        [sourcifyContractsDown]
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'Name')).toEqual(['—', '—'])
        expect(columnTexts(table, 'Result/Verified At (UTC)')).toEqual(['Unavailable', 'Unavailable'])
        expect(columnTexts(table, 'Transactions')).toEqual(['1', '7'])
    },
}

const DEGRADED_BLOCK_FALLBACK = evmAddress(97)
const DEGRADED_NO_SUMMARY = evmAddress(98)
const DEGRADED_NO_DEPLOY_META = evmAddress(99)

// missing deployTimestamp falls back to blocks query or em-dash, verified without summary degrades Name to em-dash, and empty verifiedAt hides the subtitle
export const DegradedMetadata: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {
            published: [
                {id: DEGRADED_BLOCK_FALLBACK, deployBlock: 670_000, deployTimestamp: null, txCount: 5, balance: '0'},
                {id: DEGRADED_NO_SUMMARY, deployBlock: 650_000, deployTimestamp: '2026-11-20T10:00:00.000Z', txCount: 3, balance: '0'},
                {id: DEGRADED_NO_DEPLOY_META, deployBlock: null, deployTimestamp: null, txCount: 0, balance: '0'},
            ],
            blockTimes: {670_000: '2026-11-25T14:20:00.000Z'},
            specVersion: REVIVE_SPEC,
        },
        CONTRACTS_TAB,
        [
            sourcifyContracts([
                {address: DEGRADED_BLOCK_FALLBACK, match: 'exact_match', verifiedAt: '', matchId: '201'},
                {address: DEGRADED_NO_SUMMARY, match: 'match', verifiedAt: '2026-11-20T11:00:00Z', matchId: '202'},
            ]),
            sourcifyByAddress({
                [DEGRADED_BLOCK_FALLBACK]: {body: summaryBody('BlockFallbackContract')},
            }),
        ]
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'Name')).toEqual(['BlockFallbackContract', '—', '—'])
        const created = columnTexts(table, /^Created At/)
        expect(created[0]).toContain('2026-11-25 14:20:00')
        expect(created[1]).toContain('2026-11-20 10:00:00')
        expect(created[2]).toBe('—')
        const verified = columnTexts(table, 'Result/Verified At (UTC)')
        expect(verified[0]).toBe('Verified')
        expect(verified[1]).toContain('Verified')
        expect(verified[1]).toContain('2026-11-20 11:00:00')
        expect(verified[2]).toBe('Unverified')
    },
}

// under Frontier contract balances resolve through the blake2 fallback mapping
export const FrontierBalances: StoryObj = {
    ...addressPage(
        alice,
        {
            published: [
                {id: evmAddress(95), deployBlock: 120_000, deployTimestamp: '2026-09-25T10:00:00.000Z', txCount: 4, balance: units(250, 18)},
                {id: evmAddress(96), deployBlock: 110_000, deployTimestamp: '2026-09-21T08:00:00.000Z', txCount: 1, balance: '0'},
            ],
            specVersion: FRONTIER_SPEC,
        },
        CONTRACTS_TAB,
        [sourcifyContractsEmpty]
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'NUMN Balance')).toEqual(['250', '0'])
        expect(columnTexts(table, 'Result/Verified At (UTC)')).toEqual(['Unverified', 'Unverified'])
    },
}

export const Many: StoryObj = {
    ...addressPage(DEPLOYER, {published: MANY_ROWS, specVersion: REVIVE_SPEC}, CONTRACTS_TAB, [sourcifyContractsEmpty]),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'contracts')).toBe('45')
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expectPagersFit(canvasElement)
    },
}

export const Page2: StoryObj = {
    ...addressPage(DEPLOYER, {published: MANY_ROWS, specVersion: REVIVE_SPEC}, {...CONTRACTS_TAB, page: '2'}, [sourcifyContractsEmpty]),
    play: async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(20)
        expectPagersFit(canvasElement)
    },
}

export const LastPage: StoryObj = {
    ...addressPage(DEPLOYER, {published: MANY_ROWS, specVersion: REVIVE_SPEC}, {...CONTRACTS_TAB, page: lastPage(MANY_ROWS.length)}, [sourcifyContractsEmpty]),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...addressPage(DEPLOYER, {published: MANY_ROWS, specVersion: REVIVE_SPEC}, {...CONTRACTS_TAB, page: '99'}, [sourcifyContractsEmpty]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No contracts published.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// an unrecognised order falls back to descending (newest first)
export const InvalidOrderFallback: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {published: EVERY_ROW, specVersion: REVIVE_SPEC},
        {...CONTRACTS_TAB, order: 'bogus'},
        [sourcifyContracts(EVERY_VERIFIED), sourcifyByAddress(EVERY_SUMMARIES)]
    ),
    play: all(cardsFit, async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'Name')[0]).toBe('NumenFungibleFactory')
        const sortLink = within(table).getByRole('link', {name: 'Created At'})
        expect(sortLink).toHaveAttribute('href', `/address/${DEPLOYER}?tab=contracts&order=asc`)
        expect(sortLink.querySelector('.lucide-arrow-down')).not.toBeNull()
    }),
}

// u128 max balance, INT_MAX transaction count, and a token name past 26 characters stay inside the card with a full-name tooltip
const LONG_TOKEN = token(4, {name: 'Very Long Interchain Governance Token Name', symbol: 'VLIGT'})

export const ExtremeAndLongNames: StoryObj = {
    ...addressPage(
        DEPLOYER,
        {
            published: [
                {
                    id: LONG_TOKEN.id,
                    deployBlock: 690_000,
                    deployTimestamp: '2026-12-01T00:00:00.000Z',
                    token: LONG_TOKEN,
                    txCount: 2_147_483_647,
                    balance: (2n ** 128n - 1n).toString(),
                },
            ],
            specVersion: REVIVE_SPEC,
        },
        CONTRACTS_TAB,
        [sourcifyContractsEmpty]
    ),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        const table = canvas.getByRole('columnheader', {name: 'Token Name'}).closest('table')!
        expect(columnTexts(table, 'Transactions')).toEqual(['2,147,483,647'])
        expect(columnTexts(table, 'NUMN Balance')).toEqual(['≈340.28E'])
        const tokenLink = within(table).getByRole('link', {name: /Very Long Interchain/})
        await userEvent.hover(tokenLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Very Long Interchain Governance Token Name (VLIGT)')
        await userEvent.unhover(tokenLink)
    }),
}
