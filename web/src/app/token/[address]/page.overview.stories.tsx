import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import type {TokenRow} from '@/lib/gql'
import {TOKEN_LINKS_TIP} from '@/lib/tokenProfile'
import {evmAddress, holder, holders, nftCollection, NUMN, pair, proxy, token, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectFits, expectTimesFit} from '../../../../.storybook/fit'
import {MOCK_TOKEN_LOGO, withNetworkConfig} from '../../../../.storybook/networkConfig'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import TokenPage from './page'
import {tokenPage, orbit, bare, huge} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Overview', ...pageMeta(TokenPage)}

const FIXED_DEPLOY_TS = '2026-09-20T08:35:06.000Z'
const FIXED_FIRST_TS = '2026-09-29T20:55:45.000Z'
const BRIDGE_DEPLOYER = '0xc72c05f9a8605f69a05c4f88c386454fc9522778'

const card = (root: HTMLElement, title: 'Overview' | 'Basic Info') => within(root).getByText(title, {selector: 'div'}).closest<HTMLElement>('[data-slot=card]')!

const rowValue = (root: HTMLElement, title: 'Overview' | 'Basic Info', label: string) =>
    within(card(root, title)).getByText(label, {selector: 'div'}).nextElementSibling as HTMLElement

const summaryCards = (root: HTMLElement) => [card(root, 'Overview'), card(root, 'Basic Info')]

// the reserves strip directly beneath the Overview / Basic Info grid on an LP token page
const reservesTile = (root: HTMLElement) => card(root, 'Overview').parentElement!.nextElementSibling as HTMLElement

const heading = (root: HTMLElement) => within(root).getByRole('heading', {level: 1})

const deployedOrbit: TokenRow = {...orbit, deployTx: {...orbit.deployTx!, timestamp: FIXED_DEPLOY_TS}}

// top-level deployed token shows Overview metrics, yesterday rise, pools link, no heading badges, and Basic Info deployment metadata
export const Deployed: StoryObj = {
    ...tokenPage(deployedOrbit, {holders: holders(orbit, 5), yesterdayTransfers: 12, dayBeforeTransfers: 10, poolCount: 2}),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        expect(heading(canvasElement).querySelector('[data-slot=badge]')).toBeNull()
        expect(heading(canvasElement).querySelector('[data-variant]')).toBeNull()
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('21,000,000 oUSD')
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('4,286')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Total)').textContent).toBe('30,000')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('12 (+20.00%)')
        const poolsLink = within(rowValue(canvasElement, 'Overview', 'Pools')).getByRole('link', {name: /2 pools/})
        expect(poolsLink).toHaveAttribute('href', `/token/${orbit.id}?tab=pools`)

        const issuer = rowValue(canvasElement, 'Basic Info', 'Issuer')
        expect(within(issuer).getByRole('link', {name: shortHash(orbit.deployTx!.from)})).toHaveAttribute('href', `/address/${orbit.deployTx!.from}`)
        const issuingTime = rowValue(canvasElement, 'Basic Info', 'Issuing Time')
        expect(within(issuingTime).getByRole('link', {name: '#420,000'})).toHaveAttribute('href', '/block/420000')
        expect(issuingTime.textContent).toContain('2026-09-20 08:35:06 (UTC)')
        const creationTx = rowValue(canvasElement, 'Basic Info', 'Creation Tx')
        expect(within(creationTx).getByRole('link', {name: shortHash(orbit.deployTx!.id)})).toHaveAttribute('href', `/tx/${orbit.deployTx!.id}`)
        expect(rowValue(canvasElement, 'Basic Info', 'Decimals').textContent).toBe('6')
        expectTimesFit(card(canvasElement, 'Basic Info'))

        const decimalsTip = canvas.getByLabelText('The maximum decimals supported by the token')
        await userEvent.hover(decimalsTip)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('The maximum decimals supported by the token')
        await userEvent.unhover(decimalsTip)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    }),
}

