import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {GREEN, RED, tint} from '@/lib/chartColors'
import {CHARTS, GROUPS} from '@/lib/charts'
import type {PalletDayRow} from '@/lib/gql'
import {numn} from '../../../../mock/fixtures.js'
import {axisTexts, categoriesIn, expectFits, expectLegibleAxes, expectTooltipsInView, filledSpans, lastTooltipLines, lonePointsPainted} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import ChartsPage from './page'
import {hoverCategory, seriesDataOf} from './[slug]/page.stories.helpers'
import {buildDays, overviewStory} from './page.stories.helpers'

export default {title: 'Pages/Charts/Overview', ...pageMeta(ChartsPage)}

const pacedDay = (id: string, blocks: number, msPerBlock: number) => ({
    blocks,
    tsFirst: `${id}T00:00:00.000Z`,
    tsLast: new Date(Date.parse(`${id}T00:00:00.000Z`) + Math.max(0, blocks - 1) * msPerBlock).toISOString(),
})

// 35 completed UTC days plus an in-progress head day (back = 0) with distinct values.
// head day is plotted in the 30-day mini charts and excluded from the Yesterday KPI readings
const FULL_HISTORY = buildDays(36, (back, id) => {
    if (back === 0) {
        return {
            ...pacedDay(id, 42, 11_000),
            difficultyClose: '5100000000',
            difficultySum: String(42n * 5_100_000_000n),
            difficultyMin: '4800000000',
            difficultyMax: '5400000000',
            baseFeeClose: String(380_000_000_000),
            feeMultiplierClose: String(1_050n * 10n ** 18n),
            weightNormalRefTime: String(1_000n * 1_000_000_000n),
            weightOperationalRefTime: String(100n * 1_000_000_000n),
            weightMandatoryRefTime: String(200n * 1_000_000_000n),
            weightMaxRefTime: '50000000000000',
            blockSize: '120000',
            blockSizeMax: '50000000',
            evmGasUsed: '90000',
            contractCalls: 25,
            contractsDeployed: 1,
            contractsTotal: 86,
            minersActive: 6,
            rewards: numn(672),
            minerFees: numn(28),
            extrinsicsSigned: 18,
            cumExtrinsicsSigned: '91918',
            evmTxs: 3,
            fees: numn(5),
            feeTreasury: numn(4),
            feeMiner: numn(1),
            tip: '0',
            evmFees: numn(2),
            substrateFees: numn(3),
            transfers: 7,
            cumTransfers: '28747',
            transferVolume: numn(8_000),
            cumTransferVolume: numn(45_108_000),
            accountsTotal: 1_613,
            accountsActive: 12,
            referendaTotal: 11,
            issuanceTotal: numn(594_421_000),
            issuanceInactive: numn(550_000_000),
            issuanceTransferable: numn(585_081_000),
            treasuryPot: numn(500_000_004),
        }
    }
    const blocks = back === 1 ? 8_400 : back === 2 ? 8_000 : 8_100 + ((back * 37) % 300)
    const msPerBlock = back === 1 ? 10_000 : back === 2 ? 12_500 : 9_800 + ((back * 53) % 600)
    const rewards = numn(blocks * 16)
    const minerFees = numn(back === 1 ? 600 : back === 2 ? 400 : 300 + (back % 7) * 50)
    const totalFees = back === 1 ? 25 : back === 2 ? 20 : 20 + (back % 15)
    const tipN = back % 4 === 0 ? 1 : 0
    const baseN = totalFees - tipN
    const feeMinerN = baseN / 5
    const feeTreasuryN = baseN - feeMinerN
    const evmN = Math.floor(totalFees * 0.3)
    const subN = totalFees - evmN
    const difficulty = back === 1 ? 5_000_000_000 : back === 2 ? 4_000_000_000 : 4_200_000_000 + (35 - back) * 20_000_000
    return {
        ...pacedDay(id, blocks, msPerBlock),
        difficultyClose: String(difficulty),
        difficultySum: String(BigInt(difficulty) * BigInt(blocks)),
        difficultyMin: String(Math.round(difficulty * 0.8)),
        difficultyMax: String(Math.round(difficulty * 1.25)),
        baseFeeClose: String(back === 1 ? 360_000_000_000 : back === 2 ? 400_000_000_000 : (360 + (back % 6) * 10) * 1_000_000_000),
        feeMultiplierClose: String(BigInt(back === 1 ? 1_000 : back === 2 ? 800 : 900 + (back % 5) * 25) * 10n ** 18n),
        weightNormalRefTime: String(BigInt(back === 1 ? 210 : back === 2 ? 172 : 100 + (back % 7) * 20) * 1_000_000_000_000n),
        weightOperationalRefTime: String(BigInt(back <= 2 ? 12 : 10) * 1_000_000_000_000n),
        weightMandatoryRefTime: String(24n * 1_000_000_000_000n),
        weightMaxRefTime: '10000000000000000',
        blockSize: String((20 + (back % 5) * 5) * 1_000_000),
        blockSizeMax: '10000000000',
        evmGasUsed: String(back === 1 ? 1_800_000 : back === 2 ? 1_500_000 : (900 + (back % 6) * 150) * 1_000),
        contractCalls: back === 1 ? 450 : back === 2 ? 360 : 200 + (back % 8) * 30,
        contractsDeployed: back === 1 ? 5 : back === 2 ? 4 : 1 + (back % 3),
        contractsTotal: back === 1 ? 85 : back === 2 ? 80 : 12 + (35 - back) * 2,
        minersActive: 18 + (back % 9),
        rewards,
        minerFees,
        extrinsicsSigned: 300 + ((back * 19) % 120),
        cumExtrinsicsSigned: String(80_000 + (35 - back) * 350),
        evmTxs: 12 + (back % 10),
        fees: numn(totalFees),
        feeTreasury: numn(feeTreasuryN),
        feeMiner: numn(feeMinerN),
        tip: numn(tipN),
        evmFees: numn(evmN),
        substrateFees: numn(subN),
        transfers: 90 + ((back * 11) % 60),
        cumTransfers: String(25_000 + (35 - back) * 110),
        transferVolume: numn(120_000 + (back % 10) * 15_000),
        cumTransferVolume: numn(40_000_000 + (35 - back) * 150_000),
        accountsTotal: back === 1 ? 1_200 + 34 * 12 + 3 : 1_200 + (35 - back) * 12,
        accountsActive: back === 1 ? 150 : back === 2 ? 120 : 80 + (back % 15),
        referendaTotal: 8 + Math.floor((35 - back) / 10),
        issuanceTotal: numn(590_000_000 + (35 - back) * 130_000),
        issuanceInactive: numn(550_000_000),
        issuanceTransferable: numn(581_000_000 + (35 - back) * 120_000),
        treasuryPot: numn(back === 1 ? 500_000_000 : back === 2 ? 400_000_000 : 450_000_000 + (35 - back) * 100_000),
    }
})

