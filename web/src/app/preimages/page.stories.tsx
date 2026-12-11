import type {StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, spyOn, userEvent, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {runtimeAt} from '@/lib/runtime'
import data from '../../../../mock/data.js'
import {block, HEAD, numn, PEOPLE} from '../../../../mock/fixtures.js'
import {counted, listed} from '../../../../mock/fixtures/governance.js'
import {all, cardsFit, columnTexts, expectPagersFit, filterOptions} from '../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../.storybook/page'
import {urlUpdates} from '../../../.storybook/url'
import PreimagesPage from './page'

export default {title: 'Pages/Preimages/List', ...pageMeta(PreimagesPage)}

const hashOf = (n: number) => '0x' + n.toString(16).padStart(4, '0').repeat(16)
const REMARK = {pallet: 'System', method: 'remark', address: [], args: {remark: '0x6772616e7473'}}

const REMARK_CALL = {__kind: 'System', value: {__kind: 'remark', remark: '0x6772616e7473'}}
const encoded = (call: unknown) => `0x${Buffer.from(runtimeAt(block(0).specVersion)!.encodeCall(call as never)).toString('hex')}`
const utf8 = (text: string) => `0x${Buffer.from(text).toString('hex')}`
const GRANTS = 'Fund the Q4 developer grants'
const GRANTS_BYTES = utf8(`${GRANTS}\n\nThis proposal pays the Q4 developer grants from the treasury.`)
const LONG_TEXT = 'A first line long enough that the cell has to cut it short'
const RAW_BYTES = '0x00ff102030405060708090a0b0c0d0e0'

const preimage = (n: number, traits: object = {}) => ({
    id: `${String(HEAD - n).padStart(10, '0')}-00002-0000${n}`,
    hash: hashOf(n),
    status: 'Unrequested',
    requestCount: 0,
    len: 96,
    depositor: PEOPLE[0],
    deposit: numn(5.96),
    notedBlock: HEAD - n,
    clearedBlock: null,
    kind: 'Raw',
    title: null,
    bytes: null as string | null,
    calls: null,
    metadataActions: [],
    referenda: [],
    ...traits,
})

const preimagesTab = (rows: ReturnType<typeof preimage>[], filters: Record<string, string> = {}): StoryObj =>
    pageStory({...data, preimages: listed(rows), preimagesConnection: counted(rows)}, {searchParams: {...filters}})

export const Empty: StoryObj = {
    ...preimagesTab([]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No preimages yet.')).toBeInTheDocument()
        expect(canvas.getByText('0 total')).toBeInTheDocument()
        expect(await filterOptions(canvasElement, 'Status')).toBeNull()
        expect(canvas.queryByPlaceholderText('Search hash')).not.toBeInTheDocument()
    }),
}

export const One: StoryObj = {
    ...preimagesTab([preimage(1)]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByText('1 total')).toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Unrequested'])
    }),
}

const text = (index: number, title: string | null = null) => ({referendum: {index, title}})
const called = (index: number, title: string | null = null) => ({index, title})

const EVERY_CASE = [
    preimage(1, {status: 'Requested', requestCount: 1, len: null, depositor: null, deposit: null, notedBlock: null, kind: null, referenda: [called(7)]}),
    preimage(2, {status: 'Requested', requestCount: 2, len: 2148, depositor: null, deposit: null, kind: 'Call', bytes: encoded(REMARK_CALL), calls: [REMARK], referenda: [called(3)]}),
    preimage(3, {kind: 'Text', title: GRANTS, bytes: GRANTS_BYTES, metadataActions: [text(3), text(3), text(4)]}),
    preimage(4, {kind: 'Text', title: LONG_TEXT, bytes: utf8(LONG_TEXT)}),
    preimage(5, {status: 'Cleared', clearedBlock: HEAD - 1, kind: 'Raw', bytes: RAW_BYTES}),
]

