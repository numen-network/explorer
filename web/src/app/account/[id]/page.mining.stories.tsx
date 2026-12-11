import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, userEvent, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN, MAX_U128, ME, minedBlockRows, minedDays, SUBJECT} from '../../../../../mock/fixtures/accounts.js'
import {block, BLOCK_TIME, chainInfo, HEAD, numn, person} from '../../../../../mock/fixtures.js'
import {all, axesLegible, cardsFit, categoriesIn, columnTexts, expectPagersFit, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, Spec, activePage, pagerHrefs} from './page.stories.helpers'

export default {title: 'Pages/Account/Mining', ...pageMeta(AccountPage), decorators: [wellKnown]}

const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)
const FIXED_HEAD_ISO = '2026-10-20T12:00:00.000Z'
const FIXED_HEAD_MS = Date.parse(FIXED_HEAD_ISO)
const fixedDay = (back: number) => new Date(FIXED_HEAD_MS - back * 86_400_000).toISOString().slice(0, 10)
const fixedAt = (height: number) => new Date(FIXED_HEAD_MS - (HEAD - height) * BLOCK_TIME * 1000).toISOString()

type MinedDay = ReturnType<typeof minedDays>[number]
type MinedBlock = ReturnType<typeof minedBlockRows>[number]

const fixedMinedDays = (count: number) => minedDays(count).map((d: MinedDay, i: number) => ({...d, day: fixedDay(i)}))
const fixedMinedBlocks = (count: number) => minedBlockRows(count).map((b: MinedBlock) => ({...b, timestamp: fixedAt(b.height)}))
const fixedMinerWindow = (subjectDays: MinedDay[], others: number[]) => [
    ...subjectDays.map(d => ({...d, account: ME})),
    ...others.map((blocks, i) => ({day: fixedDay(0), blocks, rewards: numn(blocks * 150), fees: '0', account: person(i)})),
]

// pin head and day rows to a fixed UTC calendar window so stories never drift across UTC midnight
const miningStory = (spec: Spec, searchParams: Record<string, string> = {}, headTimestamp: string | null = FIXED_HEAD_ISO) => {
    const data = build(spec)
    const origBlocks = data.blocks as (args?: {where?: Record<string, unknown>}) => unknown[]
    const origMinerDayStats = data.minerDayStats as (args?: {where?: {account?: unknown; day_gte?: string | null}}) => unknown[]
    return pageStory(
        {
            ...data,
            blocks: (args: {where?: Record<string, unknown>} = {}) => {
                if (args.where?.height_eq != null) return [{height: args.where.height_eq, timestamp: fixedAt(args.where.height_eq as number)}]
                return args.where ? origBlocks(args) : [{height: headTimestamp === null ? 0 : HEAD, timestamp: headTimestamp, specVersion: block(HEAD).specVersion, cumExtrinsicsSigned: '0', cumTransfers: '0', cumEvmTxs: '0'}]
            },
            minerDayStats: (args: {where?: {account?: unknown; day_gte?: string | null}} = {}) => {
                if (!args.where?.account && 'day_gte' in (args.where ?? {}) && args.where?.day_gte == null) return []
                return origMinerDayStats(args)
            },
        },
        {params: {id: spec.account?.id ?? SUBJECT}, searchParams: {tab: 'mining', ...searchParams}}
    )
}

// a figure on the mining tile, read off the label above it
const tileFigure = (root: HTMLElement, label: string) =>
    [...root.querySelectorAll('[data-slot=card-description]')].find(d => d.textContent.trim() === label)!.parentElement!.querySelector('[data-slot=card-title]')!.textContent

// how many days the chart draws a bar for
const chartDays = (root: HTMLElement) => categoriesIn(root).map(days => days.length)

const ONE_BLOCK = [{...fixedMinedDays(1)[0], blocks: 1, rewards: numn(150)}]

