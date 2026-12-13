import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {DAILY} from '../../../mock/fixtures/home.js'
import {all, axesLegible, cardsFit, categoriesIn, expectNamedNavs, lastTooltipLines, tooltipsInView} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import {uniswapDown, uniswapPools, type MockUniswapPool} from '../../.storybook/uniswap'
import Home from './page'
import {home, many} from './page.stories.helpers'

export default {title: 'Pages/Home/Uniswap', ...pageMeta(Home)}

const D = DAILY.slice(-30).map(d => d.id)
const V3_ADDR = '0x5602e17d192cd9ec52b839c1f8a32f29f55ee4b1'
const V2_ADDR = '0x81fc60b77e91699001fbb45265774ffc1767806d'
const V4_MID = '0xfb93ee22a421dcccadc9c8cc7d9875374d30ee5e1075dc73009b360bb45e2382'
const V4_TINY = '0xdae90af690ef2f3ab48272fc6b83b3ae77c1bbe8aab67c72bf9062bcc7108d64'

const POOL_V3: MockUniswapPool = {
    address: V3_ADDR,
    name: 'NUMN / USDC 1%',
    dex: 'uniswap-v3-base',
    fee: '1',
    quoteSymbol: 'USDC',
    tvlUsd: 2784.82,
    vol24hUsd: 0.01,
    spotPriceUsd: 0.000616,
    candles: [
        [D[12], 0.00102, 1.85],
        [D[13], 0.00098, 5.1],
        [D[14], 0.00098, 0],
        [D[15], 0.00054, 342.93],
        [D[16], 0.0006, 88.1],
        [D[17], 0.0008, 216.14],
        [D[18], 0.00107, 443.64],
        [D[19], 0.00211, 3276.24],
        [D[20], 0.00156, 1474.71],
        [D[21], 0.00138, 184.87],
        [D[22], 0.00101, 985.39],
        [D[23], 0.00083, 234.52],
        [D[24], 0.00076, 26.93],
        [D[25], 0.00069, 72.22],
        [D[26], 0.00063, 23.15],
        [D[27], 0.00062, 0.48],
        [D[28], 0.00062, 0],
        [D[29], 0.00061, 0.01],
    ],
}

const POOL_V2: MockUniswapPool = {
    address: V2_ADDR,
    name: 'NUMN / USDC',
    dex: 'uniswap-v2-base',
    quoteSymbol: 'USDC',
    tvlUsd: 1012.77,
    vol24hUsd: 29.88,
    spotPriceUsd: 0.000517,
    candles: [
        [D[13], 0.000124, 15.67],
        [D[14], 0.000327, 131.36],
        [D[15], 0.000541, 312.24],
        [D[16], 0.000598, 57.4],
        [D[17], 0.00081, 172],
        [D[18], 0.00105, 241.8],
        [D[19], 0.00212, 1112],
        [D[20], 0.00175, 440],
        [D[21], 0.00138, 50],
        [D[22], 0.001, 675],
        [D[23], 0.00085, 187],
        [D[24], 0.00077, 57],
        [D[25], 0.0007, 119.5],
        [D[26], 0.00061, 54.4],
        [D[27], 0.000545, 75.47],
        [D[28], 0.000559, 65.22],
        [D[29], 0.000517, 18.4],
    ],
}

const POOL_V4_MID: MockUniswapPool = {
    address: V4_MID,
    name: 'SPCXc / NUMN 0.038%',
    dex: 'uniswap-v4-base',
    quoteSymbol: 'SPCXc',
    tvlUsd: 0,
    candles: [
        [D[15], 0.00053, 8.08],
        [D[19], 0.00211, 55.32],
        [D[20], 0.00143, 17.32],
        [D[21], 0.00151, 1.38],
    ],
}

const POOL_V4_TINY: MockUniswapPool = {
    address: V4_TINY,
    name: 'SPCXc / NUMN 0.25%',
    dex: 'uniswap-v4-base',
    quoteSymbol: 'SPCXc',
    tvlUsd: 0,
    candles: [[D[15], 0.0006611, 0.57]],
}

// intentionally unsorted by 30d volume so stories verify descending volume sort
const UNSORTED_POOLS = [POOL_V2, POOL_V4_TINY, POOL_V3, POOL_V4_MID]

const chartCard = (root: HTMLElement) => within(root).getByRole('navigation', {name: 'Home chart'}).closest('[data-slot=card]') as HTMLElement

