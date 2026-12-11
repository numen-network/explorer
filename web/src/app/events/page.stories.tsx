import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {block, GENESIS_HASH, HEAD} from '../../../../mock/fixtures.js'
import {batchAll, busy, heartbeat, mined, referendumSubmission, sessionStart, timestampSet, transfer} from '../../../../mock/fixtures/blocks.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import EventsPage from './page'

export default {title: 'Pages/Events/List', ...pageMeta(EventsPage)}

type Mined = ReturnType<typeof mined>
type Row = Mined['events'][number]
type Kind = [id: string, phase: string, count: number]
type Where = {pallet_eq?: string; method_eq?: string; phase_eq?: string; blockHeight_gte?: number; blockHeight_lte?: number}

const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

// the events the chain has raised, at which phase and how often
const KINDS: Kind[] = [
    ['Balances.Deposit', 'ApplyExtrinsic', 1_204],
    ['Balances.Deposit', 'Finalization', 241_115],
    ['Balances.Issued', 'Finalization', 241_115],
    ['Balances.Transfer', 'ApplyExtrinsic', 7_423],
    ['Balances.Withdraw', 'ApplyExtrinsic', 7_590],
    ['Referenda.ConfirmStarted', 'Initialization', 2],
    ['Referenda.Confirmed', 'Initialization', 2],
    ['Referenda.MetadataSet', 'ApplyExtrinsic', 5],
    ['Referenda.Submitted', 'ApplyExtrinsic', 2],
    ['Session.NewSession', 'Initialization', 4_018],
    ['System.ExtrinsicSuccess', 'ApplyExtrinsic', 264_852],
    ['Utility.BatchCompleted', 'ApplyExtrinsic', 6_832],
]

const kindRows = (kinds: Kind[]) => {
    const totals = new Map<string, number>()
    for (const [id] of KINDS) totals.set(id, 0)
    for (const [id, , count] of kinds) totals.set(id, (totals.get(id) ?? 0) + count)
    return [...totals.entries()].map(([id, total]) => ({id, pallet: id.split('.')[0], method: id.split('.')[1], total}))
}

const matches = ([id, phase]: Kind, where?: Where) =>
    (!where?.pallet_eq || id.startsWith(where.pallet_eq + '.')) && (!where?.method_eq || id.endsWith('.' + where.method_eq)) && (!where?.phase_eq || phase === where.phase_eq)

// the page asks for its total and for one total per pallet, each under the filters in the url
const counting =
    (kinds: Kind[]) =>
    ({where}: {where?: Where}) => ({totalCount: kinds.filter(k => matches(k, where)).reduce((n, [, , count]) => n + count, 0)})

// newest first, as the list orders them
const take = (blocks: Mined[], keep: (e: Row) => boolean = () => true) => blocks.flatMap(b => [...b.events].reverse()).filter(keep).slice(0, 20)

const list = (events: Row[], searchParams: Record<string, string> = {}, kinds = KINDS) => pageStory({eventKinds: kindRows(kinds), events, eventsConnection: counting(kinds)}, {searchParams})

const RECENT = [mined(HEAD, [timestampSet, transfer]), busy(HEAD - 1), mined(HEAD - 2, [timestampSet, heartbeat], {initialization: sessionStart(HEAD - 2)})]

// a referendum submitted in a batch, then confirmed by the scheduler with no extrinsic behind it
const REFERENDUM = [
    mined(HEAD - 40, [timestampSet], {initialization: [['Referenda.Confirmed', {index: 12, tally: {ayes: '0', nays: '0', support: '0'}}]]}),
    mined(HEAD - 900, [timestampSet], {initialization: [['Referenda.ConfirmStarted', {index: 12}]]}),
    mined(HEAD - 4_000, [timestampSet, referendumSubmission]),
]
const isReferenda = (e: Row) => e.pallet === 'Referenda'