// unknown total supply renders a dash, falling yesterday move wires through, and genesis block falls back to network genesis time
export const SupplyUnknownAndGenesis: StoryObj = {
    ...tokenPage({...orbit, totalSupply: null, deployTx: null, firstBlock: 0}, {holders: holders(orbit, 5), yesterdayTransfers: 8, dayBeforeTransfers: 10}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('—')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('8 (−20.00%)')
        const firstSeen = rowValue(canvasElement, 'Basic Info', 'First Seen')
        expect(within(firstSeen).getByRole('link', {name: '#0'})).toHaveAttribute('href', '/block/0')
        expect(firstSeen.textContent).toContain('2026-09-14 01:00:00 (UTC)')
        expectTimesFit(card(canvasElement, 'Basic Info'))
    }),
}

// Frontier factory-deployed token has deployBlock and deployTimestamp in Contract without deployer or top-level deployTx
export const FactoryDeployed: StoryObj = {
    ...tokenPage(
        {...orbit, deployTx: null},
        {
            holders: holders(orbit, 5),
            contractInfo: {deployer: null, deployBlock: 420_000, deployTimestamp: FIXED_DEPLOY_TS, deployTx: null},
        }
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const basic = card(canvasElement, 'Basic Info')
        expect(within(basic).queryByText('Issuer')).toBeNull()
        expect(within(basic).queryByText('Creation Tx')).toBeNull()
        expect(within(basic).queryByText('First Seen')).toBeNull()
        const issuingTime = rowValue(canvasElement, 'Basic Info', 'Issuing Time')
        expect(within(issuingTime).getByRole('link', {name: '#420,000'})).toHaveAttribute('href', '/block/420000')
        expect(issuingTime.textContent).toContain('2026-09-20 08:35:06 (UTC)')
        expectTimesFit(basic)
    }),
}

// Revive factory-deployed token carries deployer in Contract and resolves well-known labels
export const FactoryDeployedWithIssuer: StoryObj = {
    ...tokenPage(
        {...orbit, deployTx: null},
        {
            holders: holders(orbit, 5),
            contractInfo: {deployer: BRIDGE_DEPLOYER, deployBlock: 420_000, deployTimestamp: FIXED_DEPLOY_TS, deployTx: null},
        }
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const basic = card(canvasElement, 'Basic Info')
        expect(rowValue(canvasElement, 'Basic Info', 'Issuer').textContent).toContain('Hyperlane Deployer')
        expect(within(basic).queryByText('Creation Tx')).toBeNull()
        expectTimesFit(basic)
    }),
}

// a token with neither deployTx nor Contract deployment record falls back to First Seen with its block timestamp
export const NoDeployTx: StoryObj = {
    ...tokenPage({...orbit, deployTx: null}, {holders: holders(orbit, 5), blockTimes: {[orbit.firstBlock]: FIXED_FIRST_TS}}),
    play: all(cardsFit, async ({canvasElement}) => {
        const basic = card(canvasElement, 'Basic Info')
        expect(within(basic).queryByText('Issuer')).toBeNull()
        expect(within(basic).queryByText('Issuing Time')).toBeNull()
        expect(within(basic).queryByText('Creation Tx')).toBeNull()
        const firstSeen = rowValue(canvasElement, 'Basic Info', 'First Seen')
        expect(within(firstSeen).getByRole('link', {name: '#420,000'})).toHaveAttribute('href', '/block/420000')
        expect(firstSeen.textContent).toContain('2026-09-29 20:55:45 (UTC)')
        expectTimesFit(basic)
    }),
}

// zero decimals renders 0 rather than a missing dash
const zeroDec = token(4)

export const DecimalsZero: StoryObj = {
    ...tokenPage({...zeroDec, deployTx: {...zeroDec.deployTx!, timestamp: FIXED_DEPLOY_TS}}, {holders: holders(zeroDec, 5)}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('21,000,000 CMT')
        expect(rowValue(canvasElement, 'Basic Info', 'Decimals').textContent).toBe('0')
    }),
}

const proxied = (kind: string, ...implementations: string[]) => tokenPage({...deployedOrbit, ...proxy(kind, ...implementations)}, {holders: holders(orbit, 5)})

export const ProxyUpgradeable: StoryObj = {
    ...proxied('Eip1967Direct', evmAddress(40)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(heading(canvasElement).querySelector('[data-slot=badge]')).toHaveTextContent('Proxy')
        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(within(impl).getByRole('link', {name: shortHash(evmAddress(40))})).toHaveAttribute('href', `/address/${evmAddress(40)}`)
        expect(impl.textContent).toContain('EIP-1967 · upgradeable')
        expectFits(...summaryCards(canvasElement))
    }),
}

