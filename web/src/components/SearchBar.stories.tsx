import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {http, HttpResponse} from 'msw'
import {expect, screen, waitFor} from 'storybook/test'
import type {SearchSuggestResponse} from '@/lib/searchSuggest'
import {ss58Encode} from '@/lib/ss58'
import {PEOPLE, chainInfo, numn} from '../../../mock/fixtures.js'
import {expectFits} from '../../.storybook/fit'
import SearchBar from './SearchBar'

const CHAIN = {decimals: chainInfo.decimals, symbol: chainInfo.symbol}
const NOVA_ADDR_1 = ss58Encode(PEOPLE[5].id, chainInfo.ss58)
const NOVA_ADDR_2 = ss58Encode(PEOPLE[2].id, chainInfo.ss58)
const BARE_ADDR = ss58Encode(PEOPLE[8].id, chainInfo.ss58)
const HASH_A = '0x' + 'ab'.repeat(32)
const HASH_B = '0x' + 'cd'.repeat(32)
const HASH_C = '0x' + 'ef'.repeat(32)
const TOKEN_ADDR = '0x0000000000000000000000000000000000000a7a'
const LP_ADDR = '0x0000000000000000000000000000000000005c4a'
const NFT_ADDR = '0x0000000000000000000000000000000000007721'
const CONTRACT_ADDR = '0x000000000000000000000000000000000000c0de'
const EOA_ADDR = '0x000000000000000000000000000000000000e0a1'

const NOVA_RESPONSE: SearchSuggestResponse = {
    ...CHAIN,
    query: 'nova',
    highlight: 'nova',
    total: 24,
    allHref: '/search?q=nova',
    groups: [
        {
            key: 'accounts',
            label: 'Accounts',
            total: 12,
            moreHref: '/search?q=nova&tab=accounts',
            items: [
                {
                    kind: 'account',
                    id: `acc:${PEOPLE[5].id}:`,
                    href: `/account/${NOVA_ADDR_1}`,
                    hex: PEOPLE[5].id,
                    addr: NOVA_ADDR_1,
                    label: 'Nova Foundation',
                    username: 'nova.numen',
                    verdict: 'verified',
                },
                {
                    kind: 'account',
                    id: `acc:${PEOPLE[2].id}:`,
                    href: `/account/${NOVA_ADDR_2}`,
                    hex: PEOPLE[2].id,
                    addr: NOVA_ADDR_2,
                    label: 'Nova Labs / Validator',
                    username: null,
                    verdict: 'verified',
                },
            ],
        },
        {
            key: 'tokens',
            label: 'Tokens',
            total: 3,
            moreHref: null,
            items: [
                {kind: 'token', id: `tok:${TOKEN_ADDR}`, href: `/token/${TOKEN_ADDR}`, address: TOKEN_ADDR, name: 'Nova Points', symbol: 'NOVA', pairLabel: null},
                {kind: 'token', id: `tok:${LP_ADDR}`, href: `/token/${LP_ADDR}`, address: LP_ADDR, name: 'Nova Liquidity Share', symbol: 'NOVA-LP', pairLabel: 'NOVA/NUMN'},
                {kind: 'nft', id: `nft:${NFT_ADDR}`, href: `/nft/${NFT_ADDR}`, address: NFT_ADDR, name: 'Nova Genesis Stones', symbol: 'STONE', standard: 'ERC721'},
            ],
        },
        {
            key: 'referenda',
            label: 'Referenda',
            total: 9,
            moreHref: '/search?q=nova&tab=referenda',
            items: [
                {
                    kind: 'referendum',
                    id: 'ref:18:',
                    href: '/referendum/18',
                    index: 18,
                    title: 'Fund Q4 Nova Grants',
                    excerpt: 'Allocate treasury funds for Nova developer grants and ecosystem tooling.',
                    track: 'Medium Spender',
                    phase: 'Deciding',
                },
            ],
        },
        {
            key: 'bounties',
            label: 'Bounties',
            total: 1,
            moreHref: null,
            items: [
                {
                    kind: 'bounty',
                    id: 'bty:5',
                    href: '/bounty/5',
                    index: 5,
                    label: 'Nova security and audit bounty',
                    value: numn(120_000),
                    status: 'Active',
                },
            ],
        },
    ],
}