// dated inside the month whatever day the story runs, every third day back from the 28th
const inSeptember = (b: Mined, i: number) => {
    const timestamp = `2026-09-${String(28 - i * 3).padStart(2, '0')}T12:00:00.000Z`
    return {...b, events: b.events.map((e: Row) => ({...e, block: {...e.block, timestamp}}))}
}
const SEPTEMBER = Array.from({length: 4}, (_, i) => inSeptember(mined(HEAD - 30_000 - i * 1_200, [timestampSet, transfer]), i))
const SEPTEMBER_TRANSFERS = Array.from({length: 20}, (_, i) => inSeptember(mined(HEAD - 30_000 - i * 100, [timestampSet, transfer]), i % 4))

export const EmptyChain: StoryObj = {
    ...pageStory({eventsConnection: {totalCount: 0}}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No events yet.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All]'])
        expect(await filterOptions(canvasElement, 'Phase')).toEqual(['[All]', 'Initialization', 'ApplyExtrinsic', 'Finalization'])
    }),
}

// genesis carries no timestamp, so the Date filter form stays hidden instead of leaving an orphan Apply button
export const GenesisNoTimestamp: StoryObj = {
    ...pageStory({blocks: [block(0, {timestamp: null})], eventsConnection: {totalCount: 0}}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('No events yet.')).toBeVisible()
        expect(canvas.queryByText('Date')).toBeNull()
        expect(canvas.queryByRole('button', {name: 'Apply'})).toBeNull()
    }),
}

export const One: StoryObj = {
    ...list(take([mined(HEAD - 7, [timestampSet, batchAll])], e => e.method === 'BatchCompleted'), {}, [['Utility.BatchCompleted', 'ApplyExtrinsic', 1]]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('1 matching')).toBeVisible()
        expect(canvas.getAllByRole('row')).toHaveLength(2)
        await expect(canvas.getByText('Utility.BatchCompleted')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...list(take(RECENT)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('774,160 matching')).toBeVisible()
        expect(canvas.getAllByRole('row')).toHaveLength(21)
        await expect(canvas.getByText('Latest 10,000')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

// page 2 preserves every active filter, shows a half-open date range, and stays uncapped at exact 10,000 rows
export const Pagination: StoryObj = {
    ...list(
        take(SEPTEMBER_TRANSFERS, e => e.pallet === 'Balances' && e.method === 'Transfer'),
        {pallet: 'Balances', method: 'Transfer', phase: 'ApplyExtrinsic', after: '2026-09-01', page: '2'},
        [['Balances.Transfer', 'ApplyExtrinsic', 10_000]]
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('10,000 matching')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '2026-09-01 to …'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/events?pallet=Balances&method=Transfer&phase=ApplyExtrinsic')
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(canvas.queryByText(/^Latest /)).toBeNull()
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({pallet: 'Balances', method: 'Transfer', phase: 'ApplyExtrinsic', after: '2026-09-01'})
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...list([], {page: '5'}, [['Balances.Transfer', 'ApplyExtrinsic', 40]]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('40 matching')).toBeVisible()
        await expect(canvas.getByText('No events yet.')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        await expect(canvas.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

// runtime events list beside the ones a call raised, with no extrinsic to point at
export const FilterPallet: StoryObj = {
    ...list(take(REFERENDUM, isReferenda), {pallet: 'Referenda'}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('Referenda.Confirmed')).toBeInTheDocument()
        await expect(canvas.getByText('from Referenda.submit')).toBeInTheDocument()
        await expect(canvas.getAllByText('Initialization')).toHaveLength(2)
    }),
}

export const FilterPalletAndMethod: StoryObj = {
    ...list(
        take(REFERENDUM, e => e.pallet === 'Referenda' && e.method === 'Submitted'),
        {pallet: 'Referenda', method: 'Submitted'}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('2 matching')).toBeVisible()
        expect(await filterOptions(canvasElement, 'Method')).toEqual(['All', 'ConfirmStarted', 'Confirmed', 'MetadataSet', '[Submitted]'])
        await expect(canvas.getByText('Referenda.Submitted')).toBeVisible()
    }),
}

export const FilterPhase: StoryObj = {
    ...list(take(RECENT, e => e.phase === 'Initialization'), {phase: 'Initialization'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('4,022 matching')).toBeVisible()
        expect(await filterOptions(canvasElement, 'Phase')).toEqual(['All', '[Initialization]', 'ApplyExtrinsic', 'Finalization'])
        expect(columnTexts(canvasElement, 'Phase').every(p => p === 'Initialization')).toBe(true)
    }),
}

// pallets with nothing at the chosen phase list at 0, the chosen one among them
export const FilterNothingMatches: StoryObj = {
    ...list([], {pallet: 'Referenda', phase: 'Finalization'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('No matching events.')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['All', 'Balances 482,230', '[Referenda 0]', 'Session 0', 'System 0', 'Utility 0'])
    }),
}

export const FilterDateRange: StoryObj = {
    ...list(take(SEPTEMBER), {after: '2026-09-01', before: '2026-09-30'}, [
        ['Balances.Deposit', 'ApplyExtrinsic', 129],
        ['Balances.Deposit', 'Finalization', 259_200],
        ['Balances.Issued', 'Finalization', 259_200],
        ['Balances.Transfer', 'ApplyExtrinsic', 43],
        ['Balances.Withdraw', 'ApplyExtrinsic', 43],
        ['Session.NewSession', 'Initialization', 4_320],
        ['System.ExtrinsicSuccess', 'ApplyExtrinsic', 259_243],
    ]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('782,178 matching')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '2026-09-01 to 2026-09-30'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/events')
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({after: '2026-09-01', before: '2026-09-30'})
        expectPagersFit(canvasElement)
    }),
}