const FULL_PALLET_DAYS: PalletDayRow[] = FULL_HISTORY.flatMap((d, i) => {
    const back = FULL_HISTORY.length - 1 - i
    if (back === 0) {
        return [
            {day: d.id, pallet: 'Timestamp', calls: 42},
            {day: d.id, pallet: 'Balances', calls: 30},
            {day: d.id, pallet: 'Revive', calls: 10},
        ]
    }
    if (back === 1) {
        return [
            {day: d.id, pallet: 'Timestamp', calls: 8_400},
            {day: d.id, pallet: 'Balances', calls: 600},
            {day: d.id, pallet: 'Revive', calls: 200},
            {day: d.id, pallet: 'ConvictionVoting', calls: 100},
            {day: d.id, pallet: 'Identity', calls: 50},
            {day: d.id, pallet: 'Utility', calls: 150},
            {day: d.id, pallet: 'Treasury', calls: 50},
            {day: d.id, pallet: 'ImOnline', calls: 50},
        ]
    }
    if (back === 2) {
        return [
            {day: d.id, pallet: 'Timestamp', calls: 8_000},
            {day: d.id, pallet: 'Balances', calls: 500},
            {day: d.id, pallet: 'Ethereum', calls: 100},
            {day: d.id, pallet: 'Utility', calls: 200},
            {day: d.id, pallet: 'ImOnline', calls: 200},
        ]
    }
    return [
        {day: d.id, pallet: 'Timestamp', calls: d.blocks},
        {day: d.id, pallet: 'Balances', calls: 400 + (back % 5) * 40},
        {day: d.id, pallet: 'Revive', calls: 30 + (back % 4) * 10},
        {day: d.id, pallet: 'Utility', calls: 90 + (back % 3) * 20},
        {day: d.id, pallet: 'ImOnline', calls: 100},
    ]
})