const EXACT_RESPONSE: SearchSuggestResponse = {
    ...CHAIN,
    query: HASH_A,
    highlight: '',
    total: 7,
    allHref: null,
    groups: [
        {key: 'blocks', label: 'Blocks', total: 1, moreHref: null, items: [{kind: 'block', id: 'blk:69254', href: '/block/69254', height: 69254, hash: HASH_A}]},
        {
            key: 'extrinsics',
            label: 'Extrinsics',
            total: 1,
            moreHref: null,
            items: [{kind: 'extrinsic', id: 'ext:0000069254-00001', href: '/extrinsic/69254-1', height: 69254, indexInBlock: 1, pallet: 'Balances', method: 'transfer_keep_alive', success: false}],
        },
        {
            key: 'evmTxs',
            label: 'EVM Transactions',
            total: 1,
            moreHref: null,
            items: [{kind: 'evmTx', id: `tx:${HASH_B}`, href: `/tx/${HASH_B}`, hash: HASH_B, height: 69253, success: true}],
        },
        {
            key: 'contracts',
            label: 'Contracts',
            total: 1,
            moreHref: null,
            items: [{kind: 'evmAddress', id: `evm:${CONTRACT_ADDR}`, href: `/address/${CONTRACT_ADDR}`, address: CONTRACT_ADDR, isContract: true}],
        },
        {
            key: 'evmAddresses',
            label: 'EVM Addresses',
            total: 1,
            moreHref: null,
            items: [{kind: 'evmAddress', id: `evm:${EOA_ADDR}`, href: `/address/${EOA_ADDR}`, address: EOA_ADDR, isContract: false}],
        },
        {
            key: 'accounts',
            label: 'Accounts',
            total: 1,
            moreHref: null,
            items: [{kind: 'account', id: `acc:${PEOPLE[8].id}:Multisig`, href: `/account/${BARE_ADDR}?tab=multisig`, hex: PEOPLE[8].id, addr: BARE_ADDR, label: null, username: null, verdict: null, note: 'Multisig'}],
        },
        {
            key: 'preimages',
            label: 'Preimages',
            total: 1,
            moreHref: null,
            items: [{kind: 'preimage', id: `pre:${HASH_C}`, href: `/preimages?q=${HASH_C}`, hash: HASH_C}],
        },
    ],
}

const LONG_RESPONSE: SearchSuggestResponse = {
    ...CHAIN,
    query: 'display',
    highlight: 'display',
    total: 4,
    allHref: '/search?q=display',
    groups: [
        {
            key: 'accounts',
            label: 'Accounts',
            total: 1,
            moreHref: null,
            items: [
                {
                    kind: 'account',
                    id: `acc:${PEOPLE[7].id}:`,
                    href: `/account/${NOVA_ADDR_1}`,
                    hex: PEOPLE[7].id,
                    addr: NOVA_ADDR_1,
                    label: 'thirtytwobytedisplaywithnospacesandmoretext',
                    username: 'longestdisplayusernamehere.numen',
                    verdict: 'verified',
                },
            ],
        },
        {
            key: 'tokens',
            label: 'Tokens',
            total: 1,
            moreHref: null,
            items: [
                {
                    kind: 'token',
                    id: `tok:${TOKEN_ADDR}`,
                    href: `/token/${TOKEN_ADDR}`,
                    address: TOKEN_ADDR,
                    name: 'A token display name long enough to push the address off a narrow phone row',
                    symbol: 'LONGSYMBOL',
                    pairLabel: null,
                },
            ],
        },
        {
            key: 'referenda',
            label: 'Referenda',
            total: 1,
            moreHref: null,
            items: [
                {
                    kind: 'referendum',
                    id: 'ref:404:Text',
                    href: '/referendum/404?tab=text',
                    index: 404,
                    title: 'A very long referendum display title that wraps or truncates cleanly across viewports without overflowing',
                    excerpt: 'Extended description mentioning display handling across mobile, tablet, laptop, and desktop viewports.',
                    track: 'Treasurer',
                    phase: 'Confirming',
                    note: 'Text',
                },
            ],
        },
        {
            key: 'bounties',
            label: 'Bounties',
            total: 1,
            moreHref: null,
            items: [
                {
                    kind: 'bounty',
                    id: 'bty:99',
                    href: '/bounty/99',
                    index: 99,
                    label: 'Long display bounty description covering audits, monitoring, and public infrastructure',
                    value: numn(1_500_000),
                    status: 'PendingPayout',
                },
            ],
        },
    ],
}

