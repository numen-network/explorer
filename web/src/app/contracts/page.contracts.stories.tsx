import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {WTMR} from '../../../../mock/fixtures/evm.js'
import {UNSUPPORTED_CHAIN} from '../../../../mock/fixtures/sourcify.js'
import {MAX_LIST_ROWS} from '@/lib/paging'
import {SOURCIFY_VERIFY_GUIDE} from '@/lib/sourcify'
import {all, cardsFit, columnTexts, expectFits, expectPagersFit, filterChips} from '../../../.storybook/fit'
import {withNetworkConfig} from '../../../.storybook/networkConfig'
import {lastPage, pageMeta} from '../../../.storybook/page'
import {sourcifyContractsDown, sourcifyContractsError} from '../../../.storybook/sourcify'
import ContractsPage from './page'
import {
    contractListRow,
    contractsListStory,
    deployerAddr,
    HYPERLANE_BRIDGE,
    LP_TOKEN,
    NATIVE_ERC20,
    ORBIT_TOKEN,
    plainContract,
    wellKnown,
    type MockContractListRow,
    type MockVerifiedContract,
} from './page.stories.helpers'

export default {title: 'Pages/Contracts/Contracts', ...pageMeta(ContractsPage), decorators: [wellKnown]}

const FACTORY = deployerAddr(50)
const EOA_A = deployerAddr(1)
const EOA_B = deployerAddr(2)

const MANY_ROWS: MockContractListRow[] = [
    contractListRow(WTMR.id, {
        deployer: EOA_A,
        deployBlock: 56_098,
        deployTimestamp: '2026-09-20T08:35:06.000Z',
        calls: 1_240,
        lastCallBlock: 999_900,
        lastCallTimestamp: '2026-11-20T11:45:00.000Z',
    }),
    contractListRow(HYPERLANE_BRIDGE, {
        deployer: FACTORY,
        deployBlock: 78_200,
        deployTimestamp: '2026-10-05T14:20:00.000Z',
        calls: 680,
        lastCallBlock: 999_700,
        lastCallTimestamp: '2026-11-20T10:15:00.000Z',
    }),
    contractListRow(LP_TOKEN.id, {
        deployer: FACTORY,
        deployBlock: 91_400,
        deployTimestamp: '2026-10-18T09:10:00.000Z',
        calls: 420,
        lastCallBlock: 998_500,
        lastCallTimestamp: '2026-11-19T22:00:00.000Z',
    }),
    contractListRow(NATIVE_ERC20, {
        deployer: null,
        deployBlock: null,
        deployTimestamp: null,
        calls: 310,
        lastCallBlock: 999_200,
        lastCallTimestamp: '2026-11-20T07:30:00.000Z',
    }),
    contractListRow(plainContract(0), {
        deployer: EOA_B,
        deployBlock: 102_000,
        deployTimestamp: '2026-10-25T16:00:00.000Z',
        calls: 95,
        lastCallBlock: 990_000,
        lastCallTimestamp: '2026-11-18T12:00:00.000Z',
    }),
    contractListRow(plainContract(1), {
        deployer: EOA_A,
        deployBlock: 115_500,
        deployTimestamp: '2026-11-04T11:05:00.000Z',
        calls: 42,
        lastCallBlock: 985_000,
        lastCallTimestamp: '2026-11-15T18:30:00.000Z',
    }),
    contractListRow(plainContract(2), {
        deployer: EOA_B,
        deployBlock: 120_800,
        deployTimestamp: '2026-11-12T06:40:00.000Z',
        calls: 3,
        lastCallBlock: 950_000,
        lastCallTimestamp: '2026-11-14T09:20:00.000Z',
    }),
    contractListRow(ORBIT_TOKEN.id, {
        deployer: EOA_A,
        deployBlock: 125_000,
        deployTimestamp: '2026-11-19T19:00:00.000Z',
        calls: 0,
        lastCallBlock: null,
        lastCallTimestamp: null,
    }),
]