export const OneBlock: StoryObj = {
    ...miningStory({minerDays: ONE_BLOCK, minerWindow: fixedMinerWindow(ONE_BLOCK, [400, 20]), mined: fixedMinedBlocks(1)}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        const block = fixedMinedBlocks(1)[0]
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('1')
        await expect(tileFigure(canvasElement, 'Cumulative rewards')).toBe('150 NUMN')
        await expect(canvasElement.querySelector('[aria-label="Block production rewards (150 NUMN) + fees (0 NUMN)."]')).not.toBeNull()
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#3 / 0.23%')
        await expect(tileFigure(canvasElement, 'Latest block')).toBe(`#${block.height.toLocaleString('en-US')}`)
        await waitFor(() => expect(chartDays(canvasElement)).toEqual([1]))

        const hashTrigger = within(canvasElement).getByText(shortHash(block.hash))
        await userEvent.hover(hashTrigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(block.hash)
        await userEvent.unhover(hashTrigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    }),
}

// sixty days mined and the chart draws the last thirty, fees of 0.0021 on every other day run the lifetime total past two decimals
export const Many: StoryObj = {
    ...miningStory({minerDays: fixedMinedDays(60), minerWindow: fixedMinerWindow(fixedMinedDays(30), [900, 2_400, 40]), mined: fixedMinedBlocks(20)}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await waitFor(() => expect(chartDays(canvasElement)).toEqual([30]))
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('3,390')
        await expect(tileFigure(canvasElement, 'Cumulative rewards')).toBe('≈508.5K NUMN')
        await expect(canvasElement.querySelector('[aria-label="Block production rewards (508,500 NUMN) + fees (0.063 NUMN)."]')).not.toBeNull()
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#2 / 33.66%')

        await expect(columnTexts(canvasElement, 'Production reward')).toContain(`150 ${CHAIN.symbol}`)
        const fees = columnTexts(canvasElement, 'Fees')
        await expect(fees).toContain(`0.0021 ${CHAIN.symbol}`)
        await expect(fees).toContain(`0 ${CHAIN.symbol}`)

        expect(activePage(canvasElement)).toBe('1')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=mining&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=mining&page=2&size=20`)
        expect(within(canvasElement).queryByText('Latest 10,000')).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// sole miner in the 30-day window on page 2 with lifetime blocks past the 10,000 pager cap
export const Capped: StoryObj = {
    ...miningStory({minerDays: fixedMinedDays(30), minerWindow: fixedMinerWindow(fixedMinedDays(30), []), mined: fixedMinedBlocks(20), counts: {mined: 10_001}}, {page: '2'}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvas, canvasElement}) => {
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('10,001')
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#1 / 100.00%')
        expect(activePage(canvasElement)).toBe('2')
        const hrefs = pagerHrefs(canvasElement)
        expect(hrefs.every(h => h.startsWith(`/account/${SUBJECT_ADDR}?tab=mining&`))).toBe(true)
        expect(hrefs).toContain(`/account/${SUBJECT_ADDR}?tab=mining&page=500&size=20`)
        expect(hrefs.some(h => h.includes('page=501'))).toBe(false)
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// share below 0.01% truncates to <0.01% rather than 0%
export const TinyShare: StoryObj = {
    ...miningStory({minerDays: ONE_BLOCK, minerWindow: fixedMinerWindow(ONE_BLOCK, [20_000]), mined: fixedMinedBlocks(1)}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#2 / <0.01%')
    }),
}

// mined before the window opened, so the window has no rank for it
export const OutsideWindow: StoryObj = {
    ...miningStory({minerDays: fixedMinedDays(60).slice(40), minerWindow: fixedMinerWindow([], [500]), mined: fixedMinedBlocks(20)}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('—')
    }),
}

// a genesis head with no timestamp passes a null day cutoff and leaves 30-day ranking unranked
export const GenesisHead: StoryObj = {
    ...miningStory({minerDays: ONE_BLOCK, minerWindow: fixedMinerWindow(ONE_BLOCK, [400]), mined: fixedMinedBlocks(1)}, {}, null),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('—')
    }),
}

// extreme lifetime counts and rewards stay inside the summary tile at every viewport width
const EXTREME_DAY = [{day: fixedDay(0), blocks: 2_147_483_647, rewards: MAX_U128, fees: numn(999_999.123456)}]
export const ExtremeAmounts: StoryObj = {
    ...miningStory({minerDays: EXTREME_DAY, minerWindow: fixedMinerWindow(EXTREME_DAY, []), mined: fixedMinedBlocks(1), counts: {mined: 2_147_483_647}}),
    play: all(cardsFit, axesLegible, tooltipsInView, async ({canvasElement}) => {
        await expect(tileFigure(canvasElement, 'Blocks produced')).toBe('2,147,483,647')
        await expect(tileFigure(canvasElement, 'Cumulative rewards')).toBe('≈340.28E NUMN')
        await expect(tileFigure(canvasElement, '30-day ranking/share')).toBe('#1 / 100.00%')
    }),
}
