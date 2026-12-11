import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen, waitFor, within} from 'storybook/test'
import {expectFits, expectInContentBox, filterChips, filterOptions} from '../../.storybook/fit'
import {DirectionFilter, FilterChip, FilterRow, FilterSelect, StatusDot} from './pills'

const meta = {title: 'Components/Pills'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const EveryChipForm: Story = {
    render: () => (
        <div className="flex flex-wrap items-center gap-2">
            <FilterChip label="All" href="/extrinsics" active />
            <FilterChip label="Balances" href="/extrinsics?pallet=Balances" active={false} />
            <FilterChip label="Identity" count={0} href="/extrinsics?pallet=Identity" active={false} />
            <FilterChip label="Referenda" count={1} href="/extrinsics?pallet=Referenda" active={false} />
            <FilterChip label="System" count={1_234_567} href="/extrinsics?pallet=System" active={false} />
            <FilterChip label="ConvictionVoting" count={98_765} href="/extrinsics?pallet=ConvictionVoting" active />
        </div>
    ),
    play: async ({canvas}) => {
        expect(
            canvas.getAllByRole('link').map(link => ({
                text: [...link.childNodes].map(node => node.textContent).join(' '),
                href: link.getAttribute('href'),
                variant: link.dataset.variant,
            }))
        ).toEqual([
            {text: 'All', href: '/extrinsics', variant: 'solid'},
            {text: 'Balances', href: '/extrinsics?pallet=Balances', variant: 'idle'},
            {text: 'Identity 0', href: '/extrinsics?pallet=Identity', variant: 'idle'},
            {text: 'Referenda 1', href: '/extrinsics?pallet=Referenda', variant: 'idle'},
            {text: 'System 1,234,567', href: '/extrinsics?pallet=System', variant: 'idle'},
            {text: 'ConvictionVoting 98,765', href: '/extrinsics?pallet=ConvictionVoting', variant: 'solid'},
        ])
    },
}

const TRACKS = ['Root', 'Runtime Upgrade', 'Wish For Change', 'Identity Admin', 'Referendum Canceller', 'Referendum Killer', 'Small Spender', 'Medium Spender', 'Big Spender']
const href = (v: string) => `?value=${encodeURIComponent(v)}`
const perTrack = (counts: Record<string, number>) => Object.fromEntries(TRACKS.map(t => [t, counts[t] ?? 0]))

export const FilterChipsWrapping: Story = {
    render: () => (
        <div className="space-y-4">
            <div data-section="chips" className="flex max-w-sm flex-wrap items-center gap-2">
                <FilterChip label="All" href="/governance?tab=referenda" active={false} />
                {TRACKS.map((label, i) => (
                    <FilterChip key={label} label={label} href={`/governance?tab=referenda&track=${i}`} active={label === 'Medium Spender'} />
                ))}
            </div>
            <div data-section="row" className="max-w-sm">
                <FilterRow label="Track" values={TRACKS} counts={Object.fromEntries(TRACKS.map((t, i) => [t, (i + 1) * 3]))} value="Medium Spender" href={href} />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const section of ['chips', 'row']) {
            const box = canvasElement.querySelector<HTMLElement>(`[data-section="${section}"]`)!
            expectFits(box)
            const links = within(box).getAllByRole('link')
            const lines = new Set(links.map(link => Math.round(link.getBoundingClientRect().top)))
            expect(lines.size).toBeGreaterThan(1)
            expect(links.filter(link => link.dataset.variant === 'solid').map(link => link.firstChild?.textContent)).toEqual(['Medium Spender'])
        }
    },
}

export const DirectionFilterStates: Story = {
    render: () => (
        <div className="space-y-2">
            <DirectionFilter value="" href={href} />
            <DirectionFilter value="in" href={href} />
            <DirectionFilter value="out" href={href} />
        </div>
    ),
    play: async ({canvas}) => {
        const rows = canvas.getAllByText('Direction').map(el => el.parentElement!)
        expect(rows.map(r => filterChips(r, 'Direction'))).toEqual([
            ['[All]', 'IN', 'OUT'],
            ['All', '[IN]', 'OUT'],
            ['All', 'IN', '[OUT]'],
        ])
    },
}

