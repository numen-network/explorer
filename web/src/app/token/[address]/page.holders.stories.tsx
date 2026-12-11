import type {StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, screen, waitFor, within} from 'storybook/test'
import HolderDistribution from '@/components/HolderDistribution'
import {EDGE} from '@/lib/chartColors'
import {fmtBalance, fmtInt} from '@/lib/format'
import {HOLDER_DIST_LIMIT} from '@/lib/holderDistribution'
import {HEAD} from '../../../../../mock/fixtures.js'
import {activity, evmAddress, holder, holders, token, UINT256_MAX, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {columnTexts, expectAddressForm, expectFits, expectPagersFit, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import TokenPage from './page'
import {tokenPage, orbit, solo, huge} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Holders', ...pageMeta(TokenPage)}

const TITLE = 'Asset Breakdown by Holders'
const burnt = token(5, {totalSupply: '0', holderCount: 0, transferCount: 2})
const WTMR_TOP = holders(WTMR, HOLDER_DIST_LIMIT)

// each row of the breakdown legend as [tier, amount, share]
const breakdownRows = (root: HTMLElement) =>
    within(within(root).getByRole('list', {name: TITLE}))
        .getAllByRole('listitem')
        .map(li => [...li.children].slice(1).map(el => el.textContent))

const distributionCard = (root: HTMLElement) => within(root).getByRole('list', {name: TITLE}).closest('[data-slot=card]')!

const ringSlices = (root: HTMLElement) => {
    const el = distributionCard(root).querySelector<HTMLElement>('[_echarts_instance_]')!
    const chart = echarts.getInstanceByDom(el)!
    const series = chart.getOption().series as {data: {name: string; value: number; itemStyle: {color: string}; silent?: boolean}[]}[]
    return series[0].data
}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

export const Many: StoryObj = {
    ...tokenPage(WTMR, {holders: WTMR_TOP.slice(0, 20), topHolders: WTMR_TOP}),
    play: async context => {
        const {canvas, canvasElement, userEvent} = context
        expectAddressForm(canvasElement.querySelector('[data-slot=table-container]')!)
        await expect(canvasElement).toHaveTextContent('A total of 1,204 holders')
        await expect(canvas.getByRole('textbox', {name: 'Search Address'})).toBeVisible()
        const tallies = WTMR_TOP.slice(0, 20).map((h, i) => activity(h.address, i))
        expect(columnTexts(canvasElement, 'Transactions')).toEqual(tallies.map(a => fmtInt(a.txCount)))
        expect(columnTexts(canvasElement, 'First seen')).toEqual(tallies.map(a => `#${fmtInt(a.firstSeenBlock)}`))
        expect(columnTexts(canvasElement, 'Last active')).toEqual(tallies.map(a => `#${fmtInt(a.lastActiveBlock)}`))
        const distCard = distributionCard(canvasElement) as HTMLElement
        expectFits(distCard)
        expect(breakdownRows(canvasElement)).toEqual([
            ['Top 10', '≈439.34K wWTMR', '35.14%'],
            ['11-50', '≈235.53K wWTMR', '18.84%'],
            ['51-100', '≈103.22K wWTMR', '8.25%'],
            ['101-500', '≈240.79K wWTMR', '19.26%'],
            ['Others', '≈231.09K wWTMR', '18.48%'],
        ])
        const top10Sum = WTMR_TOP.slice(0, 10).reduce((sum, row) => sum + BigInt(row.balance), 0n)
        const top10Trigger = distCard.querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        await userEvent.hover(top10Trigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(fmtBalance(top10Sum, WTMR.decimals, WTMR.symbol))
        await userEvent.unhover(top10Trigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'holders'})
        expectPagersFit(canvasElement)
        await tooltipsInView(context)
    },
}

// paging down the table still summarizes the global top 500 holders
export const PageThree: StoryObj = {
    ...tokenPage(WTMR, {holders: WTMR_TOP.slice(40, 60), topHolders: WTMR_TOP}, {page: '3'}),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, '#')).toEqual(Array.from({length: 20}, (_, i) => String(41 + i)))
        expect(breakdownRows(canvasElement).map(([label]) => label)).toEqual(['Top 10', '11-50', '51-100', '101-500', 'Others'])
        expectPagersFit(canvasElement)
    },
}

