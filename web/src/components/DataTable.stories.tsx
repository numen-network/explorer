import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, fn, screen, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {fmtInt, shortHash} from '@/lib/format'
import {columnsFor, DataTable, expander, type Columns} from './DataTable'

const meta = {title: 'Components/DataTable'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

interface Row {
    id: string
    height: number
    hash: string
    method: string
    events: number
    fee: string
}

const row = (i: number): Row => ({
    id: String(i),
    height: 1_000_000 - i * 7,
    hash: '0x' + (i + 10).toString(16).repeat(64).slice(0, 64),
    method: ['transfer_keep_alive', 'remark', 'vote', 'batch_all'][i % 4],
    events: 3 + ((i * 5) % 11),
    fee: `0.0${105 + i} NUMN`,
})

const ROWS = Array.from({length: 20}, (_, i) => row(i))

const col = columnsFor<Row>()

const columns: Columns<Row> = [
    col.display({id: 'height', header: 'Height', cell: ({row}) => <span className="font-mono text-primary">#{fmtInt(row.original.height)}</span>}),
    col.display({id: 'hash', header: 'Hash', meta: {cellClassName: 'font-mono text-xs text-muted-foreground'}, cell: ({row}) => shortHash(row.original.hash)}),
    col.display({id: 'method', header: 'Call', meta: {className: 'w-full'}, cell: ({row}) => row.original.method}),
    col.display({id: 'events', header: 'Events', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => row.original.events}),
    col.display({id: 'fee', header: 'Fee', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => row.original.fee}),
]

const wide: Columns<Row> = [
    col.display({id: 'height', header: 'Height', cell: ({row}) => <span className="font-mono text-primary">#{fmtInt(row.original.height)}</span>}),
    col.display({id: 'hash', header: 'Hash', meta: {cellClassName: 'font-mono text-xs text-muted-foreground'}, cell: ({row}) => row.original.hash}),
    col.display({id: 'parent', header: 'Parent hash', meta: {cellClassName: 'font-mono text-xs text-muted-foreground'}, cell: ({row}) => row.original.hash.split('').reverse().join('')}),
    col.display({id: 'method', header: 'Call', cell: ({row}) => row.original.method}),
    col.display({id: 'events', header: 'Events', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => row.original.events}),
    col.display({id: 'fee', header: 'Fee', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => row.original.fee}),
]

const detail = (r: Row) => (
    <div className="border-t bg-background px-5 py-3 font-mono text-xs break-all text-muted-foreground">
        {r.method} emitted {r.events} events, block hash {r.hash}
    </div>
)

const table = (node: React.ReactNode) => <Card size="flush">{node}</Card>

const onActionClick = fn()

const interactiveColumns: Columns<Row> = [
    col.display({
        id: 'height',
        header: 'Height',
        cell: ({row}) => (
            <a
                href={`#block-${row.original.height}`}
                onClick={e => e.preventDefault()}
                className="font-mono text-primary hover:underline"
            >
                #{fmtInt(row.original.height)}
            </a>
        ),
    }),
    col.display({id: 'method', header: 'Call', meta: {className: 'w-full'}, cell: ({row}) => row.original.method}),
    col.display({
        id: 'action',
        header: 'Action',
        cell: ({row}) => (
            <button type="button" onClick={() => onActionClick(row.original.id)} className="rounded border px-2 py-0.5 text-xs">
                Inspect
            </button>
        ),
    }),
    expander(col, true),
]

export const Empty: Story = {
    render: () => (
        <div className="space-y-4">
            <div data-case="default">{table(<DataTable columns={columns} rows={[]} />)}</div>
            <div data-case="custom">{table(<DataTable columns={columns} rows={[]} empty="No extrinsics in this block." emptyClassName="py-10 text-center" />)}</div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const defaultCell = within(canvasElement.querySelector<HTMLElement>('[data-case="default"]')!).getByText('None')
        expect(defaultCell).toBeVisible()
        expect(defaultCell).toHaveClass('py-6')
        expect(defaultCell.getAttribute('colspan')).toBe(String(columns.length))

        const customCell = within(canvasElement.querySelector<HTMLElement>('[data-case="custom"]')!).getByText('No extrinsics in this block.')
        expect(customCell).toBeVisible()
        expect(customCell).toHaveClass('py-10', 'text-center')
        expect(customCell.getAttribute('colspan')).toBe(String(columns.length))
    },
}

export const OneRow: Story = {render: () => table(<DataTable columns={columns} rows={ROWS.slice(0, 1)} getRowId={r => r.id} />)}

export const ManyRows: Story = {render: () => table(<DataTable columns={columns} rows={ROWS} getRowId={r => r.id} />)}

export const Headless: Story = {
    render: () => table(<DataTable columns={columns} rows={ROWS.slice(0, 3)} head={false} getRowId={r => r.id} />),
    play: async ({canvas, canvasElement}) => {
        expect(canvasElement.querySelector('thead')).toBeNull()
        expect(canvas.getAllByRole('row')).toHaveLength(3)
    },
}

export const WideScrollsSideways: Story = {
    render: () => <div className="max-w-xl">{table(<DataTable columns={[...wide, expander(col)]} rows={ROWS.slice(0, 5)} getRowId={r => r.id} canExpand={() => true} expand={detail} />)}</div>,
    play: async ({canvas, canvasElement, userEvent}) => {
        const scroller = canvasElement.querySelector<HTMLElement>('[data-slot=table-container]')!
        expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth)

        await userEvent.click(canvas.getAllByRole('button', {name: 'expand'})[0])
        const detailEl = canvas.getByText(`${ROWS[0].method} emitted ${ROWS[0].events} events, block hash ${ROWS[0].hash}`)
        expect(detailEl).toBeVisible()

        const sticky = detailEl.parentElement!
        expect(Math.abs(sticky.getBoundingClientRect().width - scroller.clientWidth)).toBeLessThanOrEqual(1)
        scroller.scrollLeft = 180
        expect(scroller.scrollLeft).toBeGreaterThan(0)
        expect(Math.abs(sticky.getBoundingClientRect().left - scroller.getBoundingClientRect().left)).toBeLessThanOrEqual(1)
    },
}

export const ExpandableCollapsed: Story = {
    render: () => table(<DataTable columns={[...columns, expander(col)]} rows={ROWS.slice(0, 4)} getRowId={r => r.id} canExpand={r => r.events > 5} expand={detail} />),
    play: async ({canvas, userEvent}) => {
        const toggles = canvas.getAllByRole('button', {name: 'expand'})
        expect(toggles).toHaveLength(3)
        for (const toggle of toggles) expect(toggle).toHaveAttribute('aria-expanded', 'false')

        // clicking a non-expandable row (events === 3) leaves every row collapsed
        await userEvent.click(canvas.getByText('#1,000,000'))
        expect(canvas.queryByText(/emitted \d+ events/)).toBeNull()
        for (const toggle of toggles) expect(toggle).toHaveAttribute('aria-expanded', 'false')
    },
}

export const ExpandableBoxedOpen: Story = {
    render: () => table(<DataTable columns={[...columns, expander(col, true)]} rows={ROWS.slice(0, 4)} getRowId={r => r.id} canExpand={() => true} expand={detail} />),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByText('#1,000,000'))
        await expect(canvas.getAllByRole('button', {name: 'expand'})[0]).toHaveAttribute('aria-expanded', 'true')
        expect(canvas.getByText(`${ROWS[0].method} emitted ${ROWS[0].events} events, block hash ${ROWS[0].hash}`)).toBeVisible()
    },
}

export const ExpandableLeadingWithTip: Story = {
    render: () => table(<DataTable columns={[expander(col, true, 'Click to see additional information'), ...columns]} rows={ROWS.slice(0, 4)} getRowId={r => r.id} canExpand={() => true} expand={detail} />),
    play: async ({canvas, userEvent}) => {
        await userEvent.hover(canvas.getByLabelText('Click to see additional information'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Click to see additional information')
        await userEvent.click(canvas.getAllByRole('button', {name: 'expand'})[0])
        await expect(canvas.getAllByRole('button', {name: 'expand'})[0]).toHaveAttribute('aria-expanded', 'true')
        expect(canvas.getByText(`${ROWS[0].method} emitted ${ROWS[0].events} events, block hash ${ROWS[0].hash}`)).toBeVisible()
    },
}

// nested links and secondary buttons ignore row expansion, while clicking row text expands and collapses it
export const ExpandableClickExclusionAndToggle: Story = {
    beforeEach: () => {
        onActionClick.mockClear()
    },
    render: () => table(<DataTable columns={interactiveColumns} rows={ROWS.slice(0, 3)} getRowId={r => r.id} canExpand={r => r.events > 5} expand={detail} />),
    play: async ({canvas, userEvent}) => {
        const [, row1] = ROWS
        const bodyRows = canvas.getAllByRole('row').slice(1)

        // non-expandable row 0 has no toggle and ignores clicks
        expect(within(bodyRows[0]).queryByRole('button', {name: 'expand'})).toBeNull()
        await userEvent.click(within(bodyRows[0]).getByText(ROWS[0].method))
        expect(canvas.queryByText(/emitted \d+ events/)).toBeNull()

        // nested link and non-expand button inside expandable row 1 do not toggle expansion
        const toggle = within(bodyRows[1]).getByRole('button', {name: 'expand'})
        await userEvent.click(within(bodyRows[1]).getByRole('link', {name: `#${fmtInt(row1.height)}`}))
        expect(toggle).toHaveAttribute('aria-expanded', 'false')

        await userEvent.click(within(bodyRows[1]).getByRole('button', {name: 'Inspect'}))
        expect(onActionClick).toHaveBeenCalledWith(row1.id)
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(canvas.queryByText(/emitted \d+ events/)).toBeNull()

        // clicking row text opens the detail panel, clicking again collapses it
        const rowText = within(bodyRows[1]).getByText(row1.method)
        const expectedDetail = `${row1.method} emitted ${row1.events} events, block hash ${row1.hash}`
        await userEvent.click(rowText)
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(canvas.getByText(expectedDetail)).toBeVisible()

        await userEvent.click(rowText)
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(canvas.queryByText(expectedDetail)).toBeNull()
    },
}