const MANY_VERIFIED: MockVerifiedContract[] = [
    {
        address: WTMR.id,
        match: 'exact_match',
        verifiedAt: '2026-10-10T04:16:46Z',
        name: 'WrappedTMR',
        fullyQualifiedName: 'contracts/WrappedTMR.sol:WrappedTMR',
        compiler: 'solc',
        compilerVersion: '0.8.24+commit.e11b9ed9',
        license: 'MIT',
        optimizer: {enabled: true, runs: 200},
        hasConstructorArgs: true,
        hasLibraries: true,
    },
    {
        address: HYPERLANE_BRIDGE,
        match: 'match',
        verifiedAt: '2026-10-12T11:30:00Z',
        name: 'Mailbox',
        fullyQualifiedName: 'contracts/Mailbox.sol:Mailbox',
        compiler: 'solc',
        compilerVersion: '0.8.20+commit.a1b79de6',
        license: null,
        optimizer: {enabled: false, runs: 200},
    },
    {
        address: LP_TOKEN.id,
        match: 'exact_match',
        verifiedAt: '2026-10-20T09:15:00Z',
        name: 'VyperPair',
        fullyQualifiedName: 'contracts/VyperPair.vy:VyperPair',
        compiler: 'vyper',
        compilerVersion: '0.4.0+commit.e9db8d9f',
        license: 'GPL-3.0',
        optimizer: null,
    },
    {
        address: plainContract(0),
        match: 'exact_match',
        verifiedAt: '2026-11-01T10:00:00Z',
        summaryStatus: 500,
    },
    {
        address: plainContract(1),
        match: 'exact_match',
        verifiedAt: '2026-11-19T15:00:00Z',
        name: 'VeryLongProtocolGovernanceExecutorV2',
        fullyQualifiedName: 'contracts/gov/VeryLongProtocolGovernanceExecutorV2.sol:VeryLongProtocolGovernanceExecutorV2',
        compiler: 'solc',
        compilerVersion: '0.8.26+commit.8a97fa7a',
        license: 'Apache-2.0',
        optimizer: {enabled: true, runs: 1000},
    },
]

export const Empty: StoryObj = {
    ...contractsListStory([]),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No contracts yet.')).toBeVisible()
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 0]'])
        await expect(canvas.getByRole('link', {name: 'How to verify'})).toHaveAttribute('href', SOURCIFY_VERIFY_GUIDE)
    },
}

export const One: StoryObj = {
    ...contractsListStory([MANY_ROWS[0]], {verified: [MANY_VERIFIED[0]]}),
    beforeEach: () => () => localStorage.removeItem('timeMode'),
    play: async ({canvas, canvasElement, userEvent}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)

        expect(columnTexts(table, 'Contract Name')).toEqual(['WrappedTMR'])
        expect(columnTexts(table, 'Status')).toEqual(['Exact match'])
        expect(columnTexts(table, 'Calls')).toEqual(['1,240'])
        expect(columnTexts(table, 'Version')).toEqual(['0.8.24'])

        // Contract column carries SC badge, EOA creator does not
        const row = table.querySelector('tbody tr')!
        expect(within(row.children[0] as HTMLElement).getByText('SC')).toBeVisible()
        expect(within(row.children[3] as HTMLElement).queryByText('SC')).toBeNull()

        // Name and verified Status badge both jump to the contract's Code tab
        const contractHref = `/address/${WTMR.id}?tab=contract`
        expect(within(row.children[1] as HTMLElement).getByRole('link', {name: 'WrappedTMR'})).toHaveAttribute('href', contractHref)
        const statusLink = within(row.children[2] as HTMLElement).getByRole('link', {name: 'Exact match'})
        expect(statusLink).toHaveAttribute('href', contractHref)

        // Hovering verified Status badge reveals Sourcify verification metadata
        await userEvent.hover(statusLink)
        const tip = await within(document.body).findByRole('tooltip')
        expect(tip).toHaveTextContent('Exact match via Sourcify')
        expect(tip).toHaveTextContent('Verified On')
        expect(tip).toHaveTextContent('MIT')
        expect(tip).toHaveTextContent('Optimization Enabled (200 runs) · Constructor Arguments · External Libraries')
        await userEvent.unhover(statusLink)

        // Compact timezone switch on Deployed On toggles (UTC) <-> (Local)
        const tz = canvas.getByRole('button', {name: 'Switch timezone'})
        if (tz.getAttribute('aria-pressed') === 'true') await userEvent.click(tz)
        expect(tz).toHaveTextContent('(UTC)')
        await userEvent.click(tz)
        expect(tz).toHaveTextContent('(Local)')
        await userEvent.click(tz)
    },
}

