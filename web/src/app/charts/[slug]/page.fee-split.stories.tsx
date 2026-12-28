import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {chartBySlug, chartCsv, chartView, shiftDay} from '@/lib/charts'
import {chainInfo, GENESIS_HASH, HEAD, headUnder, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, columnTexts, expectDotsBetweenFacts, expectFits, expectLegibleAxes, expectPagersFit, lastTooltipLines, legendsIn, tooltipsInView} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {chart, checked, dailyMock, expectLegendToggle, FIRST, NONE, type Day, type Play} from './page.stories.helpers'

export default {title: 'Pages/Charts/Fee Split', ...pageMeta(ChartPage)}

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T00:12:00.000Z`
const TEMPLATE = DAILY[0]

function makeDay(id: string, overrides: Partial<Day> = {}): Day {
    return {
        ...TEMPLATE,
        id,
        date: `${id}T00:00:00.000Z`,
        tsFirst: `${id}T00:00:05.000Z`,
        tsLast: `${id}T23:59:55.000Z`,
        ...overrides,
    }
}

function buildDays(count: number, make: (back: number, id: string) => Partial<Day> | null): Day[] {
    const out: Day[] = []
    for (let back = count - 1; back >= 0; back--) {
        const id = shiftDay(HEAD_DAY, -back)
        const patch = make(back, id)
        if (patch !== null) out.push(makeDay(id, patch))
    }
    return out
}

function feeDay(feeTreasury: string, feeMiner: string, tip: string, substrateFees: string, evmFees: string): Partial<Day> {
    const fees = String(BigInt(feeTreasury) + BigInt(feeMiner) + BigInt(tip))
    const minerFees = String(BigInt(feeMiner) + BigInt(tip))
    return {fees, minerFees, feeTreasury, feeMiner, tip, substrateFees, evmFees}
}

function feeSplitStory(days: Day[], play?: Play, searchParams: Record<string, string> = {}): StoryObj {
    return {
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number}}) =>
                    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: HEAD_AT, specVersion: 10000}],
                ...dailyMock(days),
            },
            {params: {slug: 'fee-split'}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

function indicatorRows(root: HTMLElement): string[][] {
    const box = root.querySelector<HTMLElement>('[data-slot=key-indicators]')
    if (!box) return []
    return [...box.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(tr =>
        [...tr.cells].flatMap(td => {
            const first = td.querySelector('div > div:first-child')
            const last = td.querySelector('div > div:last-child')
            return first && last ? [first.textContent!, last.textContent!] : [td.textContent!]
        })
    )
}

function breakdownLinks(root: HTMLElement) {
    return within(within(root).getByRole('navigation', {name: 'Breakdown'}))
        .getAllByRole('link')
        .map(a => [a.textContent!, a.getAttribute('href'), a.getAttribute('aria-current')])
}

export const Empty = checked(chart('fee-split', NONE), ({canvas, canvasElement}) => {
    expect(breakdownLinks(canvasElement)).toEqual([
        ['By Recipient', '/charts/fee-split', 'page'],
        ['By Source', '/charts/fee-split?by=source', null],
    ])
    expect(canvasElement.querySelector('[data-slot=dot-row]')).toBeNull()
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
})

export const OneDay = checked(chart('fee-split', FIRST), async ({canvasElement}) => {
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(legendsIn(canvasElement)[0]).toEqual(['To Treasury', 'To Miner', 'Tips'])
})

export const ManyDays = checked(chart('fee-split', DAILY), async context => {
    const {canvas, canvasElement} = context
    expect(breakdownLinks(canvasElement)).toEqual([
        ['By Recipient', '/charts/fee-split', 'page'],
        ['By Source', '/charts/fee-split?by=source', null],
    ])
    expect(canvasElement.querySelector('[data-slot=chart-kpis]')).toBeNull()
    expect(indicatorRows(canvasElement).map(r => r[0])).toEqual(['Yesterday', '30d', '90d', '365d'])
    expect(legendsIn(canvasElement)[0]).toEqual(['To Treasury', 'To Miner', 'Tips'])
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/fee-split/csv')
    expectPagersFit(canvasElement)
    await tooltipsInView(context)
})

// 730 completed UTC days plus a partial head day excluded from Key Indicators;
// yesterday includes a fractional tip (50.125 NUMN) to exercise both exact cells and truncated '≈' Tip cells
const full730 = buildDays(731, back => {
    if (back === 0) return feeDay(numn(999_999), numn(999_999), numn(999_999), numn(2_000_000), numn(999_997))
    if (back === 1) return feeDay(numn(160), numn(40), '50125000000000000000', numn(150), '100125000000000000000')
    if (back === 2) return feeDay(numn(80), numn(20), numn(100), numn(120), numn(80))
    if (back >= 91 && back <= 180) return feeDay(numn(160), numn(40), numn(20), numn(180), numn(40))
    return feeDay(numn(80), numn(20), numn(10), numn(80), numn(30))
})

export const KeyIndicatorsByRecipient = feeSplitStory(full730, async ({canvasElement, userEvent}) => {
    expect(indicatorRows(canvasElement)).toEqual([
        ['Yesterday', '≈250.12 NUMN', '+25.06%', '160 NUMN', '+100.00%', '63.96%', '40 NUMN', '+100.00%', '15.99%', '≈50.12 NUMN', '−49.87%', '20.03%'],
        ['30d', '≈3,530.12 NUMN', '+6.97%', '2,480 NUMN', '+3.33%', '70.25%', '620 NUMN', '+3.33%', '17.56%', '≈430.12 NUMN', '+43.37%', '12.18%'],
        ['90d', '≈10.13K NUMN', '−48.83%', '7,280 NUMN', '−49.44%', '71.86%', '1,820 NUMN', '−49.44%', '17.96%', '≈1,030.12 NUMN', '−42.77%', '10.16%'],
        ['365d', '≈50.28K NUMN', '+25.23%', '36.48K NUMN', '+24.93%', '72.55%', '9,120 NUMN', '+24.93%', '18.13%', '≈4,680.12 NUMN', '+28.22%', '9.30%'],
    ])

    const ki = canvasElement.querySelector<HTMLElement>('[data-slot=key-indicators]')!
    const yesterdayCells = ki.querySelectorAll<HTMLTableRowElement>('tbody tr')[0].cells
    const approxTrigger = yesterdayCells[1].querySelector<HTMLElement>('[data-slot=tooltip-trigger]')!
    expect(approxTrigger).not.toBeNull()
    expect(approxTrigger.textContent).toBe('≈250.12 NUMN')
    expect(yesterdayCells[2].querySelector('[data-slot=tooltip-trigger]')).toBeNull()
    approxTrigger.scrollIntoView({block: 'center', inline: 'center'})
    await userEvent.hover(approxTrigger)
    await expect(await screen.findByRole('tooltip')).toHaveTextContent('250.125 NUMN')
    await userEvent.unhover(approxTrigger)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
})

// covers full precision, sub-0.01% tip sliver truncated without rounding, zero-tip day, and zero-fee day
const precisionDays = buildDays(5, back => {
    if (back === 0) return feeDay(numn(800), numn(200), '10000000000000000', numn(700), '300010000000000000000')
    if (back === 1) return feeDay(numn(80), numn(20), '0', numn(60), numn(40))
    if (back === 2) return feeDay(numn(40), numn(10), numn(50), numn(50), numn(50))
    if (back === 3) return feeDay('0', '0', '0', '0', '0')
    return feeDay(numn(80), numn(20), '0', numn(100), '0')
})

export const RecipientTableAndCsvPrecision = feeSplitStory(precisionDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    await expectLegendToggle(canvasElement, 'Tips')
    expect(lastTooltipLines(canvasElement)[0][0]).toBe(
        `${HEAD_DAY} (UTC)Total Fees1,000.01 NUMNTo Treasury800 NUMN (79.99%)To Miner200 NUMN (19.99%)Tips0.01 NUMN (<0.01%)`
    )
    await tooltipsInView(context)

    const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
    expect(columnTexts(dataTable, 'Date (UTC)')).toEqual([
        HEAD_DAY,
        shiftDay(HEAD_DAY, -1),
        shiftDay(HEAD_DAY, -2),
        shiftDay(HEAD_DAY, -3),
        shiftDay(HEAD_DAY, -4),
    ])
    expect(columnTexts(dataTable, 'Total Fees (NUMN)')).toEqual(['1,000.01', '100', '100', '0', '100'])
    expect(columnTexts(dataTable, 'To Treasury (%)')).toEqual([
        '800 (79.99%)',
        '80 (80.00%)',
        '40 (40.00%)',
        '0 (—)',
        '80 (80.00%)',
    ])
    expect(columnTexts(dataTable, 'To Miner (%)')).toEqual([
        '200 (19.99%)',
        '20 (20.00%)',
        '10 (10.00%)',
        '0 (—)',
        '20 (20.00%)',
    ])
    expect(columnTexts(dataTable, 'Tips (%)')).toEqual([
        '0.01 (<0.01%)',
        '0 (0.00%)',
        '50 (50.00%)',
        '0 (—)',
        '0 (0.00%)',
    ])
    expect(columnTexts(dataTable, 'Change')).toEqual(['+900.01%', '0.00%', '—', '−100.00%', '—'])

    const {def} = chartView(chartBySlug('fee-split')!)
    const csv = chartCsv(def, [...precisionDays].reverse(), [], 18, 'NUMN')
    expect(csv).toBe(
        [
            'Date (UTC),Total Fees (NUMN),To Treasury (NUMN),To Treasury (%),To Miner (NUMN),To Miner (%),Tips (NUMN),Tips (%),Change',
            `${HEAD_DAY},1000.01,800,79.99%,200,19.99%,0.01,<0.01%,+900.01%`,
            `${shiftDay(HEAD_DAY, -1)},100,80,80.00%,20,20.00%,0,0.00%,0.00%`,
            `${shiftDay(HEAD_DAY, -2)},100,40,40.00%,10,10.00%,50,50.00%,`,
            `${shiftDay(HEAD_DAY, -3)},0,0,,0,,0,,-100.00%`,
            `${shiftDay(HEAD_DAY, -4)},100,80,80.00%,20,20.00%,0,0.00%,`,
        ].join('\r\n') + '\r\n'
    )
})

// weekly source breakdown with non-default range and granularity to verify URL propagation across every control
const sourceWeekDays = [
    makeDay('2026-11-23', feeDay(numn(160), numn(40), '0', numn(150), numn(50))),
    makeDay('2026-11-24', feeDay(numn(240), numn(60), '0', numn(200), numn(100))),
    makeDay('2026-11-30', feeDay(numn(640), numn(160), numn(200), numn(600), numn(400))),
]

export const BySourceWeeklyAndLinks = feeSplitStory(
    sourceWeekDays,
    async context => {
        const {canvas, canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(breakdownLinks(canvasElement)).toEqual([
            ['By Recipient', '/charts/fee-split?r=90&g=week', null],
            ['By Source', '/charts/fee-split?r=90&g=week&by=source', 'page'],
        ])
        expect(legendsIn(canvasElement)[0]).toEqual(['Substrate', 'EVM'])
        expect(categoriesIn(canvasElement)[0]).toEqual(['2026-Week48', '2026-Week49'])

        const ki = canvasElement.querySelector<HTMLElement>('[data-slot=key-indicators]')!
        expect([...ki.querySelectorAll('thead th')].map(th => th.textContent!.trim())).toEqual([
            'Time',
            'Total Fees/Change',
            'Substrate/Change',
            'Percentage',
            'EVM/Change',
            'Percentage',
        ])
        expect(within(ki).getByLabelText('Total Fees includes fees and tips paid by Substrate extrinsics and EVM transactions.')).toBeVisible()
        expect(indicatorRows(canvasElement)).toEqual([
            ['Yesterday', '1,000 NUMN', '—', '600 NUMN', '—', '60.00%', '400 NUMN', '—', '40.00%'],
            ['30d', '1,500 NUMN', '—', '950 NUMN', '—', '63.33%', '550 NUMN', '—', '36.66%'],
            ['90d', '1,500 NUMN', '—', '950 NUMN', '—', '63.33%', '550 NUMN', '—', '36.66%'],
            ['365d', '1,500 NUMN', '—', '950 NUMN', '—', '63.33%', '550 NUMN', '—', '36.66%'],
        ])

        // granularity, range, custom date form, CSV, and pager all preserve by=source
        const granLinks = within(canvas.getByRole('navigation', {name: 'Granularity'})).getAllByRole('link')
        expect(granLinks.map(a => a.getAttribute('href'))).toEqual([
            '/charts/fee-split?r=90&by=source',
            '/charts/fee-split?r=90&g=week&by=source',
            '/charts/fee-split?r=90&g=month&by=source',
        ])
        const rangeLinks = within(canvas.getByRole('navigation', {name: 'Range'})).getAllByRole('link')
        expect(rangeLinks.map(a => a.getAttribute('href'))).toEqual([
            '/charts/fee-split?r=30&g=week&by=source',
            '/charts/fee-split?r=90&g=week&by=source',
            '/charts/fee-split?g=week&by=source',
            '/charts/fee-split?r=all&g=week&by=source',
        ])
        const hiddenInputs = [...canvasElement.querySelectorAll<HTMLInputElement>('form input[type=hidden]')].map(i => [i.name, i.value])
        expect(hiddenInputs).toEqual([
            ['g', 'week'],
            ['by', 'source'],
            ['after', ''],
            ['before', ''],
        ])

        const csvLink = canvas.getByRole('link', {name: 'Download CSV File'})
        expect(csvLink.getAttribute('href')).toBe('/api/charts/fee-split/csv?r=90&g=week&by=source')
        expect(csvLink.getAttribute('download')).toBe('fee-split-source-week.csv')

        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'}).getAttribute('href')).toBe('/charts/fee-split?r=90&g=week&by=source&page=1&size=20')

        const dataTable = [...canvasElement.querySelectorAll<HTMLElement>('table')].at(-1)!
        expect(columnTexts(dataTable, 'Date (UTC)')).toEqual(['2026-11-30~2026-12-06', '2026-11-23~2026-11-29'])
        expect(columnTexts(dataTable, 'Total Fees (NUMN)')).toEqual(['1,000', '500'])
        expect(columnTexts(dataTable, 'Substrate (%)')).toEqual(['600 (60.00%)', '350 (70.00%)'])
        expect(columnTexts(dataTable, 'EVM (%)')).toEqual(['400 (40.00%)', '150 (30.00%)'])
        expect(columnTexts(dataTable, 'Change')).toEqual(['+100.00%', '—'])
        expect(lastTooltipLines(canvasElement)[0][0]).toBe('2026-Week49(2026-11-30~2026-12-06 UTC)Total Fees1,000 NUMNSubstrate600 NUMN (60.00%)EVM400 NUMN (40.00%)')
        await tooltipsInView(context)

        const {def} = chartView(chartBySlug('fee-split')!, 'source')
        const csv = chartCsv(def, sourceWeekDays, [], 18, 'NUMN', 'week')
        expect(csv).toBe(
            [
                'Date (UTC),Total Fees (NUMN),Substrate (NUMN),Substrate (%),EVM (NUMN),EVM (%),Change',
                '2026-11-30~2026-12-06,1000,600,60.00%,400,40.00%,+100.00%',
                '2026-11-23~2026-11-29,500,350,70.00%,150,30.00%,',
            ].join('\r\n') + '\r\n'
        )
    },
    {by: 'source', g: 'week', r: '90'}
)

const onlyHeadDay = buildDays(1, () => feeDay(numn(8), numn(2), '0', numn(7), numn(3)))

export const InProgressOnly = feeSplitStory(onlyHeadDay, ({canvasElement}) => {
    expect(canvasElement.querySelector('[data-slot=dot-row]')).toBeNull()
    expect(canvasElement.querySelector('[data-slot=key-indicators]')).toBeNull()
    expect(columnTexts(canvasElement, 'Date (UTC)')).toEqual([HEAD_DAY])
})

// verifies the cross-link strip reads yesterday's completed close and ignores the in-progress head day
const closingPriceDays = buildDays(3, back => {
    if (back === 0) return {...feeDay(numn(8), numn(2), '0', numn(7), numn(3)), baseFeeClose: '99999000000000', feeMultiplierClose: '99999000000000000000000'}
    if (back === 1) return {...feeDay(numn(80), numn(20), '0', numn(60), numn(40)), baseFeeClose: '875506000000', feeMultiplierClose: '999968755192927531'}
    return {...feeDay(numn(80), numn(20), '0', numn(60), numn(40)), baseFeeClose: '500000000000', feeMultiplierClose: '100000000000000000'}
})

export const ClosingFeePrices = feeSplitStory(closingPriceDays, ({canvasElement}) => {
    const strip = canvasElement.querySelector<HTMLElement>('[data-slot=dot-row]')!
    expect(strip).not.toBeNull()
    expect(within(strip).getByText("Yesterday's closing")).toBeVisible()
    const links = within(strip).getAllByRole('link')
    expect(links.map(a => [a.getAttribute('href'), a.textContent])).toEqual([
        ['/charts/base-fee', 'EVM Base Fee≈875.5 gwei'],
        ['/charts/fee-multiplier', 'Fee Multiplier≈0.99'],
    ])
    expectFits(strip)
    expectDotsBetweenFacts(canvasElement)
})

export const RangeIndependent = feeSplitStory(
    precisionDays,
    ({canvas, canvasElement}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
        expect(indicatorRows(canvasElement)[0]).toEqual(['Yesterday', '100 NUMN', '0.00%', '80 NUMN', '+100.00%', '80.00%', '20 NUMN', '+100.00%', '20.00%', '0 NUMN', '−100.00%', '0.00%'])
    },
    {after: '2025-01-01', before: '2025-01-05'}
)

export const UnknownViewFallsBack = feeSplitStory(
    precisionDays,
    async ({canvas, canvasElement}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(breakdownLinks(canvasElement)).toEqual([
            ['By Recipient', '/charts/fee-split', 'page'],
            ['By Source', '/charts/fee-split?by=source', null],
        ])
        expect(legendsIn(canvasElement)[0]).toEqual(['To Treasury', 'To Miner', 'Tips'])
        expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe('/api/charts/fee-split/csv')
    },
    {by: 'bogus'}
)

const allZeroFeeDays = buildDays(6, () => feeDay('0', '0', '0', '0', '0'))

export const AllZeroDays = feeSplitStory(allZeroFeeDays, async context => {
    const {canvasElement} = context
    await waitFor(() => expectLegibleAxes(canvasElement))
    expect(indicatorRows(canvasElement)[0]).toEqual(['Yesterday', '0 NUMN', '—', '0 NUMN', '—', '—', '0 NUMN', '—', '—', '0 NUMN', '—', '—'])
    await tooltipsInView(context)
})

const oneDaySource = [makeDay(HEAD_DAY, feeDay(numn(80), numn(20), '0', numn(60), numn(40)))]

export const OneDayBySource = feeSplitStory(
    oneDaySource,
    async context => {
        const {canvasElement} = context
        await waitFor(() => expectLegibleAxes(canvasElement))
        expect(legendsIn(canvasElement)[0]).toEqual(['Substrate', 'EVM'])
        expect(lastTooltipLines(canvasElement)[0][0]).toBe(`${HEAD_DAY} (UTC)Total Fees100 NUMNSubstrate60 NUMN (60.00%)EVM40 NUMN (40.00%)`)
        await tooltipsInView(context)
    },
    {by: 'source'}
)

const acrossUpgrade = [
    makeDay('2026-12-01', feeDay(numn(8), numn(2), '0', numn(10), '0')),
    makeDay('2026-12-02', {...feeDay('0', numn(2), '0', numn(10), '0'), feeValidatorPot: numn(8), fees: numn(10)}),
]

export const FeeRecipientsAcrossUpgrade: StoryObj = {
    ...pageStory(
        {...headUnder(10400), chainInfos: [{...chainInfo, totalBondedEscrow: '0', burnUntil: 4_799_997}], ...dailyMock(acrossUpgrade)},
        {params: {slug: 'fee-split'}, searchParams: {r: 'all'}}
    ),
    play: async context => {
        const {canvas, canvasElement} = context
        const card = (label: string) => canvas.getAllByText(label)[0].closest<HTMLElement>('[data-slot=card]')
        expect(canvasElement.querySelector('[data-slot=key-indicators] + div')).toContainElement(card('Validator pot'))
        expect(card('Validator pot')).toHaveTextContent('8 NUMN')
        expect(card('Validator pot')).toHaveTextContent('40.00%')
        expect(card('Treasury')).toHaveTextContent('8 NUMN')
        expect(card('Miner')).toHaveTextContent('4 NUMN')
        expect(canvas.getByText('Total fees').parentElement).toHaveTextContent('20 NUMN')
        expect(canvas.getByText('Runtime 10400')).toBeVisible()
        expectFits(canvasElement)
        await cardsFit(context)
    },
}