export const EveryCase: StoryObj = {
    ...preimagesTab(EVERY_CASE),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByText('5 total')).toBeInTheDocument()
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Requested(1)', 'Requested(2)', 'Unrequested', 'Unrequested', 'Cleared'])
        expect(columnTexts(canvasElement, 'Type')).toEqual(['—', 'Call', 'Text', 'Text', 'Raw'])
        expect(columnTexts(canvasElement, 'Content')).toEqual(['—', 'System.remark', GRANTS, LONG_TEXT, shortHash(RAW_BYTES)])
        expect(columnTexts(canvasElement, 'Referenda')).toEqual(['#7', '#3', '#3#4', '—', '—'])
        expect(columnTexts(canvasElement, 'Size')).toEqual(['—', '2,148 bytes', '96 bytes', '96 bytes', '96 bytes'])
        expect(columnTexts(canvasElement, 'Depositor')).toEqual(['—', '—', 'Polaris Guild', 'Polaris Guild', 'Polaris Guild'])
        expect(columnTexts(canvasElement, 'Deposit')).toEqual(['—', '—', '5.96 NUMN', '5.96 NUMN', '5.96 NUMN'])
        expect(columnTexts(canvasElement, 'Noted')).toEqual(['—', '#999,998', '#999,997', '#999,996', '#999,995'])
        expect(columnTexts(canvasElement, 'Cleared')).toEqual(['—', '—', '—', '—', '#999,999'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['[All 5]', 'Requested 2', 'Unrequested 2', 'Cleared 1'])
    }),
}

export const FilteredByStatus: StoryObj = {
    ...preimagesTab([...EVERY_CASE, ...Array.from({length: 20}, (_, i) => preimage(10 + i))], {status: 'Unrequested', page: '2'}),
    play: async ({canvasElement}) => {
        const trigger = within(canvasElement).getByRole('combobox', {name: 'Status'})
        expect(trigger).toHaveTextContent('Unrequested')
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Unrequested', 'Unrequested'])
        await userEvent.click(trigger)
        await userEvent.click(await screen.findByRole('option', {name: /^Cleared\b/}))
        expect(getRouter().push).toHaveBeenCalledWith('/preimages?status=Cleared', {scroll: false})
    },
}

const MATCHING_REQUESTED = Array.from({length: 20}, (_, i) =>
    preimage(10 + i, {status: 'Requested', requestCount: 1, hash: '0x0002' + hashOf(10 + i).slice(6)})
)

export const SearchHash: StoryObj = {
    ...preimagesTab([...MATCHING_REQUESTED, ...EVERY_CASE], {q: '0002', status: 'Requested', page: '2'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const input = canvas.getByPlaceholderText('Search hash')
        expect(input).toHaveValue('0002')
        expect(canvas.getByText('21 total')).toBeInTheDocument()
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('Requested')
        expect(columnTexts(canvasElement, 'Status')).toEqual(['Requested(2)'])
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 21', '[Requested 21]', 'Unrequested 0', 'Cleared 0'])
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 1$/})).toHaveAttribute('href', '/preimages?q=0002&status=Requested&page=1&size=20')
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)

        await userEvent.click(within(canvasElement).getByRole('combobox', {name: 'Status'}))
        await userEvent.click(await screen.findByRole('option', {name: /^Cleared\b/}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(getRouter().push).toHaveBeenCalledWith('/preimages?q=0002&status=Cleared', {scroll: false})

        await userEvent.clear(input)
        await waitFor(() => expect(urlUpdates.mock.lastCall?.[0].queryString).toBe('?status=Requested'), {timeout: 200})
        expect(urlUpdates.mock.lastCall![0].options).toMatchObject({shallow: false, history: 'push', scroll: false})

        await userEvent.type(input, '0002')
        await waitFor(() => expect(urlUpdates.mock.lastCall?.[0].queryString).toBe('?status=Requested&q=0002'))
    }),
}

