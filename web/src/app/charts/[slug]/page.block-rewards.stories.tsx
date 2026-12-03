import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {fmtApprox} from '@/lib/format'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {expectFits} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, FIRST, kpiRows, NONE, type Day, type Play} from './page.stories.helpers'

const HALVING = 12_500_000
// exact pallet_reward cap for InitialReward = 16e18 and HalvingInterval = 12_500_000
const EXACT_CAP = '399999983999999999700000000'
const HEAD_AT = '2026-12-03T00:12:00.000Z'

export default {title: 'Pages/Charts/Block Rewards', ...pageMeta(ChartPage)}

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
        play,
    }
}

const oneDayWith = (rewards: string): Day[] => [{...FIRST[0], rewards}]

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
export const TruncationEdge: StoryObj = {
    ...chart('block-rewards', DAILY.map((d, i) => (i === DAILY.length - 3 ? {...d, rewards: numn(4.35)} : i === DAILY.length - 2 ? {...d, rewards: numn(1.15)} : d))),
    play: async ({canvasElement}) => {
        expect(kpiRows(canvasElement)[0]).toEqual(['Yesterday', '1.15 NUMN', '−73.56%'])
    },
}

// one block mined shows <0.01% while keeping the 4px minimum progress sliver visible
export const SliverMined = halvingStory(1, oneDayWith(numn(16)), ({canvasElement}) => {
    expect(halvingCells(canvasElement)).toEqual([
        ['16 NUMN', 'Halves to 8 NUMN'],
        ['#12,500,000', 'in 3y 11mo · 12,499,999 blocks'],
        ['16 NUMN', '<0.01%'],
    ])
    const bar = within(canvasElement).getByRole('progressbar', {name: 'Total mined'})
    expect(bar.firstElementChild!.getBoundingClientRect().width).toBe(4)
    expectHalvingFits(canvasElement)
})

// last block before the first halving, singular block count and 49.99% truncated without rounding up
export const HalvingNextBlock = halvingStory(
    HALVING - 1,
    oneDayWith(String(BigInt(HALVING - 1) * 16n * 10n ** 18n)),
    ({canvasElement}) => {
        expect(halvingCells(canvasElement)).toEqual([
            ['16 NUMN', 'Halves to 8 NUMN'],
            ['#12,500,000', 'in 10s · 1 block'],
            ['≈199.99M NUMN', '49.99%'],
        ])
        expectHalvingFits(canvasElement)
    }
)

export const SecondEra = halvingStory(HALVING, oneDayWith(numn(200_000_000)), ({canvasElement}) => {
    expect(halvingCells(canvasElement)).toEqual([
        ['8 NUMN', 'Halves to 4 NUMN'],
        ['#25,000,000', 'in 3y 11mo · 12,500,000 blocks'],
        ['200M NUMN', '50.00%'],
    ])
    expectHalvingFits(canvasElement)
})

// 63rd halving pays 1 planck per block, testing full precision wrapping across narrow columns
export const LastPayingEra = halvingStory(63 * HALVING, oneDayWith(String(BigInt(EXACT_CAP) - BigInt(HALVING))), ({canvasElement}) => {
    expect(halvingCells(canvasElement)).toEqual([
        ['0.000000000000000001 NUMN', 'Halves to 0 NUMN'],
        ['#800,000,000', 'in 3y 11mo · 12,500,000 blocks'],
        ['≈399.99M NUMN', '99.99%'],
    ])
    expectHalvingFits(canvasElement)
})

// 64th halving shifts InitialReward to zero and full emission reaches 100.00%
export const RewardRunOut = halvingStory(64 * HALVING, oneDayWith(EXACT_CAP), ({canvasElement}) => {
    expect(halvingCells(canvasElement)).toEqual([
        ['0 NUMN', 'Emission ended'],
        ['—', 'No further halvings'],
        ['≈399.99M NUMN', '100.00%'],
    ])
    const bar = within(canvasElement).getByRole('progressbar', {name: 'Total mined'})
    expect(bar).toHaveAttribute('aria-valuenow', '100')
    expectHalvingFits(canvasElement)
})

// a custom range outside history empties the chart without changing cumulative mined progress
export const RangeIndependent = halvingStory(
    HEAD,
    DAILY,
    async ({canvas, canvasElement}) => {
        const mined = DAILY.reduce((sum, d) => sum + BigInt(d.rewards), 0n)
        await expect(canvas.getByText('No data in this range.')).toBeInTheDocument()
        expect(halvingCells(canvasElement)[2][0]).toBe(fmtApprox(mined, 18, 'NUMN'))
        expectHalvingFits(canvasElement)
    },
    {after: '2025-01-01', before: '2025-01-05'}
)