export const AllPools: StoryObj = {
    ...pageStory(home(many), {searchParams: {chart: 'uniswap'}, msw: uniswapPools(UNSORTED_POOLS)}),
    play: all(axesLegible, tooltipsInView, cardsFit, async ({canvasElement}) => {
        expectNamedNavs(canvasElement)
        const card = chartCard(canvasElement)
        const chartNav = within(card).getByRole('navigation', {name: 'Home chart'})
        expect(within(chartNav).getByRole('link', {name: 'Uniswap'})).toHaveAttribute('aria-current', 'page')
        expect(within(chartNav).getByRole('link', {name: 'Daily transactions'})).toHaveAttribute('href', '/')

        const poolsNav = within(card).getByRole('navigation', {name: 'Uniswap pools'})
        const links = within(poolsNav).getAllByRole('link')
        expect(links).toHaveLength(5)
        expect(links[0]).toHaveAttribute('aria-current', 'page')
        expect(links[0]).toHaveAttribute('href', '/?chart=uniswap')
        expect(links.slice(1).map(a => a.getAttribute('href'))).toEqual([
            `/?chart=uniswap&pool=${V3_ADDR}`,
            `/?chart=uniswap&pool=${V2_ADDR}`,
            `/?chart=uniswap&pool=${V4_MID}`,
            `/?chart=uniswap&pool=${V4_TINY}`,
        ])

        const ext = within(card).getByRole('link', {name: 'Open on Uniswap'})
        expect(ext).toHaveAttribute('href', 'https://app.uniswap.org/explore/tokens/base/0xC947c4c1AA52D1651CeE45d63C7f08aAa140aDF3')
        expect(within(card).getByRole('button', {name: 'Chart menu'})).toBeVisible()
        expect(categoriesIn(card)[0]).toHaveLength(30)

        const narrow = matchMedia('(width < 40rem)').matches
        await within(card).findByRole('button', {name: narrow ? 'Scroll right' : 'Scroll down'})

        const tip = lastTooltipLines(card)[0].join('')
        expect(tip).toContain('Price (VWAP)')
        expect(tip).toContain('Volume (USD)')
    }),
}

export const SelectedPool: StoryObj = {
    ...pageStory(home(many), {searchParams: {chart: 'uniswap', pool: V2_ADDR}, msw: uniswapPools(UNSORTED_POOLS)}),
    play: all(axesLegible, tooltipsInView, cardsFit, async ({canvasElement}) => {
        const card = chartCard(canvasElement)
        const poolsNav = within(card).getByRole('navigation', {name: 'Uniswap pools'})
        const links = within(poolsNav).getAllByRole('link')
        expect(links[2]).toHaveAttribute('aria-current', 'page')
        expect(within(card).getByRole('link', {name: 'Open on Uniswap'})).toHaveAttribute('href', `https://app.uniswap.org/explore/pools/base/${V2_ADDR}`)
        const tip = lastTooltipLines(card)[0].join('')
        expect(tip).toContain('Price (USD) $0.000517')
        expect(tip).toContain('Volume (USD) $18.4')
    }),
}

export const SinglePool: StoryObj = {
    ...pageStory(home(many), {searchParams: {chart: 'uniswap'}, msw: uniswapPools([POOL_V3])}),
    play: all(axesLegible, tooltipsInView, cardsFit, async ({canvasElement}) => {
        const card = chartCard(canvasElement)
        const poolsNav = within(card).getByRole('navigation', {name: 'Uniswap pools'})
        const links = within(poolsNav).getAllByRole('link')
        expect(links).toHaveLength(1)
        expect(links[0]).toHaveAttribute('aria-current', 'page')
        expect(links[0].textContent).not.toContain('All')
        expect(within(card).queryByRole('button', {name: 'Scroll down'})).toBeNull()
        expect(within(card).queryByRole('button', {name: 'Scroll right'})).toBeNull()
    }),
}

export const SubDollarVolume: StoryObj = {
    ...pageStory(home(many), {searchParams: {chart: 'uniswap', pool: V4_TINY}, msw: uniswapPools(UNSORTED_POOLS)}),
    play: all(axesLegible, tooltipsInView, cardsFit, async ({canvasElement}) => {
        const card = chartCard(canvasElement)
        const tip = lastTooltipLines(card)[0].join('')
        expect(tip).toContain('Price (USD) $0.0006611')
        expect(tip).toContain('Volume (USD) $0')
    }),
}

export const Empty: StoryObj = {
    ...pageStory(home(many), {searchParams: {chart: 'uniswap'}, msw: uniswapPools([])}),
    play: async ({canvasElement}) => {
        const card = chartCard(canvasElement)
        expect(within(card).getByText('No Uniswap pools found')).toBeVisible()
        expect(within(card).queryByRole('button', {name: 'Chart menu'})).toBeNull()
    },
}

export const Unavailable: StoryObj = {
    ...pageStory(home(many), {searchParams: {chart: 'uniswap'}, msw: uniswapDown}),
    play: async ({canvasElement}) => {
        const card = chartCard(canvasElement)
        expect(within(card).getByText('Uniswap pool data is temporarily unavailable')).toBeVisible()
        expect(within(card).queryByRole('button', {name: 'Chart menu'})).toBeNull()
    },
}

export const HiddenOnTestnet: StoryObj = {
    ...pageStory(home({...many, evmChainId: 320261}), {searchParams: {chart: 'uniswap'}, msw: uniswapPools(UNSORTED_POOLS)}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByRole('navigation', {name: 'Home chart'})).toBeNull()
        expect(canvas.getByText('Daily transactions')).toBeVisible()
        await waitFor(() => expect(categoriesIn(canvasElement)[0]).toHaveLength(30))
    },
}