// a diamond delegates to one facet per group of functions
export const ProxyDiamond: StoryObj = {
    ...proxied('Eip2535Diamond', evmAddress(42), evmAddress(43), evmAddress(44)),
    play: async ({canvasElement}) => {
        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(impl.textContent).toContain('3 facets')
        expect(impl.textContent).toContain('EIP-2535 · upgradeable')
    },
}

// a kind with no EIP number shows under the name the detector gives it
export const ProxyNamedKind: StoryObj = {
    ...proxied('OpenZeppelin', evmAddress(45)),
    play: async ({canvasElement}) => expect(rowValue(canvasElement, 'Basic Info', 'Implementation').textContent).toContain('OpenZeppelin · upgradeable'),
}

// a pair's share token names the two tokens it pools beside its own name, hides empty Pools row, and shows its reserves strip
const pooled = pair(10, NUMN, {address: WTMR.id, symbol: 'wWTMR', decimals: 1})

export const LpPair: StoryObj = {
    ...tokenPage(pooled, {holders: holders(pooled, 5), swaps: {[pooled.id]: 14}, knownTokens: [WTMR]}),
    play: async ({canvasElement}) => {
        expect(within(heading(canvasElement)).getByText('LP NUMN/wWTMR')).toBeVisible()
        expect(within(card(canvasElement, 'Overview')).queryByText('Pools')).toBeNull()
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByRole('link', {name: /NUMN reserve/})).toHaveAttribute('href', `/address/${NUMN.address}`)
        expect(within(strip).getByRole('link', {name: /wWTMR reserve/})).toHaveAttribute('href', `/token/${WTMR.id}`)
        expect(within(strip).getByText('1,000 NUMN')).toBeVisible()
        expect(within(strip).getByText('2.5M wWTMR')).toBeVisible()
        expect(within(strip).getByText('1 NUMN = 2,500 wWTMR')).toBeVisible()
        expect(within(strip).getByText('1 wWTMR = 0.0004 NUMN')).toBeVisible()
        expect(within(strip).getByText('14')).toBeVisible()
        expectFits(...summaryCards(canvasElement), strip)
    },
}

// an LP token that is itself pooled keeps the Overview Pools row with singular wording alongside its reserves strip
export const LpWithPool: StoryObj = {
    ...tokenPage(pooled, {holders: holders(pooled, 5), poolCount: 1, swaps: {[pooled.id]: 14}, knownTokens: [WTMR]}),
    play: async ({canvasElement}) => {
        const poolsLink = within(rowValue(canvasElement, 'Overview', 'Pools')).getByRole('link', {name: /1 pool/})
        expect(poolsLink).toHaveAttribute('href', `/token/${pooled.id}?tab=pools`)
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByText('1 NUMN = 2,500 wWTMR')).toBeVisible()
        expectFits(...summaryCards(canvasElement), strip)
    },
}

// real mainnet NUMN/NDEX reserves whose inverse rate is below 0.01
const mainnetNumnNdex: TokenRow = {
    id: '0x0dced0e01056ba66880523d331c10d3f8fd7a7df',
    name: 'NumenDEX LP Token',
    symbol: 'NDEX-LP',
    decimals: 18,
    totalSupply: '166666666666666667666',
    holderCount: 1,
    transferCount: 7,
    deployTx: null,
    firstBlock: 187_950,
    token0: NUMN.address,
    token1: '0x2456f756084bc884f59bf1aa92845dee142cdb56',
    token0Symbol: 'NUMN',
    token1Symbol: 'NDEX',
    token0Decimals: 18,
    token1Decimals: 18,
    reserve0: '1000000000000000006',
    reserve1: '29014666666666666840754',
    proxyType: null,
    implementations: null,
}

const mainnetNdex = token(1, {id: '0x2456f756084bc884f59bf1aa92845dee142cdb56', name: 'NumenDEX Token', symbol: 'NDEX', decimals: 18})

