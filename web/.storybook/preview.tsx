import type {Decorator, Preview} from '@storybook/nextjs-vite'
import {mswLoader} from 'msw-storybook-addon/csf3'
import {Inter} from 'next/font/google'
import {NuqsTestingAdapter} from 'nuqs/adapters/testing'
import {MINIMAL_VIEWPORTS} from 'storybook/viewport'
import {useFaceOrder} from '../src/components/AccountFace'
import {HeadsProvider} from '../src/components/blockStatus'
import {useCurveToggles} from '../src/components/charts'
import {TooltipProvider} from '../src/components/ui/tooltip'
import {WellKnownProvider} from '../src/components/wellKnown'
import {setTokenAssets} from '../src/lib/assets'
import {addRuntimes, runtimePrecompiles} from '../src/lib/runtime'
import {clearFourByteCache} from '../src/lib/fourbyte'
import {clearNftMetadataCache} from '../src/lib/nftMetadata'
import {clearSourcifyAbiCache, clearSourcifyContractsCache} from '../src/lib/sourcify'
import {ss58Encode} from '../src/lib/ss58'
import {HEAD, chainInfo} from '../../mock/fixtures.js'
import {WTMR} from '../../mock/fixtures/evm.js'
import {MOCK_TOKEN_LOGO, networkConfigLoader, restoreNetworkConfig} from './networkConfig'
import {specVersions} from './specVersions'
import {urlUpdates} from './url'
import '../src/app/globals.css'

addRuntimes(specVersions())
setTokenAssets(chainInfo.evmChainId, {[WTMR.id]: {logo: MOCK_TOKEN_LOGO}})

const inter = Inter({subsets: ['latin'], variable: '--font-inter'})
document.documentElement.classList.add(inter.variable)

// the site pads a page 24px each side and runs only its header and footer edge to edge
const siteGutters: Decorator = (Story, {parameters}) =>
    parameters.layout === 'fullscreen' ? (
        <Story />
    ) : (
        <div className="px-6 py-4">
            <Story />
        </div>
    )

