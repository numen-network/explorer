import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {LIQUIDITY_TIP, LP_HOLDERS_TIP, RATE_TIP} from '@/components/PoolRate'
import {shortHash} from '@/lib/format'
import {NUMN, pair, token, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, columnTexts, expectPagersFit, expectShortHashes} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import TokenPage from './page'
import {bare, huge, orbit, tokenPage} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Pools', ...pageMeta(TokenPage)}

const POOLS_TAB = {tab: 'pools'}
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)
const liquidityLines = (cell: Element) => [...cell.firstElementChild!.children].map(el => el.textContent)

const ndex = token(1, {id: '0x2456f756084bc884f59bf1aa92845dee142cdb56', name: 'NumenDEX Token', symbol: 'NDEX', decimals: 18})
const ndexTwin = token(25, {name: 'Wrapped NDEX', symbol: 'NDEX', decimals: 18})
const testTok = token(2, {id: '0xa417b372ed6d6076fcce02f531f709b261fc2845', name: 'Test Token', symbol: 'TEST', decimals: 18})
const npo = token(4, {id: '0x1e144970cb478adeaddbdfced586eb38afb3e0f9', name: 'Nitopool.Online', symbol: 'NPO', decimals: 0})

const ndexRef = {address: ndex.id, symbol: ndex.symbol, decimals: ndex.decimals}
const ndexTwinRef = {address: ndexTwin.id, symbol: ndexTwin.symbol, decimals: ndexTwin.decimals}
const testRef = {address: testTok.id, symbol: testTok.symbol, decimals: testTok.decimals}
const wtmrRef = {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals}
const npoRef = {address: npo.id, symbol: npo.symbol, decimals: npo.decimals}

// real mainnet pools (token0 and token1 orientations plus same-symbol disambiguation)
const poolNdexTest = pair(20, ndexRef, testRef, {
    id: '0xfdf6f0a3499bfd2bc72e523f6b04017c5913c8f9',
    holderCount: 2,
    transferCount: 10,
    reserve0: '491743728595056489534',
    reserve1: '5113836478086584260625',
})
const poolNumnNdex = pair(21, NUMN, ndexRef, {
    id: '0x0dced0e01056ba66880523d331c10d3f8fd7a7df',
    holderCount: 1,
    transferCount: 7,
    reserve0: '1000000000000000006',
    reserve1: '29014666666666666840754',
})
const poolNdexWtmr = pair(22, wtmrRef, ndexRef, {
    symbol: 'NLP',
    holderCount: 4,
    transferCount: 5,
    reserve0: units(250, 1),
    reserve1: units(250, 18),
})
const poolNdexNpo = pair(23, ndexRef, npoRef, {
    symbol: 'NDEX-LP',
    holderCount: 3,
    transferCount: 4,
    reserve0: '1101237542224990225806',
    reserve1: '1003537169',
})
const poolSameSymbol = pair(24, ndexRef, ndexTwinRef, {
    symbol: 'TWIN-LP',
    holderCount: 2,
    transferCount: 2,
    reserve0: units(500, 18),
    reserve1: units(1_000, 18),
})

export const Many: StoryObj = {
    ...tokenPage(
        ndex,
        {
            pools: [poolNdexTest, poolNumnNdex, poolNdexWtmr, poolNdexNpo, poolSameSymbol],
            swaps: {[poolNdexTest.id]: 3, [poolNumnNdex.id]: 6, [poolNdexWtmr.id]: 0, [poolNdexNpo.id]: 12, [poolSameSymbol.id]: 2},
            knownTokens: [testTok, WTMR, npo, ndexTwin],
        },
        POOLS_TAB
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const table = canvas.getByRole('columnheader', {name: 'Trading Pair'}).closest('table')!
        expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual([
            'Trading Pair',
            'Liquidity',
            'Exchange Rate',
            'LP Holders',
            'Swaps',
            'Contract',
        ])
        const baseLabel = `NDEX (${shortHash(ndex.id)})`
        const twinLabel = `NDEX (${shortHash(ndexTwin.id)})`
        expect(columnTexts(table, 'Exchange Rate')).toEqual([
            '1 NDEX ≈ 10.39 TEST',
            '1 NDEX ≈ 0.00003446 NUMN',
            '1 NDEX = 1 wWTMR',
            '1 NDEX ≈ 911.28K NPO',
            `1 ${baseLabel} = 2 ${twinLabel}`,
        ])
        expect(columnTexts(table, 'LP Holders')).toEqual(['2', '1', '4', '3', '2'])
        expect(columnTexts(table, 'Swaps')).toEqual(['3', '6', '0', '12', '2'])
        // Contract column stays plain short hash links rather than repeating LP chips
        const contracts = columnTexts(table, 'Contract')
        expectShortHashes(...contracts)
        // counterparty links route indexed tokens to /token and native precompile to /address
        const rows = [...table.querySelectorAll('tbody tr')]
        expect(rows[0].children[0].querySelector('a')).toHaveAttribute('href', `/token/${poolNdexTest.id}`)
        expect(rows[0].children[1].querySelector('a')).toHaveAttribute('href', `/token/${testTok.id}`)
        expect(rows[1].children[1].querySelector('a')).toHaveAttribute('href', `/address/${NUMN.address}`)
        expect(rows[0].children[5].querySelector('a')).toHaveAttribute('href', `/address/${poolNdexTest.id}`)
        expect(rows[4].children[0].querySelector('a')!.textContent).toBe(`${baseLabel} / ${twinLabel}`)
        expect(liquidityLines(rows[4].children[1])).toEqual([`500 ${baseLabel}`, `1,000 ${twinLabel}`])

        for (const tipText of [LIQUIDITY_TIP, RATE_TIP, LP_HOLDERS_TIP]) {
            const trigger = within(table).getByLabelText(tipText)
            await userEvent.hover(trigger)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(tipText)
            await userEvent.unhover(trigger)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }

        const rateTrigger = rows[0].children[2].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        await userEvent.hover(rateTrigger)
        const rateTip = await screen.findByRole('tooltip')
        expect(rateTip).toHaveTextContent('1 NDEX ≈ 10.399393 TEST')
        expect(rateTip).toHaveTextContent('1 TEST ≈ 0.096159454 NDEX')
        await userEvent.unhover(rateTrigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expectPagersFit(canvasElement)
    },
}

// paging preserves tab=pools on every pagination link
const pagedPools = Array.from({length: 5}, (_, i) =>
    pair(30 + i, ndexRef, {address: token(40 + i).id, symbol: token(40 + i).symbol, decimals: token(40 + i).decimals}, {holderCount: i + 1})
)

export const PageTwo: StoryObj = {
    ...tokenPage(ndex, {pools: pagedPools, poolCount: 25, swaps: {[pagedPools[0].id]: 9}}, {...POOLS_TAB, page: '2'}),
    play: async ({canvas, canvasElement}) => {
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'pools'})
        expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

export const One: StoryObj = {
    ...tokenPage(ndex, {pools: [poolNdexWtmr], swaps: {[poolNdexWtmr.id]: 1}, knownTokens: [WTMR]}, POOLS_TAB),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Trading Pair'}).closest('table')!
        expect(columnTexts(table, 'Exchange Rate')).toEqual(['1 NDEX = 1 wWTMR'])
        expect(columnTexts(table, 'Swaps')).toEqual(['1'])
    },
}