export const LpSmallRate: StoryObj = {
    ...tokenPage(mainnetNumnNdex, {
        holders: [holder(mainnetNumnNdex, evmAddress(1), mainnetNumnNdex.totalSupply!)],
        swaps: {[mainnetNumnNdex.id]: 6},
        knownTokens: [mainnetNdex],
    }),
    play: async ({canvasElement, userEvent}) => {
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByRole('link', {name: /NUMN reserve/})).toHaveAttribute('href', `/address/${NUMN.address}`)
        expect(within(strip).getByRole('link', {name: /NDEX reserve/})).toHaveAttribute('href', `/token/${mainnetNdex.id}`)
        const titles = [...strip.querySelectorAll('[data-slot=card-title]')]
        expect(titles[0]).toHaveTextContent('≈1 NUMN')
        expect(titles[1]).toHaveTextContent('≈29.01K NDEX')
        expect([...titles[2].children].map(el => el.textContent)).toEqual(['1 NUMN ≈ 29.01K NDEX', '1 NDEX ≈ 0.00003446 NUMN'])
        expect(titles[3]).toHaveTextContent('6')
        expect(strip.querySelector('sub')).toBeNull()
        expectFits(strip)

        const reserveTrigger = titles[0].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        await userEvent.hover(reserveTrigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('1.000000000000000006 NUMN')
        await userEvent.unhover(reserveTrigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const rateTrigger = titles[2].children[0].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        await userEvent.hover(rateTrigger)
        const rateTip = await screen.findByRole('tooltip')
        expect(rateTip).toHaveTextContent('1 NUMN ≈ 29,014.666666 NDEX')
        expect(rateTip).toHaveTextContent('1 NDEX ≈ 0.000034465327 NUMN')
        await userEvent.unhover(rateTrigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}

// a pair that never emitted Sync shows dashes for reserves and exchange rate
const unsyncedPair = pair(12, NUMN, {address: orbit.id, symbol: orbit.symbol, decimals: orbit.decimals}, {reserve0: null, reserve1: null})

export const LpUnsynced: StoryObj = {
    ...tokenPage(unsyncedPair, {holders: holders(unsyncedPair, 2), knownTokens: [orbit]}),
    play: async ({canvasElement}) => {
        const strip = reservesTile(canvasElement)
        expect(within(strip).getAllByText('—')).toHaveLength(3)
        expect(within(strip).getByText('0')).toBeVisible()
    },
}

// a pair emptied to zero reserves keeps 0 for reserves and hides the undefined exchange rate
const emptyPair = pair(13, NUMN, {address: orbit.id, symbol: orbit.symbol, decimals: orbit.decimals}, {reserve0: '0', reserve1: '0'})

export const LpZeroReserves: StoryObj = {
    ...tokenPage(emptyPair, {holders: holders(emptyPair, 1), swaps: {[emptyPair.id]: 4}, knownTokens: [orbit]}),
    play: async ({canvasElement}) => {
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByText('0 NUMN')).toBeVisible()
        expect(within(strip).getByText('0 oUSD')).toBeVisible()
        expect(within(strip).getByText('—')).toBeVisible()
        expect(within(strip).getByText('4')).toBeVisible()
    },
}

// two distinct contracts with identical symbols disambiguate their reserve labels
const twinA = token(20, {symbol: 'USD', decimals: 6})
const twinB = token(21, {symbol: 'USD', decimals: 6})
const sameSymbolPair = pair(14, {address: twinA.id, symbol: 'USD', decimals: 6}, {address: twinB.id, symbol: 'USD', decimals: 6}, {reserve0: units(500, 6), reserve1: units(500, 6)})

export const LpSameSymbol: StoryObj = {
    ...tokenPage(sameSymbolPair, {holders: holders(sameSymbolPair, 1), knownTokens: [twinA, twinB]}),
    play: async ({canvasElement}) => {
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByRole('link', {name: new RegExp(`USD \\(${shortHash(twinA.id)}\\) reserve`)})).toHaveAttribute('href', `/token/${twinA.id}`)
        expect(within(strip).getByRole('link', {name: new RegExp(`USD \\(${shortHash(twinB.id)}\\) reserve`)})).toHaveAttribute('href', `/token/${twinB.id}`)
        expectFits(strip)
    },
}

// a pooled token answering no symbol or decimals falls back to its short hash, base units, and a dash rate
const missingMetaPair = pair(16, NUMN, {address: bare.id, symbol: null, decimals: 0}, {token1Decimals: null, reserve0: units(10, 18), reserve1: '4200'})

export const LpMissingMeta: StoryObj = {
    ...tokenPage(missingMetaPair, {holders: holders(missingMetaPair, 1), knownTokens: [bare]}),
    play: async ({canvasElement}) => {
        expect(within(heading(canvasElement)).getByText(`LP NUMN/${shortHash(bare.id)}`)).toBeVisible()
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByRole('link', {name: new RegExp(`${shortHash(bare.id)} reserve`)})).toHaveAttribute('href', `/token/${bare.id}`)
        const titles = [...strip.querySelectorAll('[data-slot=card-title]')]
        expect(titles.map(el => el.textContent)).toEqual(['10 NUMN', '4,200', '—', '0'])
        expectFits(strip)
    },
}