export const One: StoryObj = {
    ...tokenPage(solo, {holders: [holder(solo, evmAddress(0), solo.totalSupply)]}),
    play: async ({canvasElement}) => {
        await expect(canvasElement).toHaveTextContent(/A total of 1 holder\b/)
        expect(shares(canvasElement)).toEqual(['100.00%'])
        expect(breakdownRows(canvasElement)).toEqual([['Top 10', '21M RSC', '100.00%']])
    },
}

export const Empty: StoryObj = {
    ...tokenPage(burnt),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.queryByText(TITLE)).toBeNull()
        await expect(canvasElement).toHaveTextContent('A total of 0 holders')
        await expect(canvas.getByText('No Data')).toBeVisible()
    },
}

// what each holder reads in the Share column, in table order
const shares = (root: HTMLElement) => columnTexts(root, 'Share')

// a share of a supply nobody read has no figure and hides the breakdown card
export const SupplyUnknown: StoryObj = {
    ...tokenPage({...orbit, totalSupply: null, holderCount: 5}, {holders: holders(orbit, 5)}),
    play: async ({canvas, canvasElement}) => {
        expect(shares(canvasElement)).toEqual(Array(5).fill('—'))
        expect(canvas.queryByText(TITLE)).toBeNull()
    },
}

// active holders against zero reported supply hide the breakdown card and show dash shares
export const SupplyZeroWithHolders: StoryObj = {
    ...tokenPage({...orbit, totalSupply: '0', holderCount: 3}, {holders: holders(orbit, 3)}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 3 holders')
        expect(shares(canvasElement)).toEqual(Array(3).fill('—'))
        expect(canvas.queryByText(TITLE)).toBeNull()
    },
}

// a holder just short of half the largest supply with as many transactions as
// the index can count, and one holding its smallest unit that never sent one
export const ExtremeNumbers: StoryObj = {
    ...tokenPage(huge, {
        holders: [holder(huge, evmAddress(0), (BigInt(UINT256_MAX) / 2n).toString()), holder(huge, evmAddress(1), '1')],
        tallies: [{id: evmAddress(0), txCount: 2_147_483_647, firstSeenBlock: 0, lastActiveBlock: HEAD, isContract: false}, {...activity(evmAddress(1), 1), lastActiveBlock: null}],
    }),
    play: async context => {
        const {canvas, canvasElement} = context
        await expect(shares(canvasElement)).toEqual(['49.99%', '<0.01%'])
        await expect(columnTexts(canvasElement, 'Transactions')).toEqual(['2,147,483,647', '37'])
        expect(columnTexts(canvasElement, 'Last active')).toEqual([`#${fmtInt(HEAD)}`, ''])
        expectFits(distributionCard(canvasElement))
        expect(breakdownRows(canvasElement).map(([label, , share]) => [label, share])).toEqual([
            ['Top 10', '50.00%'],
            ['Others', '49.99%'],
        ])
        expect(canvas.getByText('Latest 10,000')).toBeVisible()
        expectPagersFit(canvasElement)
        await tooltipsInView(context)
    },
}

const atLimitToken = token(6, {totalSupply: units(500, 9), holderCount: HOLDER_DIST_LIMIT})
const atLimitHolders = Array.from({length: HOLDER_DIST_LIMIT}, (_, i) => holder(atLimitToken, evmAddress(i), units(1, 9)))

const gappedToken = token(7, {totalSupply: units(1_000, 18), holderCount: 5})
const gappedHolders = Array.from({length: 5}, (_, i) => holder(gappedToken, evmAddress(i), units(160, 18)))

const overSupplyToken = token(8, {totalSupply: units(1_000, 18), holderCount: 600})
const overSupplyHolders = [
    ...Array.from({length: 10}, (_, i) => holder(overSupplyToken, evmAddress(i), units(90, 18))),
    ...Array.from({length: 20}, (_, i) => holder(overSupplyToken, evmAddress(10 + i), units(15, 18))),
]

