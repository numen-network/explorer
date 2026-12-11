import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {account, acct, at, base, chainInfo, HEAD, HEAD_TIME, identity, numn, person} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectAddressForm, expectFits} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import MinersPage from './page'

export default {title: 'Pages/Miners/List', ...pageMeta(MinersPage)}

const DAY_MS = 86_400_000
const REWARD = 150
const U128_MAX = (2n ** 128n - 1n).toString()
const INT_MAX = 2 ** 31 - 1
// the latest block lookup asks by timestamp alone, so each miner's last block is filed under its time
const LAST_BLOCKS = new Map<string, {height: number; author: {id: string}}>()
const sealed = <T extends {id: string}>(who: T, height: number) => {
    const lastMinedTimestamp = at(height)
    LAST_BLOCKS.set(lastMinedTimestamp, {height, author: {id: who.id}})
    return {...who, lastMinedTimestamp}
}
const blocksAt = ({where}: {where?: {timestamp_in?: string[]; height_eq?: number}} = {}) => {
    if (where?.timestamp_in != null) return where.timestamp_in.flatMap(t => LAST_BLOCKS.get(t) ?? [])
    if (where?.height_eq === 0) return base.blocks({where})
    return [{height: HEAD, timestamp: at(HEAD), specVersion: 10000, cumExtrinsicsSigned: '0', cumTransfers: '0', cumEvmTxs: '0'}]
}

const WIDEST = sealed(acct(98, identity('W'.repeat(32), {judgements: ['KnownGood']})), HEAD - 150)

const miner = (n: number) => sealed({...person(n), id: account(60 + n)}, HEAD - n * 3)
const dayAgo = (daysAgo: number) => new Date(HEAD_TIME - daysAgo * DAY_MS).toISOString().slice(0, 10)
const minerDay = (who: object, daysAgo: number, blocks: number, rewards = numn(blocks * REWARD), fees = numn(blocks * 0.00125)) => ({
    day: dayAgo(daysAgo),
    blocks,
    rewards,
    fees,
    account: who,
})

type MinerDayFixture = ReturnType<typeof minerDay>

const filterByWindow = (rows: MinerDayFixture[], {rejectBound = false} = {}) =>
    ({where}: {where?: {day_gte?: string | null}} = {}) => {
        if (where == null || !('day_gte' in where)) return rows
        if (rejectBound || where.day_gte == null) return []
        return rows.filter(row => row.day >= where.day_gte!)
    }

const activeWindow = (root: HTMLElement) => root.querySelector('nav[aria-label="Window"] [aria-current="page"]')?.textContent

// one row per miner and day, the page sums them per miner
const dailyRows = (dayCount: number, minerCount: number) =>
    Array.from({length: dayCount}, (_, d) => Array.from({length: minerCount}, (_, m) => minerDay(miner(m), d, 700 - m * 55 + (d % 7) * 9))).flat()

const minersIn = (w: string | undefined, rows: MinerDayFixture[], opts?: {rejectBound?: boolean}) =>
    pageStory({minerDayStats: filterByWindow(rows, opts), blocks: blocksAt}, {searchParams: w === undefined ? {} : {w}})

export const Empty: StoryObj = {
    ...minersIn(undefined, []),
    play: async ({canvas, canvasElement}) => {
        await expect(activeWindow(canvasElement)).toBe('24h')
        await expect(canvas.getByText('No blocks in this window.')).toBeVisible()
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...minersIn('24h', [minerDay(miner(0), 0, 4_210)]),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        await expect(rows).toHaveLength(1)
        await expect([rows[0].cells[0].textContent, rows[0].cells[3].textContent, rows[0].cells[4].textContent]).toEqual(['1', '4,210', '100.00%'])
    }),
}