export const FilterRowStates: Story = {
    render: () => (
        <div className="space-y-3">
            <div data-case="plain">
                <FilterRow label="Direction" values={['out', 'in']} labelOf={d => (d === 'out' ? 'Out' : 'In')} value="" href={href} />
            </div>
            <div data-case="counts">
                <FilterRow label="Kind" values={['Local', 'Spend']} counts={{Local: 13, Spend: 0}} value="" href={href} />
            </div>
            <div data-case="active-zero">
                <FilterRow label="Status" values={['Paid', 'Awarded', 'Payment failed']} counts={{Paid: 7, Awarded: 0, 'Payment failed': 0}} value="Payment failed" href={href} />
            </div>
            <div data-case="only-all">
                <FilterRow label="Kind" values={['Local', 'Spend']} counts={{Local: 0, Spend: 0}} value="" href={href} />
            </div>
            <div data-case="all-zero">
                <FilterRow label="Kind" values={['Local', 'Spend']} counts={{Local: 0, Spend: 0}} allCount={0} value="" href={href} />
            </div>
            <div data-case="all-counted">
                <FilterRow label="Track" values={TRACKS} counts={perTrack({'Small Spender': 18, 'Medium Spender': 1_234_567})} allCount={1_234_585} value="" href={href} />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const row = (key: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${key}"]`)!
        expect(filterChips(row('plain'), 'Direction')).toEqual(['[All]', 'Out', 'In'])
        expect(filterChips(row('counts'), 'Kind')).toEqual(['[All]', 'Local 13'])
        expect(filterChips(row('active-zero'), 'Status')).toEqual(['All', 'Paid 7', '[Payment failed 0]'])
        expect(filterChips(row('only-all'), 'Kind')).toEqual(['[All]'])
        expect(filterChips(row('all-zero'), 'Kind')).toEqual(['[All 0]'])
        expect(filterChips(row('all-counted'), 'Track')).toEqual(['[All 1,234,585]', 'Small Spender 18', 'Medium Spender 1,234,567'])
    },
}

const ASSET_LABELS: Record<string, string> = {numn: 'NUMN', wtmr: 'WTMR', custom: 'Custom'}

export const FilterSelectStates: Story = {
    render: () => (
        <div className="space-y-3">
            <div data-case="plain">
                <FilterSelect label="Track" values={TRACKS} value="" href={href} />
            </div>
            <div data-case="counts">
                <FilterSelect label="Kind" values={['Local', 'Spend']} counts={{Local: 13, Spend: 0}} value="" href={href} />
            </div>
            <div data-case="active-zero">
                <FilterSelect label="Status" values={['Paid', 'Awarded', 'Payment failed']} counts={{Paid: 7}} value="Payment failed" href={href} />
            </div>
            <div data-case="all-zero">
                <FilterSelect label="Kind" values={['Local', 'Spend']} counts={{Local: 0, Spend: 0}} allCount={0} value="" href={href} />
            </div>
            <div data-case="all-counted">
                <FilterSelect label="Track" values={TRACKS} counts={perTrack({'Small Spender': 18, 'Medium Spender': 1_234_567})} allCount={1_234_585} value="" href={href} />
            </div>
            <div data-case="rich">
                <FilterSelect
                    label="Asset"
                    all={false}
                    values={['numn', 'wtmr', 'custom']}
                    value="wtmr"
                    href={href}
                    labelOf={v => ASSET_LABELS[v] ?? v}
                    iconOf={v => (v === 'custom' ? undefined : <StatusDot tone={v === 'numn' ? 'pos' : 'warn'} />)}
                    noteOf={v => (v === 'wtmr' ? '0xa179…a2e9' : undefined)}
                />
            </div>
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const row = (key: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${key}"]`)!
        expect(await filterOptions(row('plain'), 'Track')).toEqual(['[All]', ...TRACKS])
        expect(await filterOptions(row('counts'), 'Kind')).toEqual(['[All]', 'Local 13', 'Spend 0'])
        expect(await filterOptions(row('active-zero'), 'Status')).toEqual(['All', 'Paid 7', 'Awarded 0', '[Payment failed 0]'])
        expect(await filterOptions(row('all-zero'), 'Kind')).toEqual(['[All 0]', 'Local 0', 'Spend 0'])
        expect(await filterOptions(row('all-counted'), 'Track')).toEqual([
            '[All 1,234,585]',
            'Root 0',
            'Runtime Upgrade 0',
            'Wish For Change 0',
            'Identity Admin 0',
            'Referendum Canceller 0',
            'Referendum Killer 0',
            'Small Spender 18',
            'Medium Spender 1,234,567',
            'Big Spender 0',
        ])

        const rich = row('rich')
        expect(await filterOptions(rich, 'Asset')).toEqual(['NUMN', '[WTMR 0xa179…a2e9]', 'Custom'])
        const trigger = within(rich).getByRole('combobox', {name: 'Asset'})
        expect(trigger).toHaveTextContent(/^WTMR0xa179…a2e9$/)
        expect(trigger.querySelector('.bg-warn')).not.toBeNull()

        await userEvent.click(trigger)
        const list = await screen.findByRole('listbox')
        const options = within(list).getAllByRole('option')
        expect(options.map(option => option.lastElementChild!.firstElementChild!.querySelector('span')?.className ?? null)).toEqual([
            expect.stringContaining('bg-good'),
            expect.stringContaining('bg-warn'),
            null,
        ])
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    },
}

export const FilterSelectOpen: Story = {
    render: () => <FilterSelect label="Track" values={TRACKS} counts={perTrack({'Small Spender': 18, 'Medium Spender': 15, 'Big Spender': 12})} allCount={45} value="Medium Spender" href={href} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        await waitFor(() => expect(screen.getByRole('option', {name: /^Medium Spender/, selected: true})).toBeVisible())
    },
}

export const FilterSelectPicksOption: Story = {
    render: () => <FilterSelect label="Track" values={TRACKS} counts={perTrack({'Small Spender': 18, 'Medium Spender': 15, 'Big Spender': 12})} allCount={45} value="Medium Spender" href={href} />,
    play: async ({canvas, userEvent}) => {
        const router = getRouter()
        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        await userEvent.click(await screen.findByRole('option', {name: /^Big Spender/}))
        await expect(router.push).toHaveBeenLastCalledWith(href('Big Spender'), {scroll: false})
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())

        await userEvent.click(canvas.getByRole('combobox', {name: 'Track'}))
        await userEvent.click(await screen.findByRole('option', {name: /^All/}))
        await expect(router.push).toHaveBeenLastCalledWith(href(''), {scroll: false})
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    },
}