// a proxied LP pair shows Implementation inside Basic Info above the full-width reserves strip
const proxiedPair = {...pooled, ...proxy('Eip1167', evmAddress(46))}

export const LpProxy: StoryObj = {
    ...tokenPage(proxiedPair, {holders: holders(proxiedPair, 3), swaps: {[proxiedPair.id]: 9}, knownTokens: [WTMR]}),
    play: async ({canvasElement}) => {
        expect(within(heading(canvasElement)).getByText('LP NUMN/wWTMR')).toBeVisible()
        expect(heading(canvasElement).querySelector('[data-slot=badge]')).toHaveTextContent('Proxy')
        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(within(impl).getByRole('link', {name: shortHash(evmAddress(46))})).toHaveAttribute('href', `/address/${evmAddress(46)}`)
        expect(impl.textContent).toContain('EIP-1167 · fixed')
        expectFits(...summaryCards(canvasElement), reservesTile(canvasElement))
    },
}

// uint112 max reserves and a sub-micro exchange rate using compact zero-count notation
const UINT112_MAX = (2n ** 112n - 1n).toString()
const extremePair = pair(
    15,
    {address: huge.id, symbol: huge.symbol, decimals: 18},
    {address: orbit.id, symbol: orbit.symbol, decimals: 6},
    {reserve0: UINT112_MAX, reserve1: '1000000000'}
)

export const LpExtremeReserves: StoryObj = {
    ...tokenPage(extremePair, {holders: holders(extremePair, 2), swaps: {[extremePair.id]: 1_234_567}, knownTokens: [huge, orbit]}),
    play: async ({canvasElement}) => {
        const strip = reservesTile(canvasElement)
        expect(strip.querySelector('sub')).not.toBeNull()
        expectFits(...summaryCards(canvasElement), strip)
    },
}

// a token with no metadata, zero pools, null head timestamp, and undated first block
export const NoMetadata: StoryObj = {
    ...tokenPage({...bare, deployTx: null}, {holders: holders(bare, 5), blockTimes: {[bare.firstBlock]: null}, headTimestamp: null}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(heading(canvasElement)).toHaveTextContent(/^Token$/)
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('21,000,000,000,000,000,000,000,000')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('—')
        const pools = rowValue(canvasElement, 'Overview', 'Pools')
        expect(pools.textContent).toBe('0')
        expect(within(pools).queryByRole('link')).toBeNull()
        expect(rowValue(canvasElement, 'Basic Info', 'Decimals').textContent).toBe('—')
        expect(rowValue(canvasElement, 'Basic Info', 'First Seen').textContent).toBe('#429,000')
    }),
}

// the mainnet DEX LP token, its whole supply a few billion of its smallest unit, shown without truncation
const nlp: TokenRow = {
    id: '0xacc96782e7336a38d066687f2bb6247fe854adad',
    name: 'Numen DEX LP',
    symbol: 'NLP',
    decimals: 18,
    totalSupply: '3162277660',
    holderCount: 2,
    transferCount: 2,
    deployTx: null,
    firstBlock: 109_457,
    token0: '0x0000000000000000000000000000000000000802',
    token1: '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9',
    token0Symbol: 'NUMN',
    token1Symbol: 'wWTMR',
    token0Decimals: 18,
    token1Decimals: 1,
    reserve0: '1000000000000000000',
    reserve1: '10',
    proxyType: null,
    implementations: null,
}