export const Many: StoryObj = {
    ...minersIn('24h', Array.from({length: 40}, (_, i) => minerDay(miner(i), 0, 340 - i * 8))),
    play: all(cardsFit, async ({canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        await expect(rows).toHaveLength(40)
        await expect(rows[0].cells[0].textContent).toBe('1')
        await expect(rows.at(-1)?.cells[0].textContent).toBe('40')
    }),
}

export const Week: StoryObj = {
    ...minersIn('7d', [...dailyRows(7, 12), minerDay(miner(12), 8, 5_000)]),
    play: async ({canvas, canvasElement}) => {
        await expect(activeWindow(canvasElement)).toBe('7d')
        await expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(12)
        await expect(canvas.getByText('window boundaries are UTC days')).toBeVisible()
    },
}

export const Month: StoryObj = {
    ...minersIn('30d', [...dailyRows(30, 12), minerDay(miner(12), 31, 50_000)]),
    play: async ({canvasElement}) => {
        await expect(activeWindow(canvasElement)).toBe('30d')
        await expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(12)
    },
}

// no day bound, so 90 days of rows all count and the UTC window note hides
export const AllTime: StoryObj = {
    ...minersIn('all', [...dailyRows(90, 12), minerDay(miner(12), 89, 100)], {rejectBound: true}),
    play: async ({canvas, canvasElement}) => {
        await expect(activeWindow(canvasElement)).toBe('All')
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        await expect(rows).toHaveLength(13)
        await expect(rows.at(-1)?.cells[3].textContent).toBe('100')
        await expect(canvas.queryByText('window boundaries are UTC days')).toBeNull()
    },
}

// unrecognised window queries fall back to the 24h cutoff
export const InvalidWindow: StoryObj = {
    ...minersIn('99d', [minerDay(miner(0), 0, 500), minerDay(miner(1), 2, 999)]),
    play: async ({canvasElement}) => {
        await expect(activeWindow(canvasElement)).toBe('24h')
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        await expect(rows).toHaveLength(1)
        await expect(rows[0].cells[3].textContent).toBe('500')
    },
}

// a miner that stopped long ago still shows the last block it sealed
const RETIRED = sealed({...person(5), id: account(75)}, HEAD - 400_000)
export const LatestBlock: StoryObj = {
    ...minersIn('all', [minerDay(miner(0), 0, 900), minerDay(RETIRED, 50, 300)]),
    play: async ({canvasElement}) => {
        const latest = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(row => row.cells[2].querySelector('a')?.textContent)
        await expect(latest).toEqual(['#1,000,000', '#600,000'])
    },
}

// a miner without an identity reads as its address, whole from sm up and 7…4 below it
export const AddressForm: StoryObj = {
    ...minersIn('24h', Array.from({length: 4}, (_, i) => minerDay(sealed({id: account(80 + i)}, HEAD - 200 - i), 0, 900 - i * 100))),
    play: async ({canvasElement}) => expectAddressForm(canvasElement),
}

// one miner holds every block but one, the other holds that one
export const ExtremeCounts: StoryObj = {
    ...minersIn('24h', [minerDay(WIDEST, 0, INT_MAX, U128_MAX, '0'), minerDay(WIDEST, 1, INT_MAX, numn(150), '0'), minerDay(miner(2), 0, 1, '0', '0')]),
    play: all(cardsFit, async ({canvasElement}) => {
        expectFits(canvasElement)
        const shares = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(row => row.cells[4].textContent)
        await expect(shares).toEqual(['99.99%', '<0.01%'])
    }),
}

// multi-day sums reorder rank by total blocks and show full-precision tooltips only on truncated amounts
export const FeesAndIncome: StoryObj = {
    ...minersIn('7d', [
        minerDay(miner(2), 0, 10, numn(160), '0'),
        minerDay(miner(1), 0, 200, numn(3_200), '4900000000000000'),
        minerDay(miner(0), 1, 150, numn(2_400), '500000000000000000'),
        minerDay(miner(0), 0, 150, numn(2_400), '1235087049106000000'),
    ]),
    play: async ({canvasElement, userEvent}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')]
        await expect(rows.map(row => [row.cells[0].textContent, row.cells[1].textContent, row.cells[3].textContent])).toEqual([
            ['1', 'Polaris Guild', '300'],
            ['2', 'Orbit Labs', '200'],
            ['3', expect.any(String), '10'],
        ])
        await expect(rows.map(row => [row.cells[5].textContent, row.cells[6].textContent, row.cells[7].textContent])).toEqual([
            ['4,800 NUMN', '≈1.73 NUMN', '≈4,801.73 NUMN'],
            ['3,200 NUMN', '≈0 NUMN', '≈3,200 NUMN'],
            ['160 NUMN', '0 NUMN', '160 NUMN'],
        ])
        expect(rows[0].cells[5].querySelector('[data-slot=tooltip-trigger]')).toBeNull()
        expect(rows[2].cells[6].querySelector('[data-slot=tooltip-trigger]')).toBeNull()
        const approxFees = rows[0].cells[6].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        approxFees.scrollIntoView({inline: 'center', block: 'nearest'})
        await userEvent.hover(approxFees)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('1.735087049106 NUMN')
        await userEvent.unhover(approxFees)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        const tinyFees = rows[1].cells[6].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
        tinyFees.scrollIntoView({inline: 'center', block: 'nearest'})
        await userEvent.hover(tinyFees)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('0.0049 NUMN')
        await userEvent.unhover(tinyFees)
    },
}

// mainnet rebuilding from genesis, indexed to #5,589 of #220,095 with every
// block so far mined on 2026-09-14 at 16 NUMN each. the database matches no
// day against a null start
const REBUILT = [1_989, 1_143, 1_096, 912, 293, 82, 37, 11, 7, 6, 3, 3, 2, 2, 1, 1, 1]
const rebuiltRows = REBUILT.map((blocks, i) => ({day: '2026-09-14', blocks, rewards: numn(blocks * 16), fees: '0', account: miner(i)}))

// the window runs back from the newest indexed block, not from today
export const IndexBehind: StoryObj = {
    ...pageStory(
        {
            chainInfos: [{...chainInfo, head: 220_095, finalizedHead: 5_587}],
            blocks: ({where}: {where?: {timestamp_in?: string[]}} = {}) => (where?.timestamp_in == null ? [{height: 5_589, timestamp: '2026-09-14T11:33:41.000Z'}] : blocksAt({where})),
            minerDayStats: ({where}: {where: {day_gte: string | null}}) => rebuiltRows.filter(row => where.day_gte != null && row.day >= where.day_gte),
        },
        {searchParams: {w: '24h'}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const blocks = [...canvasElement.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(row => row.cells[3]?.textContent)
        await expect(blocks).toEqual(['1,989', '1,143', '1,096', '912', '293', '82', '37', '11', '7', '6', '3', '3', '2', '2', '1', '1', '1'])
    }),
}

// a genesis-only chain has no head timestamp, so bounded windows match no day rows
export const GenesisHead: StoryObj = {
    ...pageStory(
        {
            blocks: ({where}: {where?: {timestamp_in?: string[]; height_eq?: number}} = {}) =>
                where?.timestamp_in != null
                    ? []
                    : where?.height_eq === 0
                      ? base.blocks({where})
                      : [{height: 0, timestamp: null, specVersion: 10000, cumExtrinsicsSigned: '0', cumTransfers: '0', cumEvmTxs: '0'}],
            minerDayStats: filterByWindow([minerDay(miner(0), 0, 4_210)]),
        },
        {searchParams: {w: '24h'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(activeWindow(canvasElement)).toBe('24h')
        await expect(canvas.getByText('No blocks in this window.')).toBeVisible()
    }),
}