const suggestApi = (body: SearchSuggestResponse) => [http.get('*/api/search', () => HttpResponse.json(body))]

const meta = {
    title: 'Components/SearchBar',
    component: SearchBar,
    parameters: {msw: suggestApi({...CHAIN, query: '', highlight: '', groups: [], total: 0, allHref: null})},
} satisfies Meta<typeof SearchBar>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}

export const GroupedSuggestions: Story = {
    parameters: {msw: suggestApi(NOVA_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), 'nova')
        const options = await screen.findAllByRole('option')
        expect(options).toHaveLength(7)
        expect(screen.getByText('Accounts')).toBeVisible()
        expect(screen.getByText('Tokens')).toBeVisible()
        expect(screen.getByText('Referenda')).toBeVisible()
        expect(screen.getByText('Bounties')).toBeVisible()
        expect(screen.getByRole('link', {name: 'View all (12)'}).getAttribute('href')).toBe('/search?q=nova&tab=accounts')
        expect(screen.getByRole('link', {name: 'View all (9)'}).getAttribute('href')).toBe('/search?q=nova&tab=referenda')
        expect(screen.getByRole('link', {name: 'View all 24 results'}).getAttribute('href')).toBe('/search?q=nova')
        expectFits(...options)
    },
}

export const ExactLookups: Story = {
    parameters: {msw: suggestApi(EXACT_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), HASH_A)
        const options = await screen.findAllByRole('option')
        expect(options).toHaveLength(7)
        expect(screen.getByText('Blocks')).toBeVisible()
        expect(screen.getByText('Extrinsics')).toBeVisible()
        expect(screen.getByText('EVM Transactions')).toBeVisible()
        expect(screen.getByText('Contracts')).toBeVisible()
        expect(screen.getByText('EVM Addresses')).toBeVisible()
        expect(screen.getByText('Preimages')).toBeVisible()
        expect(screen.getByText('Block #69,254')).toBeVisible()
        expect(screen.getByText('69254-1')).toBeVisible()
        expect(screen.getByText('Failed')).toBeVisible()
        expectFits(...options)
    },
}

export const KeyboardNavigation: Story = {
    parameters: {msw: suggestApi(NOVA_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByRole('combobox')
        await userEvent.type(input, 'nova')
        await screen.findAllByRole('option')
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}')
        await expect(getRouter().push).toHaveBeenCalledWith(`/account/${NOVA_ADDR_1}`)
        await waitFor(() => expect(screen.queryByRole('option')).toBeNull())
    },
}

export const EnterWithoutSelectionSubmits: Story = {
    parameters: {msw: suggestApi(NOVA_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByRole('combobox')
        await userEvent.type(input, 'nova')
        await screen.findAllByRole('option')
        await userEvent.keyboard('{Enter}')
        await expect(getRouter().push).toHaveBeenCalledWith('/search?q=nova')
    },
}

export const EscapeClosesPopup: Story = {
    parameters: {msw: suggestApi(NOVA_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByRole('combobox')
        await userEvent.type(input, 'nova')
        await screen.findAllByRole('option')
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('option')).toBeNull())
        expect(input).toHaveValue('nova')
        await userEvent.click(input)
        await screen.findAllByRole('option')
    },
}

export const SlashShortcutFocuses: Story = {
    render: () => (
        <div className="space-y-4">
            <SearchBar />
            <div className="flex items-center gap-3">
                <button type="button" className="rounded-md border px-3 py-1.5 text-sm">
                    Outside button
                </button>
                <input aria-label="Other input" className="rounded-md border px-3 py-1.5 text-sm" />
            </div>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const search = canvas.getByRole('combobox')
        const outside = canvas.getByRole('button', {name: 'Outside button'})
        const other = canvas.getByLabelText('Other input')

        // pressing / outside editable controls focuses the search bar without typing /
        outside.focus()
        await userEvent.keyboard('/')
        expect(search).toHaveFocus()
        expect(search).toHaveValue('')

        // pressing / while focused inside the search bar types / normally for sub-identity queries
        await userEvent.keyboard('a/b')
        expect(search).toHaveValue('a/b')

        // pressing / inside another input stays in that input
        other.focus()
        await userEvent.keyboard('/')
        expect(other).toHaveFocus()
        expect(other).toHaveValue('/')
    },
}