const cardByTitle = (root: HTMLElement, title: string) =>
    within(root)
        .getAllByRole('link', {name: title})
        .map(a => a.closest<HTMLElement>('[data-slot=card]'))
        .find((el): el is HTMLElement => el !== null)!

const cardReading = (root: HTMLElement, title: string): [value: string, change: string | null] => {
    const card = cardByTitle(root, title)
    return [
        card.querySelector('[data-slot=chart-card-value]')!.textContent!,
        card.querySelector('[data-slot=chart-card-change]')?.textContent ?? null,
    ]
}

export const AllGroups: StoryObj = overviewStory(
    FULL_HISTORY,
    {},
    async ({canvas, canvasElement}) => {
        expect(canvas.getAllByRole('heading', {level: 2}).map(h => h.textContent)).toEqual(GROUPS)
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        expect(cards).toHaveLength(CHARTS.length)
        for (const def of CHARTS) {
            expect(cardByTitle(canvasElement, def.title).querySelector('a')?.getAttribute('href')).toBe(`/charts/${def.slug}`)
        }

        const sidebar = canvasElement.querySelector<HTMLElement>('nav[aria-label="Charts"]')!
        expect(sidebar.checkVisibility()).toBe(matchMedia('(min-width: 1024px)').matches)
        expect(within(sidebar).queryAllByRole('link', {current: 'page'})).toEqual([])

        expect(cardReading(canvasElement, 'Blocks Produced')).toEqual(['8,400', '+5.00%'])
        expect(cardReading(canvasElement, 'Average Block Time')).toEqual(['10.00s', '−20.00%'])
        expect(cardReading(canvasElement, 'Difficulty')).toEqual(['5B', '+25.00%'])
        expect(cardReading(canvasElement, 'Block Rewards')).toEqual(['134.4K NUMN', '+5.00%'])
        expect(cardReading(canvasElement, 'Miner Income')).toEqual(['135K NUMN', '+5.14%'])
        expect(cardReading(canvasElement, 'EVM Base Fee')).toEqual(['360 gwei', '−10.00%'])
        expect(cardReading(canvasElement, 'Fee Multiplier')).toEqual(['1,000', '+25.00%'])
        expect(cardReading(canvasElement, 'Block Fullness')).toEqual(['2.46%', '+0.38 pp'])
        expect(cardReading(canvasElement, 'EVM Gas Used')).toEqual(['1.8M', '+20.00%'])
        expect(cardReading(canvasElement, 'Calls by Pallet')).toEqual(['1,200', '+20.00%'])
        expect(cardReading(canvasElement, 'Fee Split')).toEqual(['25 NUMN', '+25.00%'])
        expect(cardReading(canvasElement, 'Contract Calls')).toEqual(['450', '+25.00%'])
        expect(cardReading(canvasElement, 'Contracts Deployed')).toEqual(['5', '+25.00%'])
        expect(cardReading(canvasElement, 'Active Accounts')).toEqual(['150', '+25.00%'])
        expect(cardReading(canvasElement, 'New Accounts')).toEqual(['15', '+25.00%'])
        expect(cardReading(canvasElement, 'Net Issuance')).toEqual(['+130K NUMN', '0.00%'])
        expect(cardReading(canvasElement, 'Supply Composition')).toEqual(['594.42M NUMN', '+0.02%'])
        expect(cardReading(canvasElement, 'Locked Share')).toEqual(['21.02%', '−0.03 pp'])
        expect(cardReading(canvasElement, 'Treasury Pot')).toEqual(['500M NUMN', '+25.00%'])

        await waitFor(() => expectLegibleAxes(canvasElement))
        const cats = categoriesIn(canvasElement)
        expect(cats).toHaveLength(CHARTS.length)
        for (const c of cats) {
            expect(c).toHaveLength(30)
            expect(c[0]).toBe('11-04')
            expect(c[c.length - 1]).toBe('12-03')
        }
        expectFits(canvasElement, ...cards)

        const blocksCard = cardByTitle(canvasElement, 'Blocks Produced')
        const minerIncomeCard = cardByTitle(canvasElement, 'Miner Income')
        const difficultyCard = cardByTitle(canvasElement, 'Difficulty')
        const callsCard = cardByTitle(canvasElement, 'Calls by Pallet')
        const netIssuanceCard = cardByTitle(canvasElement, 'Net Issuance')
        const contractsCard = cardByTitle(canvasElement, 'Contracts Deployed')

        expect(lastTooltipLines(blocksCard)[0]).toEqual(['2026-12-03 (UTC)', 'Blocks42'])
        expect(lastTooltipLines(minerIncomeCard)[0]).toEqual([
            '2026-12-03 (UTC)Miner Income700 NUMNBlock Production Rewards672 NUMN (96.00%)Fees28 NUMN (4.00%)',
        ])
        expect(lastTooltipLines(difficultyCard)[0]).toEqual(['2026-12-03 (UTC)', 'Average5,100,000,000', 'High5,400,000,000', 'Low4,800,000,000'])
        expect(lastTooltipLines(callsCard)[0][0]).toContain('2026-12-03 (UTC)Total Calls40Balances30 (75.00%)EVM10 (25.00%)')
        expect(lastTooltipLines(netIssuanceCard)[0]).toEqual(['2026-12-03 (UTC)', 'Net Increase +1,000 NUMN', 'Block Production Rewards 672 NUMN'])
        expect(netIssuanceCard.querySelector('[data-chart-tip] .text-good')).toHaveTextContent('+1,000 NUMN')
        expect(lastTooltipLines(contractsCard)[0]).toEqual(['2026-12-03 (UTC)', 'New Contracts 1', 'Total Contracts 86'])

        for (const card of cards) {
            expectTooltipsInView(card)
        }
    },
    FULL_PALLET_DAYS
)