export const Many: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        total: 65,
        yesterdayDeployed: 2,
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
    }),
    play: async ({canvas, canvasElement, userEvent}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expectPagersFit(canvasElement)

        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 65]', 'Verified 5', 'Not verified 60'])
        expect(columnTexts(table, 'Contract Name')).toEqual([
            'WrappedTMR',
            'Mailbox',
            'VyperPair',
            '—',
            '—',
            'VeryLongProtocolGovernanceExecutorV2',
            '—',
            '—',
        ])
        expect(columnTexts(table, 'Status')).toEqual([
            'Exact match',
            'Match',
            'Exact match',
            'Not verified',
            'Exact match',
            'Exact match',
            'Not verified',
            'Not verified',
        ])
        expect(columnTexts(table, 'Version')).toEqual(['0.8.24', '0.8.20', '0.4.0', '—', '—', '0.8.26', '—', '—'])
        expect(columnTexts(table, 'Calls')).toEqual(['1,240', '680', '420', '310', '95', '42', '3', '0'])

        // Every row in Contract column has SC; Creator column shows SC only for factory-deployed contracts
        const rows = [...table.querySelectorAll('tbody tr')]
        expect(rows.every(r => within(r.children[0] as HTMLElement).queryByText('SC') != null)).toBe(true)
        const creatorSc = rows.map(r => within(r.children[3] as HTMLElement).queryByText('SC') != null)
        expect(creatorSc).toEqual([false, true, true, false, false, false, false, false])

        // Null deploy metadata (precompile/native) and null last call (0 calls) render the empty mark
        expect(rows[3].children[3].textContent).toBe('—')
        expect(rows[3].children[6].textContent).toBe('—')
        expect(rows[7].children[7].textContent).toBe('—')

        // Default Calls header links to ascending toggle
        expect(within(table).getByRole('link', {name: 'Calls'})).toHaveAttribute('href', '/contracts?sort=calls&order=asc')
        await expect(canvas.getByPlaceholderText('Search by Contract Address / Name')).toBeVisible()

        // Hover Match row (null license, optimizer disabled) and summary-error row (null summary)
        const matchLink = within(rows[1].children[2] as HTMLElement).getByRole('link', {name: 'Match'})
        await userEvent.hover(matchLink)
        const matchTip = await within(document.body).findByRole('tooltip')
        expect(matchTip).toHaveTextContent('Match via Sourcify')
        expect(matchTip).toHaveTextContent('Verified On')
        expect(matchTip).toHaveTextContent('License not set')
        expect(matchTip).not.toHaveTextContent('Optimization Enabled')
        expect(matchTip).not.toHaveTextContent('Settings')
        await userEvent.unhover(matchLink)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())

        const fallbackLink = within(rows[4].children[2] as HTMLElement).getByRole('link', {name: 'Exact match'})
        await userEvent.hover(fallbackLink)
        const fallbackTip = await within(document.body).findByRole('tooltip')
        expect(fallbackTip).toHaveTextContent('Exact match via Sourcify')
        expect(fallbackTip).toHaveTextContent('Verified On')
        expect(fallbackTip).not.toHaveTextContent('License')
        expect(fallbackTip).not.toHaveTextContent('Settings')
        await userEvent.unhover(fallbackLink)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())
    },
}

const PAGED_ROWS: MockContractListRow[] = Array.from({length: 25}, (_, i) =>
    contractListRow(plainContract(10 + i), {
        deployer: i % 2 === 0 ? EOA_A : EOA_B,
        deployBlock: 100_000 - i * 100,
        calls: 250 - i * 10,
    })
)

