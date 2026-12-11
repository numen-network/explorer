import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import ChartRange, {chartWindow} from '@/components/ChartRange'
import {Card} from '@/components/ui/card'
import {shiftDay} from '@/lib/charts'
import {GENESIS_HASH, HEAD, numn} from '../../../../../mock/fixtures.js'
import {DAILY} from '../../../../../mock/fixtures/home.js'
import {cardsFit, categoriesIn, expectFits, expectLegibleAxes} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import ChartPage from './page'
import {dailyMock, type Day, type Play} from './page.stories.helpers'

const meta = {
    title: 'Pages/Charts/Range',
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const HEAD_DAY = '2026-12-03'
const HEAD_AT = `${HEAD_DAY}T23:59:50.000Z`
const HEAD_ROW = {height: HEAD, timestamp: HEAD_AT, specVersion: 10000}
const TEMPLATE = DAILY[0]
const FROM = '2026-10-01'
const TO = '2026-10-20'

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

// 400 deterministic UTC days ending on HEAD_DAY so 30D, 90D, 365D and ALL
// slice distinct windows independent of wall-clock time
const FOUR_HUNDRED_DAYS: Day[] = Array.from({length: 400}, (_, i) => {
    const id = shiftDay(HEAD_DAY, -(399 - i))
    return makeDay(id, {
        transfers: 100 + (i % 40) * 5,
        treasuryPot: numn(500_000_000 + i * 100_000),
    })
})

const rangeHref = (slug: string) => (r: string | null) => (r ? `/charts/${slug}?r=${r}` : `/charts/${slug}`)

function rangePageStory(
    slug: string,
    days: Day[],
    searchParams: Record<string, string> = {},
    play?: Play,
    head: {height: number; timestamp: string | null; specVersion: number} = HEAD_ROW
): StoryObj {
    return {
        ...pageMeta(ChartPage),
        ...pageStory(
            {
                blocks: ({where}: {where?: {height_eq?: number; timestamp_in?: string[]}} = {}) => {
                    if (where?.timestamp_in != null) return []
                    return where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH, timestamp: null, specVersion: 10000}] : [head]
                },
                ...dailyMock(days),
            },
            {params: {slug}, searchParams}
        ),
        play: async context => {
            await play?.(context)
            expectFits(context.canvasElement)
            await cardsFit(context)
        },
    }
}

const PRESET_CASES: {label: string; sp: Record<string, string>; active: string; since: string}[] = [
    {label: '30D', sp: {r: '30'}, active: '30D', since: '2026-11-03'},
    {label: '90D', sp: {r: '90'}, active: '90D', since: '2026-09-04'},
    {label: '365D (default)', sp: {}, active: '365D', since: '2025-12-03'},
    {label: 'ALL', sp: {r: 'all'}, active: 'ALL', since: ''},
    {label: 'unknown r fallback', sp: {r: '7'}, active: '365D', since: '2025-12-03'},
]

const TRANSFER_PRESET_HREFS = ['/charts/transfers?r=30', '/charts/transfers?r=90', '/charts/transfers', '/charts/transfers?r=all']