export const NoMatch: StoryObj = {
    ...preimagesTab(EVERY_CASE, {q: 'deadbeef'}),
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No matching preimages.')).toBeInTheDocument()
        expect(canvas.getByPlaceholderText('Search hash')).toHaveValue('deadbeef')
        expect(within(canvasElement).getByRole('combobox', {name: 'Status'})).toHaveTextContent('All')
    },
}

const LONG_TITLE = 'A referendum title long enough that the popover has to wrap it instead of running past the edge of a phone screen'
const titled = [called(3, 'Fund the Q4 developer grants'), called(4), called(5, LONG_TITLE), called(6, 'Raise the registrar fee'), called(8, 'Whitelist two validators')]
const openList = () => screen.findByRole('dialog')

export const References: StoryObj = {
    ...preimagesTab([
        preimage(1),
        preimage(2, {referenda: titled.slice(0, 1)}),
        preimage(3, {kind: 'Text', metadataActions: [text(4), text(4)], referenda: [called(2)]}),
        preimage(4, {referenda: titled.slice(0, 3)}),
        preimage(5, {referenda: titled}),
    ]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'Referenda')).toEqual(['—', '#3', '#2#4', '#3#4+1', '#3#4+3'])
        expect(canvas.getAllByRole('button', {name: 'All referenda'})).toHaveLength(4)
        const mixedRow = canvasElement.querySelectorAll('tbody tr')[2] as HTMLElement
        expect(within(mixedRow).getByRole('link', {name: '#2'})).toHaveAttribute('href', '/referendum/2?tab=call')
        expect(within(mixedRow).getByRole('link', {name: '#4'})).toHaveAttribute('href', '/referendum/4?tab=text')
    }),
}

export const ReferencesPopover: StoryObj = {
    ...preimagesTab([preimage(1, {kind: 'Call', bytes: encoded(REMARK_CALL), calls: [REMARK], referenda: titled})]),
    play: async ({canvas}) => {
        const numLink = canvas.getByRole('link', {name: '#3'})
        const allBtn = canvas.getByRole('button', {name: 'All referenda'})

        await userEvent.hover(numLink)
        expect(await openList()).toBeInTheDocument()
        await userEvent.unhover(numLink)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await userEvent.hover(allBtn)
        expect(await openList()).toBeInTheDocument()
        await userEvent.unhover(allBtn)
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

        await userEvent.click(allBtn)
        const dialog = await openList()
        const links = within(dialog).getAllByRole('link')
        expect(links.map(a => a.textContent)).toEqual([
            '#3 · Fund the Q4 developer grants',
            '#4',
            `#5 · ${LONG_TITLE}`,
            '#6 · Raise the registrar fee',
            '#8 · Whitelist two validators',
        ])
        expect(links[0]).toHaveAttribute('href', '/referendum/3?tab=call')
        expect(dialog.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth)
        expect(canvas.getByRole('button', {name: 'expand'})).toHaveAttribute('aria-expanded', 'false')
        expect(canvas.queryByText('remark')).not.toBeInTheDocument()
    },
}

export const CopyHash: StoryObj = {
    ...preimagesTab([preimage(1, {kind: 'Raw', bytes: '0x00ff10'})]),
    play: async ({canvas}) => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        await userEvent.click(canvas.getByRole('button', {name: 'copy'}))
        expect(write).toHaveBeenCalledWith(hashOf(1))
        expect(canvas.queryByText('bytes')).not.toBeInTheDocument()
        write.mockRestore()
    },
}

const BATCH = [
    {pallet: 'Utility', method: 'batch_all', address: [], args: {calls: [REMARK_CALL]}},
    {...REMARK, address: [0]},
]