export const LastPage: StoryObj = {
    ...contractsListStory(PAGED_ROWS, {searchParams: {page: lastPage(PAGED_ROWS.length)}}),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expectPagersFit(canvasElement)
        expect(table.querySelectorAll('tbody tr')).toHaveLength(5)
        expect(columnTexts(table, 'Calls')).toEqual(['50', '40', '30', '20', '10'])
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    },
}

export const AtRowCap: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        total: MAX_LIST_ROWS,
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
    }),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        expectPagersFit(canvasElement)
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 10,000]', 'Verified 5', 'Not verified 9,995'])
        expect(canvas.queryByText('Latest 10,000')).toBeNull()
        expect(canvasElement.querySelector('a[href*="page=500"]')).not.toBeNull()
        expect(canvasElement.querySelector('a[href*="page=501"]')).toBeNull()
    },
}

export const OverRowCap: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        total: MAX_LIST_ROWS + 1,
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
    }),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        expectPagersFit(canvasElement)
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 10,001]', 'Verified 5', 'Not verified 9,996'])
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        expect(canvasElement.querySelector('a[href*="page=500"]')).not.toBeNull()
        expect(canvasElement.querySelector('a[href*="page=501"]')).toBeNull()
    },
}

export const VerifiedFilter: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {status: 'verified'},
    }),
    play: async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expect(filterChips(canvasElement, 'Status')).toEqual(['All 8', '[Verified 5]', 'Not verified 3'])
        expect(columnTexts(table, 'Status')).toEqual(['Exact match', 'Match', 'Exact match', 'Exact match', 'Exact match'])
    },
}

export const NotVerifiedFilter: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {status: 'unverified'},
    }),
    play: async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expect(filterChips(canvasElement, 'Status')).toEqual(['All 8', 'Verified 5', '[Not verified 3]'])
        expect(columnTexts(table, 'Status')).toEqual(['Not verified', 'Not verified', 'Not verified'])
    },
}

export const VerifiedFilterEmpty: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: [],
        searchParams: {status: 'verified'},
    }),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        expect(filterChips(canvasElement, 'Status')).toEqual(['All 8', '[Verified 0]', 'Not verified 8'])
        await expect(canvas.getByText('No matching contracts.')).toBeVisible()
    },
}

export const UnverifiedWithNoneVerified: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: [],
        searchParams: {status: 'unverified'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].at(-1)!
        expect(filterChips(canvasElement, 'Status')).toEqual(['All 8', '[Not verified 8]'])
        expect(columnTexts(table, 'Status')).toEqual(Array(8).fill('Not verified'))
    }),
}

export const StatusAndSearchEmpty: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {status: 'unverified', q: 'WrappedTMR'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching contracts.')).toBeVisible()
        expect(filterChips(canvasElement, 'Status')).toEqual(['All 1', 'Verified 1', '[Not verified 0]'])
        expect(canvas.getByPlaceholderText('Search by Contract Address / Name')).toHaveValue('WrappedTMR')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {page: '99'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No contracts yet.')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const SortedByDeployed: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {sort: 'deployed', order: 'desc'},
    }),
    play: async ({canvasElement}) => {
        const table = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].at(-1)!
        // Descending deployBlock puts newest (ORBIT_TOKEN at 125,000) first and null deployBlock (NATIVE_ERC20) last
        expect(columnTexts(table, 'Calls')).toEqual(['0', '3', '42', '95', '420', '680', '1,240', '310'])
        expect(within(table).getByRole('link', {name: 'Deployed On'})).toHaveAttribute('href', '/contracts?sort=deployed&order=asc')
        expect(within(table).getByRole('link', {name: 'Calls'})).toHaveAttribute('href', '/contracts')
    },
}