export const ClearButton: Story = {
    parameters: {msw: suggestApi(NOVA_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        const input = canvas.getByRole('combobox')
        await userEvent.type(input, 'nova')
        await screen.findAllByRole('option')
        await userEvent.click(canvas.getByRole('button', {name: 'Clear search', hidden: true}))
        expect(input).toHaveValue('')
        expect(input).toHaveFocus()
        await waitFor(() => expect(screen.queryByRole('option')).toBeNull())
    },
}

export const Loading: Story = {
    parameters: {msw: [http.get('*/api/search', () => new Promise(() => {}))]},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), 'nova')
        await expect(await screen.findByText('Searching…')).toBeVisible()
    },
}

export const NoResults: Story = {
    parameters: {msw: suggestApi({...CHAIN, query: 'zzz', highlight: 'zzz', groups: [], total: 0, allHref: null})},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), 'zzz')
        await expect(await screen.findByText('No Results Found')).toBeVisible()
    },
}

export const ErrorState: Story = {
    parameters: {msw: [http.get('*/api/search', () => HttpResponse.json({error: 'failed'}, {status: 500}))]},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), 'nova')
        await expect(await screen.findByText('Failed to load suggestions.')).toBeVisible()
    },
}

export const LongValues: Story = {
    parameters: {msw: suggestApi(LONG_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), 'display')
        const options = await screen.findAllByRole('option')
        expect(options).toHaveLength(4)
        expectFits(...options)
    },
}

export const Submitted: Story = {
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), '  Polaris Guild  ')
        await userEvent.click(canvas.getByRole('button', {name: 'Search'}))
        await expect(getRouter().push).toHaveBeenCalledWith('/search?q=Polaris%20Guild')
    },
}

export const BlankNotSubmitted: Story = {
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), '   ')
        await userEvent.click(canvas.getByRole('button', {name: 'Search'}))
        await expect(getRouter().push).not.toHaveBeenCalled()
    },
}