const triggerWidths = (root: HTMLElement) => within(root).getAllByRole('combobox').map(trigger => trigger.getBoundingClientRect().width)

const METHODS = ['set', 'place_decision_deposit', 'refund_submission_deposit']

// the trigger stays as wide as its longest label across picked values and shared fit lists
export const FilterSelectSteadyWidth: Story = {
    render: () => (
        <div className="space-y-4">
            <div data-section="picked" className="space-y-2">
                <FilterSelect label="Track" values={TRACKS} value="" href={href} />
                <FilterSelect label="Track" values={TRACKS} value="Referendum Canceller" href={href} />
            </div>
            <div data-section="fit" className="space-y-2">
                <FilterSelect label="Method" values={METHODS.slice(0, 1)} value="" href={href} fit={METHODS} />
                <FilterSelect label="Method" values={METHODS.slice(1)} value="refund_submission_deposit" href={href} fit={METHODS} />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const [all, longest] = triggerWidths(canvasElement.querySelector<HTMLElement>('[data-section="picked"]')!)
        await expect(all).toBe(longest)
        const [short, long] = triggerWidths(canvasElement.querySelector<HTMLElement>('[data-section="fit"]')!)
        await expect(short).toBe(long)
    },
}

// a box narrower than the longest label squeezes the trigger, the label cut short
export const FilterSelectNarrow: Story = {
    render: () => (
        <div className="max-w-48">
            <FilterSelect label="Method" values={METHODS} value="refund_submission_deposit" href={href} />
        </div>
    ),
    play: async ({canvas}) => {
        const trigger = canvas.getByRole('combobox', {name: 'Method'})
        expectInContentBox(trigger.parentElement!, trigger)
    },
}

const DOT_TONES = [
    ['pos', 'bg-good'],
    ['warn', 'bg-warn'],
    ['neg', 'bg-destructive'],
    ['idle', 'bg-dim'],
] as const

export const EveryDotTone: Story = {
    render: () => (
        <div className="flex flex-col gap-2 text-xs">
            {DOT_TONES.map(([tone]) => (
                <span key={tone} data-tone={tone} className="flex items-center gap-1.5">
                    <StatusDot tone={tone} />
                    {tone}
                </span>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [tone, cls] of DOT_TONES) {
            expect(canvasElement.querySelector(`[data-tone="${tone}"] > span`)).toHaveClass(cls)
        }
    },
}