const preview: Preview = {
    parameters: {
        nextjs: {appDirectory: true},
        // siteGutters does the padding, the same in Storybook and the test runner
        layout: 'none',
        // lg layouts at their narrowest
        viewport: {options: {...MINIMAL_VIEWPORTS, laptop: {name: 'Laptop', styles: {width: '1024px', height: '768px'}, type: 'desktop'}}},
        options: {
            storySort: {
                method: 'alphabetical',
                // home, the top menu in its order, then the other pages, a page's parts in the order the page shows them
                order: [
                    'Pages',
                    [
                        'Home',
                        ['Daily transactions', 'Network status', 'Stats', 'Latest blocks', 'Tabs', 'Transfers', 'EVM txs', 'Referenda', 'Spends', 'Network info'],
                        'Blocks',
                        'Transfers',
                        ['Overview', 'Tabs', 'Native', 'ERC20', 'ERC721', 'ERC1155'],
                        'Extrinsics',
                        'Events',
                        'EVM Transactions',
                        ['Overview', 'List'],
                        'Contracts',
                        ['Overview', 'Tabs', 'Contracts', 'Calls', 'Callers', 'Fees', 'Gas'],
                        'Runtime',
                        ['Tabs', 'Constants', 'Upgrades'],
                        'Prime',
                        ['Tabs', 'Calls', 'Key changes'],
                        'Accounts',
                        ['Tabs', 'Balance', 'Locked', 'Sent', 'Received', 'Fees'],
                        'Identity',
                        ['Overview', 'Tabs', 'Identities', 'Pending', 'Registrars'],
                        'Usernames',
                        ['Overview', 'Tabs', 'Usernames', 'Authorities'],
                        'Vesting',
                        ['List'],
                        'Tokens',
                        ['Overview', 'Tabs', 'ERC20', 'LP', 'ERC721', 'ERC1155'],
                        'Governance',
                        ['Overview', 'Tabs', 'Referenda', 'Tracks', 'Voters', 'Statistics'],
                        'Delegation',
                        ['Tabs', 'Delegates', 'Delegators'],
                        'Treasury',
                        ['Tabs', 'Spends', 'Bounties'],
                        'Preimages',
                        ['List'],
                        'Scheduler',
                        ['Tabs', 'Scheduled', 'Executed'],
                        'Validators',
                        ['Overview', 'Tabs', 'Validators', 'History', 'Sessions'],
                        'Miners',
                        'Charts',
                        [
                            'Tabs',
                            'Overview',
                            'Chart list',
                            'Mobile menu',
                            'KPI',
                            'Range',
                            'Granularity',
                            'Data table',
                            'Blocks Produced',
                            'Average Block Time',
                            'Difficulty',
                            'Active Miners',
                            'Block Rewards',
                            'Miner Income',
                            'EVM Base Fee',
                            'Fee Multiplier',
                            'Block Fullness',
                            'EVM Gas Used',
                            'Signed Extrinsics',
                            'Total Signed Extrinsics',
                            'EVM Transactions',
                            'Calls by Pallet',
                            'Transaction Fees',
                            'Fee Split',
                            'Contract Calls',
                            'Contracts Deployed',
                            'Transfers',
                            'Total Transfers',
                            'Transfer Volume',
                            'Total Transfer Volume',
                            'Total Accounts',
                            'Active Accounts',
                            'New Accounts',
                            'Total Referenda',
                            'Total Issuance',
                            'Net Issuance',
                            'Active Issuance',
                            'Transferable Issuance',
                            'Supply Composition',
                            'Locked Share',
                            'Treasury Pot',
                        ],
                        'Tools',
                        ['Tabs', 'Address', 'Decode', 'Verify'],
                        'Search',
                        ['Query', 'Tabs', 'Accounts', 'Tokens', 'Referenda', 'Bounties', 'Expanded'],
                        'Block',
                        ['Overview', 'Tabs', 'Extrinsics', 'Transfers | Native', 'Transfers | ERC20', 'Transfers | NFTs', 'Events', 'Logs'],
                        'Extrinsic',
                        ['Overview', 'Tabs', 'Transfers', 'Multisig', 'Calls', 'Events', 'Ambiguous hash'],
                        'Event',
                        'Token',
                        ['Overview', 'Tabs', 'Holders', 'Transfers', 'Pools', 'Contract', 'Analysis'],
                        'NFT Collection',
                        ['Overview', 'Tabs', 'Transfers', 'Holders', 'Inventory', 'Contract'],
                        'NFT Item',
                        ['Overview', 'Tabs', 'Transfers', 'Inventory', 'Contract'],
                        'Account',
                        [
                            'Header',
                            'Balance',
                            'Tabs',
                            'Transfers | Native',
                            'Transfers | ERC20',
                            'Transfers | Counterparties',
                            'Tokens',
                            'Approvals',
                            'Extrinsics',
                            'Locks',
                            'Vesting',
                            'Identity | Direct',
                            'Identity | Sub',
                            'Identity | Judgements',
                            'Identity | Timeline',
                            'Registrar | Current',
                            'Registrar | History',
                            'Validator | Timeline',
                            'Validator | Offences',
                            'Mining',
                            'Proxies',
                            'Multisig | As a multisig address',
                            'Multisig | As a multisig signatory',
                            'Governance | Direct votes',
                            'Governance | Direct vote history',
                            'Governance | Delegated votes',
                            'Governance | Delegated vote history',
                            'Governance | Delegator tracks',
                            'Governance | Delegators',
                            'Governance | Delegator history',
                            'Governance | Delegations',
                            'Governance | Delegation history',
                            'Governance | Proposed',
                            'Governance | Treasury',
                            'Charts',
                        ],
                        'Multisig',
                        ['Overview', 'Tabs', 'Call', 'Timeline'],
                        'Referendum',
                        ['Overview', 'Request', 'Status', 'Tally', 'Tabs', 'Call', 'Upgrade', 'Metadata', 'Text history', 'Timeline', 'Votes', 'Curves', 'Statistics'],
                        'Bounty',
                        ['Overview', 'Tabs', 'Timeline', 'Child bounties'],
                        'EVM Address',
                        ['Overview', 'Tabs', 'Transactions', 'Transfers', 'Tokens', 'Approvals', 'Contract', 'Events', 'Analysis', 'Contracts Published'],
                        'EVM Transaction',
                        ['Overview', 'Tabs', 'Native transfers', 'ERC20 transfers', 'NFT transfers', 'Event Logs'],
                        'Error',
                        'Not Found',
                    ],
                    'Components',
                ],
            },
        },
    },
    loaders: [networkConfigLoader, mswLoader()],
    beforeEach: () => {
        urlUpdates.mockClear()
        localStorage.clear()
        useFaceOrder.setState(useFaceOrder.getInitialState())
        useCurveToggles.setState(useCurveToggles.getInitialState())
        clearSourcifyAbiCache()
        clearSourcifyContractsCache()
        clearFourByteCache()
        clearNftMetadataCache()
        return () => restoreNetworkConfig()
    },
    decorators: [
        // the mocked next router never moves the url, so the url state runs on
        // a url of its own that opens on the story's query and keeps every update
        (Story, {parameters}) => (
            <NuqsTestingAdapter searchParams={parameters.searchParams} hasMemory onUrlUpdate={urlUpdates}>
                <Story />
            </NuqsTestingAdapter>
        ),
        siteGutters,
        Story => (
            <WellKnownProvider
                treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)}
                prime=""
                evmChainId={chainInfo.evmChainId}
                nativeErc20={chainInfo.nativeErc20}
                symbol={chainInfo.symbol}
                precompiles={runtimePrecompiles()}
            >
                <HeadsProvider heads={{best: chainInfo.head, finalized: chainInfo.finalizedHead, indexed: HEAD, indexedAt: null}}>
                    <TooltipProvider>
                        <Story />
                    </TooltipProvider>
                </HeadsProvider>
            </WellKnownProvider>
        ),
    ],
}

export default preview