const EXPANDED_RESPONSE: SearchSuggestResponse = {
    ...CHAIN,
    query: 'treasury',
    highlight: 'treasury',
    total: 18,
    allHref: '/search?q=treasury',
    groups: [
        {
            key: 'blocks',
            label: 'Blocks',
            total: 1,
            moreHref: null,
            items: [{kind: 'block', id: 'blk:8181:Work hash', href: '/block/8181', height: 8181, hash: HASH_A, note: 'Work hash'}],
        },
        {
            key: 'events',
            label: 'Events',
            total: 1,
            moreHref: null,
            items: [{kind: 'event', id: 'ev:1', href: '/event/69254-12', height: 69254, indexInBlock: 12, pallet: 'Treasury', method: 'SpendApproved', phase: 'ApplyExtrinsic'}],
        },
        {
            key: 'accounts',
            label: 'Accounts',
            total: 3,
            moreHref: null,
            items: [
                {
                    kind: 'account',
                    id: `acc:${chainInfo.treasuryAccount}:System:`,
                    href: `/account/${NOVA_ADDR_1}`,
                    hex: chainInfo.treasuryAccount,
                    addr: NOVA_ADDR_1,
                    label: 'Treasury',
                    username: null,
                    verdict: null,
                    emoji: '🏛️',
                    note: 'System',
                },
                {
                    kind: 'account',
                    id: `acc:${PEOPLE[0].id}::`,
                    href: `/account/${NOVA_ADDR_2}`,
                    hex: PEOPLE[0].id,
                    addr: NOVA_ADDR_2,
                    label: 'Marketing Fund',
                    username: null,
                    verdict: 'verified',
                    matchedField: {label: 'Email', value: 'treasury@numen-network.org'},
                },
                {kind: 'usernameAuthority', id: 'uauth:treasury', href: '/usernames?suffix=treasury', suffix: 'treasury', usernameCount: 8},
            ],
        },
        {
            key: 'contracts',
            label: 'Contracts',
            total: 2,
            moreHref: null,
            items: [
                {kind: 'evmAddress', id: `ctr:${CONTRACT_ADDR}`, href: `/address/${CONTRACT_ADDR}`, address: CONTRACT_ADDR, isContract: true, label: 'TreasuryVault', verified: true, note: 'Hyperlane'},
                {kind: 'nftItem', id: `nfti:${NFT_ADDR}:42`, href: `/nft/${NFT_ADDR}/42`, address: NFT_ADDR, tokenId: '42', collectionName: 'Genesis Stones', standard: 'ERC721'},
            ],
        },
        {
            key: 'transactions',
            label: 'Method · transfer(address,uint256)',
            total: 1,
            moreHref: null,
            items: [{kind: 'evmTx', id: `tx:${HASH_B}`, href: `/tx/${HASH_B}`, hash: HASH_B, height: 69253, success: true, method: 'transfer(address,uint256)'}],
        },
        {
            key: 'bounties',
            label: 'Bounties',
            total: 2,
            moreHref: null,
            items: [
                {kind: 'bounty', id: 'cbty:5-1', href: '/bounty/5?tab=children', index: 5, childIndex: 1, label: 'Treasury docs child bounty', value: numn(15_000), status: 'Active'},
                {kind: 'spend', id: 'spd:spend-3', href: '/referendum/18', spendId: 'spend-3', amount: numn(50_000), status: 'Approved', referendumIndex: 18},
            ],
        },
        {
            key: 'governance',
            label: 'Governance',
            total: 5,
            moreHref: null,
            items: [
                {kind: 'preimage', id: `pre:${HASH_C}`, href: `/preimages?q=${HASH_C}`, hash: HASH_C, title: 'Treasury Q4 allocation', status: 'Unrequested'},
                {kind: 'scheduledTask', id: 'tsk:1', href: '/scheduler', when: 740_000, index: 0, status: 'Scheduled', call: 'Treasury.spend', referendumIndex: 18},
                {kind: 'multisigOp', id: 'msig:1', href: '/multisig/op-1', opId: HASH_A, status: 'NewMultisig', threshold: 2, approvals: 1, call: 'Treasury.spend_local'},
                {kind: 'track', id: 'trk:30', href: '/governance?track=30', index: 30, name: 'Small Spender', maxSpend: numn(200_000)},
                {kind: 'session', id: 'ses:42', href: '/validators?tab=sessions', index: 42, startBlock: 2520, endBlock: 2579, validatorCount: 4},
            ],
        },
        {
            key: 'more',
            label: 'Chain & Tools',
            total: 6,
            moreHref: null,
            items: [
                {kind: 'registrar', id: 'reg:0', href: '/identity?tab=registrars', index: 0, accountLabel: 'Numen Registrar', addr: NOVA_ADDR_1, retired: false},
                {kind: 'callKind', id: 'call:Treasury.spend', href: '/extrinsics?pallet=Treasury&method=spend', pallet: 'Treasury', method: 'spend'},
                {kind: 'eventKind', id: 'evk:Treasury.Paid', href: '/events?pallet=Treasury&method=Paid', pallet: 'Treasury', method: 'Paid'},
                {kind: 'runtimeVersion', id: 'rtv:10200', href: '/runtime?tab=upgrades', specVersion: 10200, specName: 'numen-runtime', firstBlock: 520_000, note: 'Code hash'},
                {kind: 'runtimeConstant', id: 'rtc:Treasury.SpendPeriod', href: '/runtime?pallet=Treasury&q=SpendPeriod', pallet: 'Treasury', name: 'SpendPeriod', value: '60,480 blocks (7d)'},
                {kind: 'chart', id: 'cht:treasury', href: '/charts/treasury', slug: 'treasury', title: 'Treasury Pot', group: 'Supply'},
                {kind: 'page', id: 'pg:/treasury', href: '/treasury', title: 'Treasury', section: 'Governance'},
                {kind: 'decodeTool', id: 'dec:0x01020304', href: '/tools?tab=decode&hex=0x01020304', hex: '0x0102030405060708'},
            ],
        },
    ],
}

export const ExpandedSuggestions: Story = {
    parameters: {msw: suggestApi(EXPANDED_RESPONSE)},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByRole('combobox'), 'treasury')
        const options = await screen.findAllByRole('option')
        expect(options).toHaveLength(23)
        const texts = options.map(o => o.textContent ?? '')
        expect(texts.some(t => t.includes('Work hash'))).toBe(true)
        expect(texts.some(t => t.includes('TreasuryVault'))).toBe(true)
        expect(texts.some(t => t.includes('Treasury.SpendPeriod'))).toBe(true)
        expect(texts.some(t => t.includes('Decode hex in Tools'))).toBe(true)
        expectFits(...options)
    },
}
