import {useState} from 'react'
import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, fireEvent, screen, waitFor, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {fmtInt} from '@/lib/format'
import {MAX_LIST_ROWS, PAGE_SIZES} from '@/lib/paging'
import {expectPagersFit} from '../../.storybook/fit'
import Pager from './Pager'

const at = (page: number, size = 20) => ({page, size, offset: (page - 1) * size})

// a page number of any length keeps 6px of padding inside its 1px border
async function paddingKept(root: HTMLElement) {
    for (const link of within(root).queryAllByRole('link', {name: /page \d+$/})) {
        const box = link.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(link)
        const digits = range.getBoundingClientRect()
        await expect(Math.round(Math.min(digits.left - box.left, box.right - digits.right))).toBeGreaterThanOrEqual(7)
    }
}

const meta = {
    title: 'Components/Pager',
    component: Pager,
    args: {paging: at(1), total: 1_000, maxRows: Infinity, href: '/blocks'},
    // the list it pages sits right above it, the way every list page lays them out
    decorators: [
        (Story, {args, parameters}) =>
            parameters.sheet ? (
                <Story />
            ) : (
                <>
                    <Card size="flush" className="px-5 py-4 text-sm text-muted-foreground">
                        {fmtInt(args.total)} rows
                    </Card>
                    <Story />
                </>
            ),
    ],
} satisfies Meta<typeof Pager>
export default meta
type Story = StoryObj<typeof meta>

const pagerIn = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'pagination'}))