// an inverted or empty block height range short-circuits with zeroed pallet counts
export const FilterDateEmptyRange: StoryObj = {
    ...pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number; timestamp_gte?: string; timestamp_lte?: string}} = {}) => {
                if (where?.height_eq === 0) return [{height: 0, hash: GENESIS_HASH}]
                if (where?.timestamp_gte != null) return [{height: 900_000}]
                if (where?.timestamp_lte != null) return [{height: 800_000}]
                return [{height: HEAD, timestamp: '2026-11-20T12:00:00.000Z', specVersion: 10200}]
            },
            eventKinds: kindRows(KINDS),
            events: take(RECENT),
            eventsConnection: counting(KINDS),
        },
        {searchParams: {after: '2026-09-30', before: '2026-09-01'}}
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('0 matching')).toBeVisible()
        await expect(canvas.getByText('No matching events.')).toBeVisible()
        await expect(canvas.getByRole('button', {name: '2026-09-30 to 2026-09-01'})).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'clear'})).toHaveAttribute('href', '/events')
        expect(await filterOptions(canvasElement, 'Pallet')).toEqual(['[All]', 'Balances 0', 'Referenda 0', 'Session 0', 'System 0', 'Utility 0'])
    }),
}

// unrecognized pallets, phases and invalid dates stay out of the query and leave the filters open
export const FilterInvalidParams: StoryObj = {
    ...(() => {
        const hasFilter = (where?: Where) =>
            Boolean(where?.pallet_eq || where?.method_eq || where?.phase_eq || where?.blockHeight_gte != null || where?.blockHeight_lte != null)
        return pageStory(
            {
                eventKinds: kindRows(KINDS),
                events: ({where}: {where?: Where} = {}) => (hasFilter(where) ? [] : take(RECENT)),
                eventsConnection: ({where}: {where?: Where} = {}) => (hasFilter(where) ? {totalCount: 0} : counting(KINDS)({where})),
            },
            {searchParams: {pallet: 'Bogus', method: 'fake', phase: 'Invalid', after: '2026-13-45', before: '2026-02-30'}}
        )
    })(),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('774,160 matching')).toBeVisible()
        await expect(canvas.getByRole('button', {name: 'Any date'})).toBeVisible()
        await expect(canvas.queryByRole('link', {name: 'clear'})).toBeNull()
        await expect(canvas.queryByRole('combobox', {name: 'Method'})).toBeNull()
        expect((await filterOptions(canvasElement, 'Pallet'))?.[0]).toBe('[All]')
        expect(await filterOptions(canvasElement, 'Phase')).toEqual(['[All]', 'Initialization', 'ApplyExtrinsic', 'Finalization'])
    }),
}