export const PresetRanges: Story = {
    render: () => (
        <Card size="flush" className="px-5 py-4 max-sm:px-4">
            <div className="divide-y">
                {PRESET_CASES.map(({label, sp}) => (
                    <div key={label} data-case={label} className="grid grid-cols-1 items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 md:grid-cols-[180px_minmax(0,1fr)]">
                        <span className="text-xs text-muted-foreground">{label}</span>
                        <div className="min-w-0">
                            <ChartRange win={chartWindow(sp, HEAD_ROW)} head={HEAD_ROW} action="/charts/transfers" href={rangeHref('transfers')} />
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    ),
    play: async ({canvasElement}) => {
        for (const {label, sp, active, since} of PRESET_CASES) {
            const win = chartWindow(sp, HEAD_ROW)
            expect(win.since).toBe(since)
            expect(win.custom).toBe(false)
            const row = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            const nav = within(row).getByRole('navigation', {name: 'Range'})
            expect(within(nav).getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(TRANSFER_PRESET_HREFS)
            expect(within(nav).getAllByRole('link', {current: 'page'}).map(link => link.textContent)).toEqual([active])
            expect(within(row).getByRole('button', {name: 'Any date'})).toHaveAttribute('data-active', 'false')
            expect(row.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe('')
            expect(row.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe('')
        }
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

const CUSTOM_CASES: {
    label: string
    sp: Record<string, string>
    button: string
    active: boolean
    after: string
    before: string
    preset: string | null
}[] = [
    {label: 'custom range', sp: {after: FROM, before: TO}, button: `${FROM} to ${TO}`, active: true, after: FROM, before: TO, preset: null},
    {label: 'custom overrides preset', sp: {r: '30', after: FROM, before: TO}, button: `${FROM} to ${TO}`, active: true, after: FROM, before: TO, preset: null},
    {label: 'from only', sp: {after: TO}, button: `${TO} to …`, active: true, after: TO, before: '', preset: null},
    {label: 'to only', sp: {before: FROM}, button: `… to ${FROM}`, active: true, after: '', before: FROM, preset: null},
    {label: 'one day', sp: {after: FROM, before: FROM}, button: `${FROM} to ${FROM}`, active: true, after: FROM, before: FROM, preset: null},
    {label: 'invalid from ignored', sp: {after: 'yesterday', before: FROM}, button: `… to ${FROM}`, active: true, after: '', before: FROM, preset: null},
    {label: 'invalid to ignored', sp: {after: TO, before: '2026-02-30'}, button: `${TO} to …`, active: true, after: TO, before: '', preset: null},
    {label: 'both invalid falls back', sp: {after: '2026-13-45', before: 'today'}, button: 'Any date', active: false, after: '', before: '', preset: '365D'},
    {label: 'future to clamped', sp: {after: FROM, before: '9999-12-31'}, button: `${FROM} to ${HEAD_DAY}`, active: true, after: FROM, before: HEAD_DAY, preset: null},
    {label: 'future to only clamped', sp: {before: '9999-12-31'}, button: `… to ${HEAD_DAY}`, active: true, after: '', before: HEAD_DAY, preset: null},
]

export const CustomAndInvalidBounds: Story = {
    render: () => (
        <Card size="flush" className="px-5 py-4 max-sm:px-4">
            <div className="divide-y">
                {CUSTOM_CASES.map(({label, sp}) => (
                    <div key={label} data-case={label} className="grid grid-cols-1 items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 md:grid-cols-[180px_minmax(0,1fr)]">
                        <span className="text-xs text-muted-foreground">{label}</span>
                        <div className="min-w-0">
                            <ChartRange win={chartWindow(sp, HEAD_ROW)} head={HEAD_ROW} action="/charts/treasury" href={rangeHref('treasury')} />
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    ),
    play: async ({canvasElement}) => {
        for (const {label, sp, button, active, after, before, preset} of CUSTOM_CASES) {
            const win = chartWindow(sp, HEAD_ROW)
            expect(win.after).toBe(after)
            expect(win.before).toBe(before)
            expect(win.custom).toBe(active)
            const row = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            const nav = within(row).getByRole('navigation', {name: 'Range'})
            expect(within(nav).queryAllByRole('link', {current: 'page'}).map(link => link.textContent)).toEqual(preset ? [preset] : [])
            expect(within(row).getByRole('button', {name: button})).toHaveAttribute('data-active', String(active))
            expect(row.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe(after)
            expect(row.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe(before)
        }
        expectFits(canvasElement.querySelector('[data-slot=card]')!)
    },
}

// 365D trims the 400-day dataset to the trailing 366 calendar days ending on HEAD_DAY
export const DefaultPresetOnPage = rangePageStory('transfers', FOUR_HUNDRED_DAYS, {}, async ({canvas, canvasElement}) => {
    const nav = within(canvas.getByRole('navigation', {name: 'Range'}))
    expect(nav.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(TRANSFER_PRESET_HREFS)
    expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('365D')
    expect(canvas.getByRole('button', {name: 'Any date'})).toHaveAttribute('data-active', 'false')
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe('')
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe('')
    await waitFor(() => expectLegibleAxes(canvasElement))
    const cats = categoriesIn(canvasElement)[0]
    expect(cats).toHaveLength(366)
    expect(cats[0]).toBe('2025-12-03')
    expect(cats.at(-1)).toBe(HEAD_DAY)
    expect(canvas.getByText(/records in total/)).toHaveTextContent('366 records in total')
})

export const CustomRangeOnPage = rangePageStory('treasury', FOUR_HUNDRED_DAYS, {after: FROM, before: TO}, async ({canvas, canvasElement}) => {
    expect(within(canvas.getByRole('navigation', {name: 'Range'})).queryByRole('link', {current: 'page'})).toBeNull()
    expect(canvas.getByRole('button', {name: `${FROM} to ${TO}`})).toHaveAttribute('data-active', 'true')
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe(FROM)
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe(TO)
    await waitFor(() => expectLegibleAxes(canvasElement))
    const cats = categoriesIn(canvasElement)[0]
    expect(cats).toHaveLength(20)
    expect(cats[0]).toBe(FROM)
    expect(cats.at(-1)).toBe(TO)
    expect(canvas.getByText(/records in total/)).toHaveTextContent('20 records in total')
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe(`/api/charts/treasury/csv?after=${FROM}&before=${TO}`)
})

// both preset windows and the calendar's last selectable day anchor to the indexed head timestamp
const STALE_HEAD_DAY = '2026-08-10'
const STALE_HEAD = {height: HEAD - 60 * 8_640, timestamp: `${STALE_HEAD_DAY}T23:59:50.000Z`, specVersion: 10000}
const STALE_DAYS = FOUR_HUNDRED_DAYS.filter(d => d.id <= STALE_HEAD_DAY)

export const IndexBehind = rangePageStory(
    'transfers',
    STALE_DAYS,
    {r: '30'},
    async ({canvas, canvasElement, userEvent}) => {
        await waitFor(() => expect(categoriesIn(canvasElement)[0]).toHaveLength(31))
        expect(categoriesIn(canvasElement)[0][0]).toBe('2026-07-11')
        expect(categoriesIn(canvasElement)[0].at(-1)).toBe(STALE_HEAD_DAY)

        await userEvent.click(canvas.getByRole('button', {name: 'Any date'}))
        const grid = await screen.findByRole('grid')
        const popover = grid.closest<HTMLElement>('[data-slot=popover-content]')!
        await waitFor(() => {
            const box = popover.getBoundingClientRect()
            expect(box.left).toBeGreaterThanOrEqual(0)
            expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
            expectFits(popover)
        })
        const day = (d: number) => grid.querySelector(`[data-day="${new Date(2026, 7, d).toLocaleDateString()}"]`)
        await waitFor(() => expect(day(10)).toBeEnabled())
        expect(day(11)).toBeDisabled()
        await userEvent.keyboard('{Escape}')
    },
    STALE_HEAD
)

export const ReversedCustomRange = rangePageStory('treasury', FOUR_HUNDRED_DAYS, {after: '2026-11-26', before: '2026-11-24'}, async ({canvas, canvasElement}) => {
    expect(within(canvas.getByRole('navigation', {name: 'Range'})).queryByRole('link', {current: 'page'})).toBeNull()
    expect(canvas.getByRole('button', {name: '2026-11-26 to 2026-11-24'})).toHaveAttribute('data-active', 'true')
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe('2026-11-26')
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe('2026-11-24')
    expect(canvas.getByText('No data in this range.')).toBeVisible()
    expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    expect(canvas.queryByRole('link', {name: 'Download CSV File'})).toBeNull()
    expect(canvas.queryByRole('navigation', {name: 'pagination'})).toBeNull()
})

// genesis carries no timestamp, so the date picker hides while range presets remain
const GENESIS_ONLY_HEAD = {height: 0, timestamp: null, specVersion: 10000}

export const GenesisOnlyHead = rangePageStory(
    'transfers',
    [],
    {before: '9999-12-31'},
    async ({canvas, canvasElement}) => {
        expect(chartWindow({before: '9999-12-31'}, GENESIS_ONLY_HEAD)).toEqual({after: '', before: '', custom: false, range: '365', since: ''})
        expect(canvas.queryByRole('button', {name: 'Any date'})).toBeNull()
        expect(canvasElement.querySelector('input[name=after]')).toBeNull()
        expect(canvasElement.querySelector('input[name=before]')).toBeNull()
        const nav = within(canvas.getByRole('navigation', {name: 'Range'}))
        expect(nav.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(TRANSFER_PRESET_HREFS)
        expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent('365D')
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.getByRole('cell', {name: 'No Data'})).toBeVisible()
    },
    GENESIS_ONLY_HEAD
)

export const FutureBeforeClampedOnPage = rangePageStory('treasury', FOUR_HUNDRED_DAYS, {after: FROM, before: '9999-12-31'}, async context => {
    const {canvas, canvasElement} = context
    expect(within(canvas.getByRole('navigation', {name: 'Range'})).queryByRole('link', {current: 'page'})).toBeNull()
    expect(canvas.getByRole('button', {name: `${FROM} to ${HEAD_DAY}`})).toHaveAttribute('data-active', 'true')
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe(FROM)
    expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe(HEAD_DAY)
    await waitFor(() => expectLegibleAxes(canvasElement))
    await cardsFit(context)
    const cats = categoriesIn(canvasElement)[0]
    expect(cats[0]).toBe(FROM)
    expect(cats.at(-1)).toBe(HEAD_DAY)
    expect(canvas.getByRole('link', {name: 'Download CSV File'}).getAttribute('href')).toBe(`/api/charts/treasury/csv?after=${FROM}&before=${HEAD_DAY}`)
})