export const ExpandedRows: StoryObj = {
    ...preimagesTab([
        preimage(1, {kind: 'Call', bytes: encoded({__kind: 'Utility', value: {__kind: 'batch_all', calls: [REMARK_CALL, REMARK_CALL]}}), calls: BATCH}),
        preimage(2, {kind: 'Text', title: GRANTS, bytes: GRANTS_BYTES}),
        preimage(3, {kind: 'Raw', bytes: '0x00ff10'}),
        preimage(4),
    ]),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent: ue}) => {
        const toggles = canvas.getAllByRole('button', {name: 'expand'})
        expect(toggles).toHaveLength(3)
        for (const btn of toggles) await userEvent.click(btn)
        await cardsFit({canvas, canvasElement, userEvent: ue} as never)

        expect(canvas.getAllByText('bytes')).toHaveLength(3)
        expect(canvas.getAllByText('Utility.batch_all')).toHaveLength(2)
        expect(canvas.getByText('2 calls')).toBeVisible()
        expect(canvas.getAllByText('System.remark')).toHaveLength(2)
        expect(canvas.getByText(/UTF-8/)).toBeVisible()
        expect(canvas.getByRole('button', {name: 'View'})).toBeVisible()
        expect(canvas.getByText('0x00ff10 (3 bytes)')).toBeVisible()
    }),
}

export const ViewTextFromContent: StoryObj = {
    ...preimagesTab([preimage(1, {kind: 'Text', title: GRANTS, bytes: GRANTS_BYTES})]),
    play: async ({canvas}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'View text'}))
        expect(within(await screen.findByRole('dialog')).getByText(/pays the Q4 developer grants/)).toBeInTheDocument()
        expect(canvas.queryByText('bytes')).not.toBeInTheDocument()
    },
}

export const DownloadBytes: StoryObj = {
    ...preimagesTab([preimage(1, {kind: 'Raw', bytes: '0x00ff10'}), preimage(2)]),
    play: async ({canvas}) => {
        const [link] = canvas.getAllByRole('link', {name: 'download'})
        expect(canvas.getAllByRole('link', {name: 'download'})).toHaveLength(1)
        expect(link.getAttribute('href')).toBe(`/api/bytes?preimage=${preimage(1).id}&hash=${hashOf(1)}`)
    },
}

const MANY_PREIMAGES = Array.from({length: 40}, (_, i) => preimage(i + 1))

export const Many: StoryObj = {
    ...preimagesTab(MANY_PREIMAGES),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByText('40 total')).toBeInTheDocument()
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {name: /page 2$/})).toHaveAttribute('href', '/preimages?page=2&size=20')
    }),
}

export const LastPage: StoryObj = {
    ...preimagesTab(MANY_PREIMAGES, {page: lastPage(MANY_PREIMAGES.length)}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(canvas.getByText('40 total')).toBeInTheDocument()
        const pager = within(canvas.getByRole('navigation', {name: 'pagination'}))
        expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(/^2$/)
        expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
    }),
}

const MAX_U128 = '340282366920938463463374607431768211455'

export const DetailEdges: StoryObj = {
    ...preimagesTab([
        preimage(1, {kind: 'Text', title: null, bytes: GRANTS_BYTES, len: 1, deposit: MAX_U128, depositor: PEOPLE[7]}),
    ]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(columnTexts(canvasElement, 'Content')).toEqual(['—'])
        expect(columnTexts(canvasElement, 'Size')).toEqual(['1 byte'])
        expect(columnTexts(canvasElement, 'Deposit')).toEqual(['≈340.28E NUMN'])
        expect(canvas.getByRole('button', {name: 'View text'})).toBeVisible()
    }),
}

export const StatusAndHashEmpty: StoryObj = {
    ...preimagesTab(EVERY_CASE, {status: 'Cleared', q: '0002'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No matching preimages.')).toBeInTheDocument()
        expect(canvas.getByPlaceholderText('Search hash')).toHaveValue('0002')
        expect(await filterOptions(canvasElement, 'Status')).toEqual(['All 1', 'Requested 1', 'Unrequested 0', '[Cleared 0]'])
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...preimagesTab(MANY_PREIMAGES, {page: '99'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByText('No preimages yet.')).toBeInTheDocument()
        expectPagersFit(canvasElement)
    }),
}