export const SingleGroup: StoryObj = overviewStory(FULL_HISTORY, {tab: 'network'}, async ({canvas, canvasElement}) => {
    const networkCharts = CHARTS.filter(c => c.group === 'Network')
    expect(canvas.queryAllByRole('heading', {level: 2})).toEqual([])
    const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expect(cards).toHaveLength(networkCharts.length)
    for (const def of networkCharts) {
        expect(cardByTitle(canvasElement, def.title).querySelector('a')?.getAttribute('href')).toBe(`/charts/${def.slug}`)
    }
    await waitFor(() => expectLegibleAxes(canvasElement))
    expectFits(...cards)
})

const ONE_COMPLETED = buildDays(2, (back, id) => (back === 0 ? pacedDay(id, 15, 10_000) : pacedDay(id, 4_200, 10_000)))

export const OneCompletedDay: StoryObj = overviewStory(ONE_COMPLETED, {tab: 'network'}, async context => {
    expect(cardReading(context.canvasElement, 'Blocks Produced')).toEqual(['4,200', '—'])
    expect(cardReading(context.canvasElement, 'Average Block Time')).toEqual(['10.00s', '—'])
    await waitFor(() => expectLegibleAxes(context.canvasElement))
    for (const c of categoriesIn(context.canvasElement)) expect(c).toEqual(['12-02', '12-03'])
    const cards = [...context.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expectFits(context.canvasElement, ...cards)
    for (const card of cards) expectTooltipsInView(card)
})

const SINGLE_BLOCK_YESTERDAY = FULL_HISTORY.slice(-4).map((d, i) => (i === 2 ? {...d, ...pacedDay(d.id, 1, 0), difficultySum: d.difficultyClose} : d))

export const SingleBlockYesterday: StoryObj = overviewStory(SINGLE_BLOCK_YESTERDAY, {tab: 'network'}, async ({canvasElement}) => {
    const blockTimeCard = cardByTitle(canvasElement, 'Average Block Time')
    expect(cardReading(canvasElement, 'Average Block Time')).toEqual(['—', '—'])
    expect(within(blockTimeCard).getByText('Yesterday')).toBeVisible()
    expect(cardReading(canvasElement, 'Blocks Produced')).toEqual(['1', '−99.98%'])
    await waitFor(() => expectLegibleAxes(canvasElement))
    const plotted = seriesDataOf(blockTimeCard)
    expect(plotted).toHaveLength(4)
    expect(plotted[2]).toBeNull()
    expect(plotted[3]).toBe(11)
    expect(plotted[0]).toBeGreaterThan(9)
    expect(plotted[1]).toBeGreaterThan(9)
    const yTicks = axisTexts(blockTimeCard)[0].find(labels => labels.length > 0 && labels.every(t => /^\d/.test(t) && !t.includes('-')))
    expect(yTicks).toBeDefined()
    expect(yTicks!.every(t => Number(t) >= 9)).toBe(true)
    expect(hoverCategory(blockTimeCard, 2)).toEqual(['2026-12-02 (UTC)', 'Seconds—'])
    expect(hoverCategory(blockTimeCard, 3)).toEqual(['2026-12-03 (UTC)', 'Seconds11.00s'])
    expectFits(...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]'))
})

const DEFLATION_SUPPLY = buildDays(5, back => {
    const issuanceTotal = numn(back === 4 ? 586_600_000 : back === 3 ? 586_700_000 : back === 2 ? 586_800_000 : back === 1 ? 586_750_000 : 586_760_000)
    return {
        issuanceTotal,
        issuanceInactive: numn(550_000_000),
        issuanceTransferable: numn(580_000_000),
        treasuryPot: numn(500_000_000 + (4 - back) * 100_000),
        rewards: numn(back === 0 ? 10_000 : 100_000),
    }
})

export const DeflationNetIssuance: StoryObj = overviewStory(DEFLATION_SUPPLY, {tab: 'supply'}, async ({canvasElement}) => {
    expect(cardReading(canvasElement, 'Net Issuance')).toEqual(['−50K NUMN', '−150.00%'])
    await waitFor(() => expectLegibleAxes(canvasElement))
    const netCard = cardByTitle(canvasElement, 'Net Issuance')
    expect(filledSpans(netCard, tint(RED, 0.65))[0]).toHaveLength(1)
    expect(filledSpans(netCard, tint(GREEN, 0.55))[0]).toHaveLength(4)
    expect(hoverCategory(netCard, 3)).toEqual(['2026-12-02 (UTC)', 'Net Increase −50K NUMN', 'Block Production Rewards 100K NUMN'])
    expect(netCard.querySelector('[data-chart-tip] .text-destructive')).toHaveTextContent('−50K NUMN')
    expect(netCard.querySelector('[data-chart-tip] .text-good')).toBeNull()
    expect(lastTooltipLines(netCard)[0]).toEqual(['2026-12-03 (UTC)', 'Net Increase +10K NUMN', 'Block Production Rewards 10K NUMN'])
    expect(netCard.querySelector('[data-chart-tip] .text-good')).toHaveTextContent('+10K NUMN')
    expect(netCard.querySelector('[data-chart-tip] .text-destructive')).toBeNull()
    expectTooltipsInView(netCard)
    expectFits(...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]'))
})

const ONLY_HEAD = buildDays(1, (_back, id) => pacedDay(id, 42, 10_000))

export const InProgressOnly: StoryObj = overviewStory(ONLY_HEAD, {tab: 'network'}, async context => {
    const {canvas, canvasElement} = context
    const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expect(cards).toHaveLength(CHARTS.filter(c => c.group === 'Network').length)
    for (const card of cards) {
        expect(card.querySelector('[data-slot=chart-card-value]')!.textContent).toBe('—')
        expect(card.querySelector('[data-slot=chart-card-change]')).toBeNull()
    }
    expect(canvas.queryByText('No Data')).toBeNull()
    await waitFor(() => expectLegibleAxes(canvasElement))
    for (const c of categoriesIn(canvasElement)) expect(c).toEqual(['12-03'])
    await lonePointsPainted(context)
    expectFits(canvasElement, ...cards)
    for (const card of cards) expectTooltipsInView(card)
})

// covers lone-point area, signed overlay, percent line, and dual-axis ThumbCharts outside the Network tab
const ONLY_HEAD_SUPPLY = ONLY_HEAD.map(d => ({
    ...d,
    issuanceTotal: numn(600_000_000),
    issuanceTransferable: numn(400_000_000),
    issuanceInactive: numn(200_000_000),
}))

export const InProgressOnlySupply: StoryObj = overviewStory(ONLY_HEAD_SUPPLY, {tab: 'supply'}, async context => {
    await waitFor(() => expectLegibleAxes(context.canvasElement))
    for (const c of categoriesIn(context.canvasElement)) expect(c).toEqual(['12-03'])
    await lonePointsPainted(context)
    const cards = [...context.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expectFits(context.canvasElement, ...cards)
    for (const card of cards) expectTooltipsInView(card)
})

export const InProgressOnlyContracts: StoryObj = overviewStory(ONLY_HEAD, {tab: 'contracts'}, async context => {
    await waitFor(() => expectLegibleAxes(context.canvasElement))
    for (const c of categoriesIn(context.canvasElement)) expect(c).toEqual(['12-03'])
    await lonePointsPainted(context)
    const cards = [...context.canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expectFits(context.canvasElement, ...cards)
    for (const card of cards) expectTooltipsInView(card)
})

export const Empty: StoryObj = overviewStory([], {}, async ({canvas, canvasElement}) => {
    const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expect(cards).toHaveLength(CHARTS.length)
    expect(canvas.getAllByText('No Data')).toHaveLength(CHARTS.length)
    for (const card of cards) {
        expect(card.querySelector('[data-slot=chart-card-value]')!.textContent).toBe('—')
    }
    expectFits(...cards)
})

// pairs a wrapping multi-line KPI header (Total Issuance) with a 1-line header (Net Issuance),
// exercises scientific fmtTick + wrapped ThumbChart tooltips past 1e28, and verifies near-flat Treasury ticks
const HUGE_ISSUANCE = 10n ** 58n
const EXTREME_SUPPLY = buildDays(5, back => {
    const treasury = numn(550_000_000 + (4 - back))
    return {
        issuanceTotal: String(HUGE_ISSUANCE),
        issuanceInactive: treasury,
        issuanceTransferable: String(HUGE_ISSUANCE - 10n ** 57n),
        treasuryPot: treasury,
        rewards: numn(100_000),
    }
})

export const CardAlignmentAndExtremes: StoryObj = overviewStory(EXTREME_SUPPLY, {tab: 'supply'}, async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
    expectFits(...cards)

    const issuanceCard = cardByTitle(canvasElement, 'Total Issuance')
    const netCard = cardByTitle(canvasElement, 'Net Issuance')
    const supplyCompCard = cardByTitle(canvasElement, 'Supply Composition')
    const treasuryCard = cardByTitle(canvasElement, 'Treasury Pot')

    if (Math.abs(issuanceCard.getBoundingClientRect().top - netCard.getBoundingClientRect().top) <= 1) {
        const issuanceChart = issuanceCard.querySelector<HTMLElement>('[_echarts_instance_]')!.getBoundingClientRect()
        const netChart = netCard.querySelector<HTMLElement>('[_echarts_instance_]')!.getBoundingClientRect()
        expect(Math.abs(issuanceChart.top - netChart.top)).toBeLessThanOrEqual(1)
        expect(Math.abs(issuanceChart.bottom - netChart.bottom)).toBeLessThanOrEqual(1)
    }

    const treasuryTicks = axisTexts(treasuryCard)[0].find(labels => labels.length > 0 && labels.every(t => !t.includes('-')))
    expect(treasuryTicks).toBeDefined()
    expect(treasuryTicks).toContain('0')
    expect(treasuryTicks!.every(t => t.length <= 6)).toBe(true)

    for (const card of [issuanceCard, netCard, supplyCompCard, treasuryCard]) {
        expectTooltipsInView(card)
    }
})