export const Empty: StoryObj = {
    ...tokenPage(orbit, {pools: [], poolCount: 0}, POOLS_TAB),
    play: async ({canvas}) => {
        expect(canvas.getByText('No Data')).toBeVisible()
    },
}

// unsynced pairs, one-side-null reserves, zero-reserve pools and missing metadata degrade gracefully
const poolUnsynced = pair(50, ndexRef, testRef, {reserve0: null, reserve1: null})
const poolHalfSynced = pair(54, ndexRef, testRef, {reserve0: units(10, 18), reserve1: null})
const poolZero = pair(51, ndexRef, NUMN, {reserve0: '0', reserve1: '0'})
const poolNoMeta = pair(52, ndexRef, {address: bare.id, symbol: null, decimals: 0}, {symbol: null, token1Decimals: null, reserve0: units(10, 18), reserve1: '4200'})

export const MissingData: StoryObj = {
    ...tokenPage(ndex, {pools: [poolUnsynced, poolHalfSynced, poolZero, poolNoMeta], knownTokens: [testTok, bare]}, POOLS_TAB),
    play: async ({canvas}) => {
        const table = canvas.getByRole('columnheader', {name: 'Trading Pair'}).closest('table')!
        const rows = [...table.querySelectorAll('tbody tr')]
        expect(columnTexts(table, 'Exchange Rate')).toEqual(['—', '—', '—', '—'])
        expect(rows[0].children[1].textContent).toBe('—')
        expect(rows[1].children[1].textContent).toBe('—')
        expect(liquidityLines(rows[2].children[1])).toEqual(['0 NDEX', '0 NUMN'])
        expect(liquidityLines(rows[3].children[1])).toEqual(['10 NDEX', `4,200 ${shortHash(bare.id)}`])
        expect(rows[3].children[0].textContent).toBe(`NDEX / ${shortHash(bare.id)}`)
        expect(rows[3].children[0].querySelector('span')).toBeNull()
    },
}

// subscript cutoff at 5 vs 6 leading fractional zeros plus uint112 max reserves
const UINT112_MAX = (2n ** 112n - 1n).toString()
const hugeRef = {address: huge.id, symbol: huge.symbol, decimals: 18}
const orbitRef = {address: orbit.id, symbol: orbit.symbol, decimals: 6}
const poolFiveZeros = pair(55, hugeRef, orbitRef, {reserve0: units(200_000, 18), reserve1: units(1, 6), holderCount: 5})
const poolSixZeros = pair(56, hugeRef, orbitRef, {reserve0: units(2_000_000, 18), reserve1: units(1, 6), holderCount: 8})
const poolSubscript = pair(53, hugeRef, orbitRef, {reserve0: UINT112_MAX, reserve1: '1000000000', holderCount: 2_147_483_647})

export const ExtremeRates: StoryObj = {
    ...tokenPage(
        huge,
        {
            pools: [poolFiveZeros, poolSixZeros, poolSubscript],
            swaps: {[poolFiveZeros.id]: 12, [poolSixZeros.id]: 34, [poolSubscript.id]: 9_876_543},
            knownTokens: [orbit],
        },
        POOLS_TAB
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('columnheader', {name: 'Trading Pair'}).closest('table')!
        const rows = [...table.querySelectorAll('tbody tr')]
        expect(rows[0].children[2].querySelector('sub')).toBeNull()
        expect(rows[0].children[2].textContent).toBe('1 LONGSYMBOLTOKEN = 0.000005 oUSD')
        expect(rows[1].children[2].querySelector('sub')?.textContent).toBe('6')
        expect(rows[1].children[2].textContent).toBe('1 LONGSYMBOLTOKEN = 0.065 oUSD')
        expect(rows[2].children[2].querySelector('sub')).not.toBeNull()
        expect(liquidityLines(rows[2].children[1])[1]).toBe('1,000 oUSD')
        expect(columnTexts(table, 'LP Holders')).toEqual(['5', '8', '2,147,483,647'])
        expect(columnTexts(table, 'Swaps')).toEqual(['12', '34', '9,876,543'])
        expectPagersFit(canvasElement)
    }),
}