export const DustSupply: StoryObj = {
    ...tokenPage(nlp, {
        holders: [holder(nlp, '0x0db8300836bd652c361c4158a8e69167cf33571f', '3162277660'), holder(nlp, '0x0000000000000000000000000000000000000001', '1000')],
        knownTokens: [WTMR],
    }),
    play: async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('0.00000000316227766 NLP')
        expect(within(reservesTile(canvasElement)).getByText('1 NUMN = 1 wWTMR')).toBeVisible()
    },
}

export const ExtremeNumbers: StoryObj = {
    ...tokenPage({...huge, deployTx: {...huge.deployTx!, timestamp: FIXED_DEPLOY_TS}}, {holders: holders(huge, 5), yesterdayTransfers: 1_234_567, dayBeforeTransfers: 1_408_358}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('1,234,567 (−12.33%)')
        expectFits(heading(canvasElement), ...summaryCards(canvasElement))
        expectTimesFit(card(canvasElement, 'Basic Info'))
    }),
}

const unbrokenToken: TokenRow = {
    ...deployedOrbit,
    name: 'https://token.numen-network.org/unbroken-erc20-identifier-string-value',
    symbol: 'VERYLONGUNBROKENERC20TOKENSYMBOLVALUE',
}

export const UnbrokenHeading: StoryObj = {
    ...tokenPage(unbrokenToken, {holders: holders(unbrokenToken, 3), yesterdayTransfers: 4, dayBeforeTransfers: 2}),
    play: all(cardsFit, async ({canvasElement}) => {
        expectFits(heading(canvasElement), ...summaryCards(canvasElement))
    }),
}

const highDecimalsAndEmptyFacets: TokenRow = {
    ...deployedOrbit,
    decimals: 24,
    totalSupply: '123456000000000000000000000',
    proxyType: 'Eip2535Diamond',
    implementations: [],
}

export const HighDecimalsAndEmptyFacets: StoryObj = {
    ...tokenPage(highDecimalsAndEmptyFacets, {holders: holders(highDecimalsAndEmptyFacets, 2), yesterdayTransfers: 3, dayBeforeTransfers: 3}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('123.456 oUSD')
        expect(rowValue(canvasElement, 'Basic Info', 'Decimals').textContent).toBe('24')
        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(impl.textContent).toContain('0 facets')
        expect(impl.textContent).toContain('EIP-2535 · upgradeable')
    }),
}

const ORBIT_DESC = 'USD-pegged stablecoin backed by audited on-chain reserves.'

export const WithProfile: StoryObj = withNetworkConfig(
    {
        ...tokenPage(deployedOrbit, {holders: holders(orbit, 5), yesterdayTransfers: 12, dayBeforeTransfers: 10, poolCount: 2}),
        play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
            const logo = heading(canvasElement).closest('.mt-6')!.querySelector('img')!
            expect(logo.getBoundingClientRect().width).toBe(40)
            await expect(canvas.getByText(ORBIT_DESC)).toBeVisible()

            const linksVal = rowValue(canvasElement, 'Basic Info', 'Links')
            const links = within(linksVal).getAllByRole('link')
            expect(links.map(a => a.getAttribute('aria-label'))).toEqual(['Official Website', 'White Paper', 'Official Email', 'GitHub', 'X', 'Telegram'])

            const linksTip = canvas.getByLabelText(TOKEN_LINKS_TIP)
            await userEvent.hover(linksTip)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(TOKEN_LINKS_TIP)
            await userEvent.unhover(linksTip)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

            expectFits(heading(canvasElement), ...summaryCards(canvasElement))
        }),
    },
    {
        tokens: {
            [orbit.id]: {
                logo: MOCK_TOKEN_LOGO,
                description: ORBIT_DESC,
                links: {
                    website: 'https://orbit.example',
                    whitePaper: 'https://orbit.example/whitepaper.pdf',
                    email: 'team@orbit.example',
                    github: 'https://github.com/orbit-usd',
                    x: 'https://x.com/orbit_usd',
                    telegram: 'https://t.me/orbit_usd',
                },
            },
        },
    }
)

const nftCol = nftCollection(0, 'ERC721')

export const NftCollectionRedirects: StoryObj = pageStory(
    {tokenById: null, nftCollectionById: nftCol},
    {params: {address: nftCol.id}, redirect: `/nft/${nftCol.id}`}
)
