import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import HalvingProgress from '@/components/HalvingProgress'
import {shiftDay} from '@/lib/charts'
import {fmtApprox} from '@/lib/format'
import {halvingAt} from '@/lib/halving'
import {BLOCK_TIME, chainInfo, GENESIS_HASH, HEAD, headUnder, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, columnTexts, expectFits, expectLegibleAxes, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectKpisFit, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

const HALVING = 12_500_000
// exact pallet_reward cap for InitialReward = 16e18 and HalvingInterval = 12_500_000
const EXACT_CAP = '399999983999999999700000000'
const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

export default {title: 'Pages/Charts/Block Rewards', ...pageMeta(ChartPage)}

function makeDay(id: string, rewards: string): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        rewards,
    }
}

function halvingCells(root: HTMLElement): [value: string, foot: string][] {
    const box = root.querySelector<HTMLElement>('[data-slot=halving-progress]')!
    return [...box.querySelectorAll<HTMLElement>('[data-slot=halving-cell]')].map(cell => [
        cell.querySelector('[data-slot=halving-value]')!.textContent!,
        cell.querySelector('[data-slot=halving-foot]')!.textContent!,
    ])
}

function expectHalvingFits(root: HTMLElement) {
    const box = root.querySelector<HTMLElement>('[data-slot=halving-progress]')!
    const card = box.querySelector<HTMLElement>('[data-slot=card]')!
    const cells = [...box.querySelectorAll<HTMLElement>('[data-slot=halving-cell]')]
    expect(cells).toHaveLength(3)
    expectFits(card, ...cells)
    const tops = new Set(cells.map(c => Math.round(c.getBoundingClientRect().top)))
    expect(tops.size).toBe(box.clientWidth >= 680 ? 1 : 3)
}

