import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import type {TokenRow} from '@/lib/gql'
import {evmAddress, holder, holders, NUMN, pair, proxy, token, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {expectFits} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import TokenPage from './page'
import {tokenPage, orbit, bare, huge} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Overview', ...pageMeta(TokenPage)}

const tile = (canvas: HTMLElement, label: string) => within(canvas).getByText(label, {selector: '[data-slot=card-description]'}).closest('[data-slot=card]')!

// what a tile reads under its figure, chip by chip
const chips = (canvas: HTMLElement, label: string) => [...tile(canvas, label).querySelectorAll('[data-slot=card-content] > span')].map(c => c.textContent)

// every tile in the row under the heading
const tiles = (canvas: HTMLElement) => [...tile(canvas, 'Total supply').parentElement!.children]

// the reserves strip directly beneath the KPI grid on an LP token page
const reservesTile = (canvas: HTMLElement) => tile(canvas, 'Total supply').parentElement!.nextElementSibling as HTMLElement

const heading = (canvas: HTMLElement) => within(canvas).getByRole('heading', {level: 1})

// the create tx names who deployed the token and where
export const Deployed: StoryObj = {
    ...tokenPage(orbit, {holders: holders(orbit, 5)}),
    play: async ({canvasElement}) => expect(chips(canvasElement, 'Deployed at')).toEqual([`${shortHash(orbit.deployTx!.from)} · creator`, `${shortHash(orbit.deployTx!.id)} · tx`]),
}

// a factory built token or one older than the index has no create tx, only the block it first moved in
export const NoDeployTx: StoryObj = {
    ...tokenPage({...orbit, deployTx: null}, {holders: holders(orbit, 5)}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText('Deployed at')).toBeNull()
        expect(chips(canvasElement, 'First seen')).toEqual([])
    },
}

// a token that is neither a proxy nor a pair carries no badge beside its name
export const NoBadges: StoryObj = {
    ...tokenPage(WTMR, {holders: holders(WTMR, 5)}),
    play: async ({canvasElement}) => expect(heading(canvasElement).querySelector('[data-slot=badge]')).toBeNull(),
}

const proxied = (kind: string, ...implementations: string[]) => tokenPage({...orbit, ...proxy(kind, ...implementations)}, {holders: holders(orbit, 5)})

export const ProxyUpgradeable: StoryObj = {
    ...proxied('Eip1967Direct', evmAddress(40)),
    play: async ({canvas, canvasElement}) => {
        expect(heading(canvasElement).querySelector('[data-slot=badge]')).toHaveTextContent('Proxy')
        expect(canvas.getByText(shortHash(evmAddress(40)))).toBeVisible()
        expect(chips(canvasElement, 'Implementation')).toEqual(['EIP-1967 · upgradeable'])
        expectFits(...tiles(canvasElement))
    },
}

export const ProxyFixed: StoryObj = {
    ...proxied('Eip1167', evmAddress(41)),
    play: async ({canvasElement}) => expect(chips(canvasElement, 'Implementation')).toEqual(['EIP-1167 · fixed']),
}

// a diamond delegates to one facet per group of functions
export const ProxyDiamond: StoryObj = {
    ...proxied('Eip2535Diamond', evmAddress(42), evmAddress(43), evmAddress(44)),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('3 facets')).toBeVisible()
        expect(chips(canvasElement, 'Implementation')).toEqual(['EIP-2535 · upgradeable'])
    },
}

// a kind with no EIP number shows under the name the detector gives it
export const ProxyNamedKind: StoryObj = {
    ...proxied('OpenZeppelin', evmAddress(45)),
    play: async ({canvasElement}) => expect(chips(canvasElement, 'Implementation')).toEqual(['OpenZeppelin · upgradeable']),
}

// a pair's share token names the two tokens it pools beside its own name and shows its reserves strip
const pooled = pair(10, NUMN, {address: WTMR.id, symbol: 'wWTMR', decimals: 1})

export const LpPair: StoryObj = {
    ...tokenPage(pooled, {holders: holders(pooled, 5), swaps: {[pooled.id]: 14}, knownTokens: [WTMR]}),
    play: async ({canvasElement}) => {
        expect(within(heading(canvasElement)).getByText('LP NUMN/wWTMR')).toBeVisible()
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByRole('link', {name: /NUMN reserve/})).toHaveAttribute('href', `/address/${NUMN.address}`)
        expect(within(strip).getByRole('link', {name: /wWTMR reserve/})).toHaveAttribute('href', `/token/${WTMR.id}`)
        expect(within(strip).getByText('1,000 NUMN')).toBeVisible()
        expect(within(strip).getByText('2.5M wWTMR')).toBeVisible()
        expect(within(strip).getByText('1 NUMN = 2,500 wWTMR')).toBeVisible()
        expect(within(strip).getByText('1 wWTMR = 0.0004 NUMN')).toBeVisible()
        expect(within(strip).getByText('14')).toBeVisible()
        expectFits(...tiles(canvasElement), strip)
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
    play: async ({canvasElement}) => {
        const strip = reservesTile(canvasElement)
        expect(within(strip).getByRole('link', {name: /NUMN reserve/})).toHaveAttribute('href', `/address/${NUMN.address}`)
        expect(within(strip).getByRole('link', {name: /NDEX reserve/})).toHaveAttribute('href', `/token/${mainnetNdex.id}`)
        const titles = [...strip.querySelectorAll('[data-slot=card-title]')]
        expect(titles[0]).toHaveTextContent('≈1 NUMN')
        expect(titles[1]).toHaveTextContent('≈29.01K NDEX')
        expect([...titles[2].children].map(el => el.textContent)).toEqual(['1 NUMN ≈ 29.01K NDEX', '1 NDEX ≈ 0.00003446 NUMN'])
        expect(titles[3]).toHaveTextContent('6')
        expectFits(strip)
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

// a proxied LP pair keeps five KPI tiles above the full-width reserves strip
const proxiedPair = {...pooled, ...proxy('Eip1167', evmAddress(46))}

export const LpProxy: StoryObj = {
    ...tokenPage(proxiedPair, {holders: holders(proxiedPair, 3), swaps: {[proxiedPair.id]: 9}, knownTokens: [WTMR]}),
    play: async ({canvasElement}) => {
        expect(tiles(canvasElement)).toHaveLength(5)
        expectFits(...tiles(canvasElement), reservesTile(canvasElement))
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
        expectFits(...tiles(canvasElement), strip)
    },
}

// a token that answers no name, symbol or decimals reads as Token, its supply counted in base units with no symbol
export const NoMetadata: StoryObj = {
    ...tokenPage(bare, {holders: holders(bare, 5)}),
    play: async ({canvasElement}) => {
        expect(heading(canvasElement)).toHaveTextContent(/^Token$/)
        expect(tile(canvasElement, 'Total supply').querySelector('[data-slot=card-title]')).toHaveTextContent(/^21Y$/)
    },
}

// the mainnet DEX LP token, its whole supply a few billion of its smallest unit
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
        expect(tile(canvasElement, 'Total supply').querySelector('[data-slot=card-title]')).toHaveTextContent('≈0 NLP')
        expect(within(reservesTile(canvasElement)).getByText('1 NUMN = 1 wWTMR')).toBeVisible()
    },
}

export const ExtremeNumbers: StoryObj = {
    ...tokenPage(huge, {holders: holders(huge, 5)}),
    play: async ({canvasElement}) => expectFits(heading(canvasElement), ...tiles(canvasElement)),
}