// the page marked current, previous off only on the first page and next only on the last
async function checkOpens(root: HTMLElement, page: number, last: number) {
    const nav = pagerIn(root)
    await expect(nav.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
    await expect(nav.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', String(page === 1))
    await expect(nav.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', String(page === last))
}

// a list of one page still shows the whole pager, page 1 current and both arrows off
async function checkOnePage(root: HTMLElement) {
    const nav = pagerIn(root)
    const pages = nav.getAllByRole('link', {name: /page \d+$/})
    await expect(pages.map(p => p.textContent)).toEqual(['1'])
    await expect(pages[0]).toHaveAttribute('aria-current', 'page')
    for (const name of [/previous/i, /next/i]) await expect(nav.getByRole('link', {name})).toHaveAttribute('aria-disabled', 'true')
    await expect(nav.getByRole('combobox', {name: 'Rows per page'})).toBeVisible()
    await expect(nav.getByLabelText('Go to page')).toBeVisible()
}

const POSITIONS = [
    ['First page', 1],
    ['Second page', 2],
    ['Middle page', 25],
    ['Last page', 50],
] as const

export const PagePositions: Story = {
    parameters: {sheet: true},
    render: args => (
        <div className="space-y-4">
            {POSITIONS.map(([label, page]) => (
                <div key={page} data-page={page}>
                    <div className="text-xs font-medium text-muted-foreground">{label}</div>
                    <Pager {...args} paging={at(page)} />
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [, page] of POSITIONS) {
            await checkOpens(canvasElement.querySelector<HTMLElement>(`[data-page="${page}"]`)!, page, 50)
        }
        expectPagersFit(canvasElement)
    },
}

export const LowTotalBoundaries: Story = {
    parameters: {sheet: true},
    render: args => (
        <div className="space-y-4">
            <div data-case="empty">
                <div className="text-xs font-medium text-muted-foreground">Empty (0 rows)</div>
                <Pager {...args} total={0} paging={at(1, 20)} />
            </div>
            <div data-case="smallest">
                <div className="text-xs font-medium text-muted-foreground">Exact smallest page (10 rows, 10 / page)</div>
                <Pager {...args} total={10} paging={at(1, 10)} />
            </div>
            <div data-case="single">
                <div className="text-xs font-medium text-muted-foreground">Single page (15 rows, 20 / page)</div>
                <Pager {...args} total={15} paging={at(1, 20)} />
            </div>
            <div data-case="two">
                <div className="text-xs font-medium text-muted-foreground">Two pages (11 rows, 10 / page)</div>
                <Pager {...args} total={11} paging={at(2, 10)} />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        await checkOnePage(canvasElement.querySelector<HTMLElement>('[data-case="empty"]')!)
        const smallest = canvasElement.querySelector<HTMLElement>('[data-case="smallest"]')!
        await checkOnePage(smallest)
        await expect(pagerIn(smallest).getByRole('combobox', {name: 'Rows per page'})).toHaveTextContent('10 / page')
        await checkOnePage(canvasElement.querySelector<HTMLElement>('[data-case="single"]')!)

        const two = canvasElement.querySelector<HTMLElement>('[data-case="two"]')!
        await expect(pagerIn(two).getAllByRole('link', {name: /page \d+$/}).map(link => link.textContent)).toEqual(['1', '2'])
        await checkOpens(two, 2, 2)
        await expect(pagerIn(two).getByRole('combobox', {name: 'Rows per page'})).toHaveTextContent('10 / page')
        expectPagersFit(canvasElement)
    },
}

export const PageSizes: Story = {
    parameters: {sheet: true},
    render: args => (
        <div className="space-y-4">
            {PAGE_SIZES.map(size => (
                <div key={size} data-size={size}>
                    <div className="text-xs font-medium text-muted-foreground">{size} / page</div>
                    <Pager {...args} paging={at(3, size)} />
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const size of PAGE_SIZES) {
            const nav = pagerIn(canvasElement.querySelector<HTMLElement>(`[data-size="${size}"]`)!)
            await expect(nav.getByRole('combobox', {name: 'Rows per page'})).toHaveTextContent(`${size} / page`)
            await expect(nav.getByRole('link', {name: `last page, page ${1_000 / size}`})).toBeVisible()
        }
        expectPagersFit(canvasElement)
    },
}

const DIGIT_GROUPS = [9, 99, 999, 9_999, 99_999, 999_999, 9_999_999]

export const DigitLengths: Story = {
    parameters: {sheet: true},
    render: args => (
        <div className="space-y-6">
            {DIGIT_GROUPS.map(pages => {
                const digits = String(pages).length
                return (
                    <div key={pages} data-digits={digits}>
                        <div className="text-xs font-medium text-muted-foreground">
                            {digits} {digits === 1 ? 'digit' : 'digits'} ({fmtInt(pages)} pages)
                        </div>
                        {[1, Math.ceil(pages / 2), pages].map(page => (
                            <div key={page} data-page={page}>
                                <Pager {...args} total={pages * 20} paging={at(page)} />
                            </div>
                        ))}
                    </div>
                )
            })}
            <div data-digits="3-4">
                <div className="text-xs font-medium text-muted-foreground">3 and 4 digits (page 999 of 1,050)</div>
                <Pager {...args} total={21_000} paging={at(999)} />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        await paddingKept(canvasElement)
        expectPagersFit(canvasElement)
        await checkOpens(canvasElement.querySelector<HTMLElement>('[data-digits="5"] [data-page="99999"]')!, 99_999, 99_999)
        await checkOpens(canvasElement.querySelector<HTMLElement>('[data-digits="7"] [data-page="9999999"]')!, 9_999_999, 9_999_999)
    },
}

export const Capped: Story = {
    parameters: {sheet: true},
    render: () => (
        <div className="space-y-4">
            <div data-case="at-cap">
                <div className="text-xs font-medium text-muted-foreground">At cap ({fmtInt(MAX_LIST_ROWS)} rows)</div>
                <Pager paging={at(1)} total={MAX_LIST_ROWS} maxRows={MAX_LIST_ROWS} href="/extrinsics" />
            </div>
            <div data-case="over-cap">
                <div className="text-xs font-medium text-muted-foreground">Over cap ({fmtInt(MAX_LIST_ROWS + 1)} rows)</div>
                <Pager paging={at(1)} total={MAX_LIST_ROWS + 1} maxRows={MAX_LIST_ROWS} href="/extrinsics" />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const atCap = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="at-cap"]')!)
        await expect(atCap.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        expect(atCap.queryByText('Latest 10,000')).toBeNull()
        for (const link of atCap.getAllByRole('link')) await expect(link).toHaveAttribute('rel', 'nofollow')

        const overCap = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="over-cap"]')!)
        await expect(overCap.getByRole('link', {name: 'last page, page 500'})).toBeVisible()
        await expect(overCap.getByText('Latest 10,000')).toBeVisible()
        for (const link of overCap.getAllByRole('link')) await expect(link).toHaveAttribute('rel', 'nofollow')
        expectPagersFit(canvasElement)
    },
}

export const PageSizeMenuOpen: Story = {
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('combobox', {name: 'Rows per page'}))
        await waitFor(() => {
            const options = [...document.querySelectorAll('[role="option"]')]
            expect(options.map(option => option.textContent)).toEqual(PAGE_SIZES.map(n => `${n} / page`))
        })
    },
}

export const JumpHovered: Story = {
    parameters: {sheet: true},
    render: args => (
        <div className="space-y-6 pt-6">
            <div data-case="middle">
                <div className="text-xs font-medium text-muted-foreground">Middle page (25 of 50)</div>
                <Pager {...args} paging={at(25)} />
            </div>
            <div data-case="near-start" className="max-w-xs">
                <div className="text-xs font-medium text-muted-foreground">Near start clamped to 1 (4 of 50)</div>
                <Pager {...args} paging={at(4)} />
            </div>
            <div data-case="near-end" className="max-w-xs">
                <div className="text-xs font-medium text-muted-foreground">Near end clamped to 50 (47 of 50)</div>
                <Pager {...args} paging={at(47)} />
            </div>
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const middle = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="middle"]')!)
        const prevJump = middle.getByRole('link', {name: 'Previous 5 pages'})
        const nextJump = middle.getByRole('link', {name: 'Next 5 pages'})
        await expect(prevJump).toHaveAttribute('href', '/blocks?page=20&size=20')
        await expect(nextJump).toHaveAttribute('href', '/blocks?page=30&size=20')

        const nearStart = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="near-start"]')!)
        await expect(nearStart.getByRole('link', {name: 'Previous 5 pages'})).toHaveAttribute('href', '/blocks?page=1&size=20')
        await expect(nearStart.getByRole('link', {name: 'Next 5 pages'})).toHaveAttribute('href', '/blocks?page=9&size=20')

        const nearEnd = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="near-end"]')!)
        await expect(nearEnd.getByRole('link', {name: 'Previous 5 pages'})).toHaveAttribute('href', '/blocks?page=42&size=20')
        await expect(nearEnd.getByRole('link', {name: 'Next 5 pages'})).toHaveAttribute('href', '/blocks?page=50&size=20')

        expectPagersFit(canvasElement)

        await userEvent.hover(prevJump)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Previous 5 pages')
        await userEvent.unhover(prevJump)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        await userEvent.hover(nextJump)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Next 5 pages')
    },
}

export const GoToPage: Story = {
    args: {paging: at(41_666), total: 1_000_000},
    render: args => {
        const [pg, setPg] = useState(args.paging)
        return (
            <div>
                <div data-testid="goto-page" className="text-xs text-muted-foreground">
                    page {pg.page} · size {pg.size} · offset {pg.offset}
                </div>
                <Pager {...args} paging={pg} onPageChange={setPg} />
            </div>
        )
    },
    play: async ({canvas, userEvent}) => {
        const status = canvas.getByTestId('goto-page')
        const input = canvas.getByRole('textbox', {name: 'Go to page'})

        await userEvent.type(input, '50000')
        await expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
        await userEvent.keyboard('{Enter}')
        await expect(status).toHaveTextContent('page 50000 · size 20 · offset 999980')
        await expect(input).toHaveValue('')

        await userEvent.keyboard('{Enter}')
        await expect(status).toHaveTextContent('page 50000 · size 20 · offset 999980')
        await expect(input).toHaveValue('')

        await userEvent.type(input, '   {Enter}')
        await expect(status).toHaveTextContent('page 50000 · size 20 · offset 999980')
        await expect(input).toHaveValue('   ')
        await userEvent.clear(input)

        await userEvent.type(input, '0{Enter}')
        await expect(status).toHaveTextContent('page 1 · size 20 · offset 0')
        await expect(input).toHaveValue('')

        await userEvent.type(input, '2{Enter}')
        await expect(status).toHaveTextContent('page 2 · size 20 · offset 20')
        await expect(input).toHaveValue('')

        await userEvent.type(input, '3.9{Enter}')
        await expect(status).toHaveTextContent('page 3 · size 20 · offset 40')
        await expect(input).toHaveValue('')

        await userEvent.type(input, '-3{Enter}')
        await expect(status).toHaveTextContent('page 1 · size 20 · offset 0')
        await expect(input).toHaveValue('')

        await userEvent.type(input, '999999{Enter}')
        await expect(status).toHaveTextContent('page 50000 · size 20 · offset 999980')
        await expect(input).toHaveValue('')

        await userEvent.type(input, 'abc{Enter}')
        await expect(status).toHaveTextContent('page 50000 · size 20 · offset 999980')
        await expect(input).toHaveValue('abc')
    },
}

// the window follows the box the pager sits in, so a narrow box keeps only the
// current page between the jumps even on a wide screen
export const ThreeSlotsInNarrowBox: Story = {
    args: {paging: at(25_000), total: 1_000_000},
    decorators: [
        Story => (
            <div className="max-w-sm">
                <Story />
            </div>
        ),
    ],
    play: async ({canvasElement}) => {
        const nav = pagerIn(canvasElement)
        await expect(nav.getAllByRole('link', {name: /page \d+$/}).map(link => link.textContent)).toEqual(['25000'])
        await expect(nav.getAllByRole('link', {name: /5 pages$/})).toHaveLength(2)
        expectPagersFit(canvasElement)
    },
}

export const ClientCallback: Story = {
    args: {paging: at(1, 20), total: 45},
    render: args => {
        const [pg, setPg] = useState(args.paging)
        return (
            <div>
                <div data-testid="client-page">
                    page {pg.page} · size {pg.size} · offset {pg.offset}
                </div>
                <Pager {...args} paging={pg} onPageChange={setPg} />
            </div>
        )
    },
    play: async ({canvas, userEvent}) => {
        const status = canvas.getByTestId('client-page')
        await expect(status).toHaveTextContent('page 1 · size 20 · offset 0')

        const prev = canvas.getByRole('link', {name: 'previous page'})
        await expect(prev).toHaveAttribute('aria-disabled', 'true')
        fireEvent.click(prev)
        await expect(status).toHaveTextContent('page 1 · size 20 · offset 0')

        await userEvent.click(canvas.getByRole('link', {name: /page 2$/}))
        await expect(status).toHaveTextContent('page 2 · size 20 · offset 20')

        await userEvent.click(canvas.getByRole('combobox', {name: 'Rows per page'}))
        await userEvent.click(await screen.findByRole('option', {name: '50 / page'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        await expect(status).toHaveTextContent('page 1 · size 50 · offset 0')

        const next = canvas.getByRole('link', {name: 'next page'})
        await expect(next).toHaveAttribute('aria-disabled', 'true')
        fireEvent.click(next)
        await expect(status).toHaveTextContent('page 1 · size 50 · offset 0')
    },
}

export const PreservesQueryParams: Story = {
    args: {paging: at(2, 20), total: 1_000, href: '/extrinsics?pallet=Balances&page=9&size=10'},
    play: async ({canvasElement, userEvent}) => {
        const router = getRouter()
        const nav = pagerIn(canvasElement)
        await expect(nav.getByRole('link', {name: 'previous page'})).toHaveAttribute('href', '/extrinsics?pallet=Balances&page=1&size=20')
        await expect(nav.getByRole('link', {name: 'next page'})).toHaveAttribute('href', '/extrinsics?pallet=Balances&page=3&size=20')
        await expect(nav.getByRole('link', {name: 'Next 5 pages'})).toHaveAttribute('href', '/extrinsics?pallet=Balances&page=7&size=20')
        await expect(nav.getByRole('link', {name: 'last page, page 50'})).toHaveAttribute('href', '/extrinsics?pallet=Balances&page=50&size=20')

        await userEvent.click(nav.getByRole('combobox', {name: 'Rows per page'}))
        await userEvent.click(await screen.findByRole('option', {name: '50 / page'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        await expect(router.push).toHaveBeenLastCalledWith('/extrinsics?pallet=Balances&page=1&size=50', {scroll: false})

        const input = nav.getByRole('textbox', {name: 'Go to page'})
        await userEvent.type(input, '7{Enter}')
        await expect(router.push).toHaveBeenLastCalledWith('/extrinsics?pallet=Balances&page=7&size=20', {scroll: false})
    },
}

export const PastLastPage: Story = {
    parameters: {sheet: true},
    render: args => (
        <div className="space-y-4">
            <div data-case="past-single">
                <div className="text-xs font-medium text-muted-foreground">Past single page (page 5 of 1)</div>
                <Pager {...args} total={15} paging={at(5, 20)} />
            </div>
            <div data-case="past-multi">
                <div className="text-xs font-medium text-muted-foreground">Past multi-page (page 99 of 15)</div>
                <Pager {...args} total={300} paging={at(99, 20)} />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const single = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="past-single"]')!)
        await expect(single.queryByRole('link', {current: 'page'})).toBeNull()
        await expect(single.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'false')
        await expect(single.getByRole('link', {name: 'previous page'})).toHaveAttribute('href', '/blocks?page=1&size=20')
        await expect(single.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')

        const multi = pagerIn(canvasElement.querySelector<HTMLElement>('[data-case="past-multi"]')!)
        await expect(multi.queryByRole('link', {current: 'page'})).toBeNull()
        await expect(multi.getByRole('link', {name: 'previous page'})).toHaveAttribute('aria-disabled', 'false')
        await expect(multi.getByRole('link', {name: 'previous page'})).toHaveAttribute('href', '/blocks?page=15&size=20')
        await expect(multi.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        await expect(multi.getByRole('link', {name: 'Previous 5 pages'})).toHaveAttribute('href', '/blocks?page=10&size=20')
        expectPagersFit(canvasElement)
    },
}