export const HolderDistributionBoundaries: StoryObj = {
    ...tokenPage(solo),
    render: () => (
        <div className="space-y-4">
            <div data-case="at-limit" className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">At limit (500 holders, exact supply)</div>
                <HolderDistribution balances={atLimitHolders} holderCount={HOLDER_DIST_LIMIT} totalSupply={units(500, 9)} decimals={9} symbol="SHRD" />
            </div>
            <div data-case="over-limit-others" className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Over limit (501 holders, remaining supply in Others)</div>
                <HolderDistribution balances={atLimitHolders} holderCount={HOLDER_DIST_LIMIT + 1} totalSupply={units(1_000, 9)} decimals={9} symbol="SHRD" />
            </div>
            <div data-case="over-limit-exact" className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Over limit with exact top sum (600 holders, Others omitted)</div>
                <HolderDistribution balances={atLimitHolders} holderCount={600} totalSupply={units(500, 9)} decimals={9} symbol="SHRD" />
            </div>
            <div data-case="untracked" className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Untracked gap (5 holders below totalSupply)</div>
                <HolderDistribution balances={gappedHolders} holderCount={5} totalSupply={units(1_000, 18)} decimals={18} symbol="LBND" />
            </div>
            <div data-case="over-supply" className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Over supply (indexed balances exceed reported supply)</div>
                <HolderDistribution balances={overSupplyHolders} holderCount={600} totalSupply={units(1_000, 18)} decimals={18} symbol="MUD" />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const section = (name: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
        expectFits(...canvasElement.querySelectorAll('[data-slot=card]'))

        const atLimit = section('at-limit')
        expect(breakdownRows(atLimit)).toEqual([
            ['Top 10', '10 SHRD', '2.00%'],
            ['11-50', '40 SHRD', '8.00%'],
            ['51-100', '50 SHRD', '10.00%'],
            ['101-500', '400 SHRD', '80.00%'],
        ])
        await waitFor(() => expect(ringSlices(atLimit)).toHaveLength(4))

        const overLimit = section('over-limit-others')
        expect(breakdownRows(overLimit)).toEqual([
            ['Top 10', '10 SHRD', '1.00%'],
            ['11-50', '40 SHRD', '4.00%'],
            ['51-100', '50 SHRD', '5.00%'],
            ['101-500', '400 SHRD', '40.00%'],
            ['Others', '500 SHRD', '50.00%'],
        ])
        await waitFor(() => expect(ringSlices(overLimit)).toHaveLength(5))

        const overExact = section('over-limit-exact')
        expect(breakdownRows(overExact)).toEqual([
            ['Top 10', '10 SHRD', '2.00%'],
            ['11-50', '40 SHRD', '8.00%'],
            ['51-100', '50 SHRD', '10.00%'],
            ['101-500', '400 SHRD', '80.00%'],
        ])
        await waitFor(() => expect(ringSlices(overExact)).toHaveLength(4))

        const untracked = section('untracked')
        expect(breakdownRows(untracked)).toEqual([['Top 10', '800 LBND', '80.00%']])
        await waitFor(() => {
            const slices = ringSlices(untracked)
            expect(slices).toHaveLength(2)
            expect(slices[0].value).toBeCloseTo(80, 2)
            expect(slices[1]).toMatchObject({value: 20, silent: true, itemStyle: {color: EDGE}})
        })

        const overSupply = section('over-supply')
        expect(breakdownRows(overSupply)).toEqual([
            ['Top 10', '900 MUD', '90.00%'],
            ['11-50', '300 MUD', '30.00%'],
        ])
        await waitFor(() => {
            const slices = ringSlices(overSupply)
            expect(slices).toHaveLength(2)
            expect(slices[0].value).toBeCloseTo(75, 2)
            expect(slices[1].value).toBeCloseTo(25, 2)
        })
    },
}

// contract holders carry the SC badge in the Holders table while EOA holders stay unmarked
const vaultHolder = evmAddress(70)
const eoaHolder = evmAddress(71)

export const ContractHolders: StoryObj = {
    ...tokenPage(WTMR, {
        holders: [holder(WTMR, vaultHolder, units(500_000, 1)), holder(WTMR, eoaHolder, units(100_000, 1))],
        tallies: [activity(vaultHolder, 1, {isContract: true, lastActiveBlock: null}), activity(eoaHolder, 2, {isContract: false})],
    }),
    play: async ({canvas, canvasElement, userEvent}) => {
        const headerRow = canvas.getByRole('link', {name: WTMR.id}).parentElement!
        await expect(within(headerRow).getByText('SC')).toBeVisible()

        const table = canvasElement.querySelector('table')!
        const rows = [...table.querySelectorAll<HTMLElement>('tbody tr')]
        const scMark = within(rows[0]).getByText('SC')
        await expect(scMark).toBeVisible()
        expect(within(rows[1]).queryByText('SC')).toBeNull()

        await userEvent.hover(scMark)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Smart contract account')
    },
}

// looking up a holder by mixed-case address normalizes server-side and shows global rank, balance, share and activity
const rank42 = WTMR_TOP[41]
const rank42Mixed = '0x' + rank42.address.slice(2).replace(/[a-f]/g, (c: string, i: number) => (i % 2 === 0 ? c.toUpperCase() : c))

export const LookupFound: StoryObj = {
    ...tokenPage(
        WTMR,
        {
            holders: [rank42],
            topHolders: WTMR_TOP,
            tallies: [activity(rank42.address, 41)],
        },
        {tab: 'holders', q: rank42Mixed}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent(/A total of 1 holder\b/)
        await expect(canvas.getByRole('textbox', {name: 'Search Address'})).toHaveValue(rank42Mixed)
        await expect(canvas.getByText(TITLE)).toBeVisible()
        expect(columnTexts(canvasElement, '#')).toEqual(['42'])
        expect(columnTexts(canvasElement, 'Balance')).toEqual(['3,571.4 wWTMR'])
        expect(columnTexts(canvasElement, 'Share')).toEqual(['0.28%'])
        expect(columnTexts(canvasElement, 'Transactions')).toEqual([fmtInt(activity(rank42.address, 41).txCount)])
        const pageLinks = [...canvasElement.querySelectorAll<HTMLAnchorElement>('[data-slot=pagination] a[href]')]
        expect(pageLinks.length).toBeGreaterThan(0)
        for (const a of pageLinks) {
            expect(Object.fromEntries(new URL(a.href).searchParams)).toMatchObject({tab: 'holders', q: rank42Mixed})
        }
    },
}

// tied balances break by id_ASC so the second holder still receives rank #2
const tieToken = token(9, {totalSupply: units(1_000, 18), holderCount: 2})
const tieAddrs = [evmAddress(80), evmAddress(81)].sort()
const tieHolders = tieAddrs.map(addr => holder(tieToken, addr, units(500, 18)))

export const LookupTieRank: StoryObj = {
    ...tokenPage(
        tieToken,
        {
            holders: [tieHolders[1]],
            topHolders: tieHolders,
            tallies: [activity(tieAddrs[1], 2)],
        },
        {tab: 'holders', q: tieAddrs[1]}
    ),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, '#')).toEqual(['2'])
        expect(columnTexts(canvasElement, 'Share')).toEqual(['50.00%'])
    },
}

// valid address that never held the token returns null from tokenHolderById
const neverHeldAddr = evmAddress(99)

export const LookupNotFound: StoryObj = {
    ...tokenPage(
        WTMR,
        {
            holders: [],
            topHolders: WTMR_TOP,
            holderLookup: null,
        },
        {tab: 'holders', q: neverHeldAddr}
    ),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 holders')
        await expect(canvas.getByRole('textbox', {name: 'Search Address'})).toHaveValue(neverHeldAddr)
        expect(canvas.queryByRole('alert')).toBeNull()
        await expect(canvas.getByText('No Data')).toBeVisible()
    },
}

export const LookupInvalidAddress: StoryObj = {
    ...tokenPage(WTMR, {holders: [], topHolders: WTMR_TOP}, {tab: 'holders', q: '0xdeadbeef'}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvasElement).toHaveTextContent('A total of 0 holders')
        const input = canvas.getByRole('textbox', {name: 'Search Address'})
        await expect(input).toHaveValue('0xdeadbeef')
        await expect(input).toHaveAttribute('aria-invalid', 'true')
        await expect(canvas.getByRole('alert')).toHaveTextContent('Please enter a valid address.')
        await expect(canvas.getByText('No Data')).toBeVisible()
    },
}