function halvingStory(height: number, days: Day[], play: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'block-rewards'}, searchParams}
        ),
        play: async context => {
            await play(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

export const Empty = checked(chart('block-rewards', NONE), ({canvasElement}) => {
    expect(halvingCells(canvasElement)).toEqual([
        ['16 NUMN', 'Halves to 8 NUMN'],
        ['#12,500,000', 'in 3y 7mo · 11,500,000 blocks'],
        ['0 NUMN', '0.00%'],
    ])
    const bar = within(canvasElement).getByRole('progressbar', {name: 'Total mined'})
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    expect(bar.children).toHaveLength(0)
    expectHalvingFits(canvasElement)
})

export const OneDay = chart('block-rewards', FIRST)

export const ManyDays = checked(chart('block-rewards', DAILY), ({canvasElement}) => {
    const mined = DAILY.reduce((sum, d) => sum + BigInt(d.rewards), 0n)
    expect(halvingCells(canvasElement)[0]).toEqual(['16 NUMN', 'Halves to 8 NUMN'])
    expect(halvingCells(canvasElement)[1]).toEqual(['#12,500,000', 'in 3y 7mo · 11,500,000 blocks'])
    expect(halvingCells(canvasElement)[2][0]).toBe(fmtApprox(mined, 18, 'NUMN'))
    expectHalvingFits(canvasElement)
})

// the latest completed two days end exactly on the last digit a reading shows
const truncationDays = [
    makeDay(shiftDay(HEAD_DAY, -2), numn(4.35)),
    makeDay(shiftDay(HEAD_DAY, -1), numn(1.15)),
    makeDay(HEAD_DAY, numn(16)),
]

export const TruncationEdge = halvingStory(HEAD, truncationDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectKpisFit(canvasElement)
    await tooltipsInView(context)
    expect(kpiRows(canvasElement)).toEqual([
        ['Yesterday', '1.15 NUMN', '−73.56%'],
        ['30d', '5.5 NUMN', '—'],
        ['90d', '5.5 NUMN', '—'],
        ['365d', '5.5 NUMN', '—'],
    ])
    const table = canvasElement.querySelector('table')!
    expect(columnTexts(table, 'Block Rewards (NUMN)')).toEqual(['16', '1.15', '4.35'])
    expect(columnTexts(table, 'Change')).toEqual(['+1291.30%', '−73.56%', '—'])
})

const HALVING_ERAS: {label: string; height: number; mined: bigint}[] = [
    {label: 'Sliver mined (height 1)', height: 1, mined: BigInt(numn(16))},
    {label: 'Halving next block', height: HALVING - 1, mined: BigInt(HALVING - 1) * 16n * 10n ** 18n},
    {label: 'Second era', height: HALVING, mined: BigInt(numn(200_000_000))},
    {label: 'Last paying era (1 planck)', height: 63 * HALVING, mined: BigInt(EXACT_CAP) - BigInt(HALVING)},
    {label: 'Emission ended', height: 64 * HALVING, mined: BigInt(EXACT_CAP)},
]

export const HalvingProgressEras: StoryObj = {
    ...chart('block-rewards', NONE),
    render: () => (
        <div className="space-y-6">
            {HALVING_ERAS.map(era => (
                <section key={era.label}>
                    <h2 className="mb-1.5 text-xs font-medium text-muted-foreground">{era.label}</h2>
                    <HalvingProgress halving={halvingAt(era.height, 10000)} mined={era.mined} blockTime={BLOCK_TIME} decimals={18} symbol="NUMN" />
                </section>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const sections = [...canvasElement.querySelectorAll<HTMLElement>('section')]
        expect(sections).toHaveLength(5)

        // one block mined shows <0.01% while keeping the 4px minimum progress sliver visible
        expect(halvingCells(sections[0])).toEqual([
            ['16 NUMN', 'Halves to 8 NUMN'],
            ['#12,500,000', 'in 3y 11mo · 12,499,999 blocks'],
            ['16 NUMN', '<0.01%'],
        ])
        const sliverBar = within(sections[0]).getByRole('progressbar', {name: 'Total mined'})
        expect(sliverBar.firstElementChild!.getBoundingClientRect().width).toBe(4)

        // last block before the first halving, singular block count and 49.99% truncated without rounding up
        expect(halvingCells(sections[1])).toEqual([
            ['16 NUMN', 'Halves to 8 NUMN'],
            ['#12,500,000', 'in 10s · 1 block'],
            ['≈199.99M NUMN', '49.99%'],
        ])

        expect(halvingCells(sections[2])).toEqual([
            ['8 NUMN', 'Halves to 4 NUMN'],
            ['#25,000,000', 'in 3y 11mo · 12,500,000 blocks'],
            ['200M NUMN', '50.00%'],
        ])

        // 63rd halving pays 1 planck per block, testing full precision wrapping across narrow columns
        expect(halvingCells(sections[3])).toEqual([
            ['0.000000000000000001 NUMN', 'Halves to 0 NUMN'],
            ['#800,000,000', 'in 3y 11mo · 12,500,000 blocks'],
            ['≈399.99M NUMN', '99.99%'],
        ])

        // 64th halving shifts InitialReward to zero and full emission reaches 100.00%
        expect(halvingCells(sections[4])).toEqual([
            ['0 NUMN', 'Emission ended'],
            ['—', 'No further halvings'],
            ['≈399.99M NUMN', '100.00%'],
        ])
        const fullBar = within(sections[4]).getByRole('progressbar', {name: 'Total mined'})
        expect(fullBar).toHaveAttribute('aria-valuenow', '100')

        for (const section of sections) expectHalvingFits(section)
    },
}

// a custom range outside history empties the chart without changing cumulative mined progress
const rangeDays = [
    makeDay(shiftDay(HEAD_DAY, -2), numn(100_000)),
    makeDay(shiftDay(HEAD_DAY, -1), numn(100_000)),
    makeDay(HEAD_DAY, numn(100_000)),
]

export const RangeIndependent = halvingStory(
    HEAD,
    rangeDays,
    async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No data in this range.')).toBeInTheDocument()
        expect(halvingCells(canvasElement)[2][0]).toBe('300K NUMN')
        expectHalvingFits(canvasElement)
    },
    {after: '2025-01-01', before: '2025-01-05'}
)

export const IssuanceAcrossUpgrade: StoryObj = {
    ...pageStory(
        {
            ...headUnder(10400),
            chainInfos: [{...chainInfo, totalBondedEscrow: '0', burnUntil: 4_942_748}],
            ...dailyMock([makeDay('2026-12-01', numn(16)), {...makeDay('2026-12-02', numn(20)), validatorPotRewards: numn(10)}]),
        },
        {params: {slug: 'block-rewards'}, searchParams: {r: 'all'}}
    ),
    play: async context => {
        const {canvas, canvasElement} = context
        const stats = canvasElement.querySelector('[data-slot=halving-progress]')!
        expect(stats.nextElementSibling).toHaveAttribute('data-slot', 'chart-kpis')
        expect(stats.children[0]).toHaveTextContent('Block reward40 NUMN20 · miner10 · validator pot10 · burn')
        expect(stats.children[1]).toHaveTextContent('Burn ends#4,942,74810 NUMN unminted per block')
        expect(stats).toHaveTextContent('#12,500,000')
        expect(canvas.getAllByText('Total issued')[0].parentElement).toHaveTextContent('46 NUMN')
        expect(canvasElement.querySelector('a[href="/block/900001"]')).toBeVisible()
        expectFits(canvasElement)
        await cardsFit(context)
    },
}

export const BurnBoundary: StoryObj = {
    ...chart('block-rewards', NONE),
    render: () => (
        <div className="space-y-6">
            {[HEAD + 1, HEAD, 0].map(until => (
                <HalvingProgress key={until} halving={halvingAt(HEAD, 10400, until)} mined={0n} blockTime={BLOCK_TIME} decimals={18} symbol="NUMN" />
            ))}
        </div>
    ),
    play: async context => {
        const [before, at, none] = context.canvasElement.querySelectorAll('[data-slot=halving-progress]')
        expect(before).toHaveTextContent('Burn ends#1,000,001')
        expect(before).toHaveTextContent('10 · validator pot10 · burn')
        expect(at).toHaveTextContent('Burn ended#1,000,000')
        expect(none).toHaveTextContent('Burn ends—No active burn')
        for (const row of [at, none]) expect(row).toHaveTextContent('40 NUMN20 · miner20 · validator pot0 · burn')
        await cardsFit(context)
    },
}