export const SortedByActive: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {sort: 'active', order: 'asc'},
    }),
    play: async ({canvasElement}) => {
        const table = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].at(-1)!
        // Ascending lastCallBlock puts oldest active (950,000 -> 3 calls) first and null lastCallBlock (0 calls) last
        expect(columnTexts(table, 'Calls')).toEqual(['3', '42', '95', '420', '310', '680', '1,240', '0'])
        expect(within(table).getByRole('link', {name: 'Latest Activity'})).toHaveAttribute('href', '/contracts?sort=active&order=desc')
    },
}

export const SearchByCompiledName: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {q: 'WrappedTMR'},
    }),
    play: async ({canvasElement}) => {
        const table = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].at(-1)!
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 1]', 'Verified 1'])
        expect(columnTexts(table, 'Contract Name')).toEqual(['WrappedTMR'])
        expect(columnTexts(table, 'Calls')).toEqual(['1,240'])
    },
}

export const SearchByAddress: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        verified: MANY_VERIFIED,
        searchParams: {q: HYPERLANE_BRIDGE},
    }),
    play: async ({canvasElement}) => {
        const table = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].at(-1)!
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 1]', 'Verified 1'])
        expect(columnTexts(table, 'Contract Name')).toEqual(['Mailbox'])
    },
}

const ROUTER_CONTRACT = plainContract(1)

// searching by a known contract's project matches even when its label and compiled name differ
export const SearchByProjectTag: StoryObj = withNetworkConfig(
    {
        ...contractsListStory(MANY_ROWS, {
            factoryCreators: [FACTORY],
            verified: MANY_VERIFIED,
            searchParams: {q: 'OrbitSwap'},
        }),
        play: async ({canvasElement}) => {
            const table = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')].at(-1)!
            expect(filterChips(canvasElement, 'Status')).toEqual(['[All 1]', 'Verified 1'])
            const row = table.querySelector('tbody tr')!
            expect(within(row.children[0] as HTMLElement).getByRole('link')).toHaveTextContent('V2 Swap Router')
            expect(columnTexts(table, 'Contract Name')).toEqual(['VeryLongProtocolGovernanceExecutorV2'])
        },
    },
    {
        accounts: {
            [ROUTER_CONTRACT]: {
                label: 'V2 Swap Router',
                project: 'OrbitSwap',
                website: 'https://orbitswap.example',
                description: 'DEX router contract',
            },
        },
    }
)

export const SearchEmpty: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        verified: MANY_VERIFIED,
        searchParams: {q: 'no-matching-contract'},
    }),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching contracts.')).toBeVisible()
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 0]'])
    },
}

// Sourcify outage on All keeps the on-chain contract list usable and marks every status Unavailable instead of Not verified
export const SourcifyUnavailableAll: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        factoryCreators: [FACTORY],
        sourcifyHandler: sourcifyContractsDown,
    }),
    play: async ({canvas, canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        const table = cards.at(-1)!
        expectFits(...cards)
        expect(filterChips(canvasElement, 'Status')).toEqual(['[All 8]', 'Verified', 'Not verified'])
        expect(columnTexts(table, 'Status')).toEqual(Array(8).fill('Unavailable'))
        expect(columnTexts(table, 'Contract Name')).toEqual(Array(8).fill('—'))
        expect(columnTexts(table, 'Version')).toEqual(Array(8).fill('—'))
        await expect(canvas.queryByText('Not verified', {selector: 'tbody *'})).toBeNull()
    },
}

// Filtering by Verified while Sourcify is unavailable explains the outage instead of rendering a false empty list
export const SourcifyUnavailableFiltered: StoryObj = {
    ...contractsListStory(MANY_ROWS, {
        searchParams: {status: 'verified'},
        sourcifyHandler: sourcifyContractsError(UNSUPPORTED_CHAIN, 400),
    }),
    play: async ({canvas, canvasElement}) => {
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))
        expect(filterChips(canvasElement, 'Status')).toEqual(['All', '[Verified]', 'Not verified'])
        await waitFor(() => expect(canvas.getByText('Sourcify verification status is unavailable')).toBeVisible())
        await expect(canvas.getByText('Chain 32026 not found')).toBeVisible()
        expect(canvas.queryByText('No matching contracts.')).toBeNull()
    },
}
