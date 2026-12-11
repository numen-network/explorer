import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {all, cardsFit, expectFits, expectOneLine, progressIn, tileText, type Play} from '../../.storybook/fit'
import {CHAIN} from '../../../mock/fixtures/accounts.js'
import {numn} from '../../../mock/fixtures.js'
import Approx from './Approx'
import StatTile, {type StatChip} from './StatTile'
import {Progress} from './ui/progress'

const meta = {
    title: 'Components/StatTile',
    component: StatTile,
    args: {label: 'Referenda', value: '12'},
    // the home page grid, so a tile takes the width it gets there
    decorators: [
        Story => (
            <div className="@container">
                <div className="grid grid-cols-1 gap-4 @min-[528px]:grid-cols-2 @min-[800px]:grid-cols-3 @min-[1072px]:grid-cols-4 @min-[1344px]:grid-cols-5">
                    <Story />
                </div>
            </div>
        ),
    ],
} satisfies Meta<typeof StatTile>
export default meta
type Story = StoryObj<typeof meta>

const chips = (...list: [text: StatChip['text'], note: string, tone: StatChip['tone']][]): StatChip[] => list.map(([text, note, tone]) => ({text, note, tone}))

export const Variants: Story = {
    render: () => (
        <>
            <StatTile label="Referenda" value="12" />
            <StatTile label="Signed extrinsics" value="89,062" href="/charts/extrinsics-total" />
            <StatTile label="Transfers" value="30,411" href="/charts/transfers-total" chips={chips(['+401', '24h', 'pos'], ['+11.4K', '30d', 'pos'])} />
            <StatTile
                label="Treasury pot"
                value={<Approx planck={numn(549_923_456)} decimals={CHAIN.decimals} symbol={CHAIN.symbol} />}
                href="/charts/treasury"
                chips={chips(
                    [<Approx planck={`-${numn(528.4012)}`} decimals={CHAIN.decimals} move />, '24h', 'neg'],
                    [<Approx planck={`-${numn(70_000)}`} decimals={CHAIN.decimals} move />, '30d', 'neg']
                )}
            />
            <StatTile label="Difficulty" value="5.11B" href="/charts/difficulty" chips={chips(['−0.21%', '24h', 'neg'], ['+5.83%', '30d', 'pos'])} />
            <StatTile label="Average difficulty" value="3.68B" href="/charts/difficulty" chips={chips(['0.00%', '24h', 'idle'], ['—', '30d', 'idle'])} />
            <StatTile label="Usernames" value="7" chips={chips(['5', 'active', 'pos'], ['1', 'pending', 'idle'], ['1', 'unbinding', 'warn'])} />
            <StatTile label="Miners" value="23" href="/charts/miners" chips={chips(['43', '30d', 'idle'], ['54', 'total', 'idle'])} />
            <StatTile label="Runtime" value="v10200" chips={chips(['18', 'pallets', 'fg'], ['4', 'upgrades', 'primary'])} />
            <StatTile label="EVM txs" value="0" href="/charts/evm-transactions" chips={chips(['0', '24h', 'idle'], ['0', '30d', 'idle'])} />
            <StatTile label="Hashrate" value="—" href="/charts/difficulty" chips={chips(['—', '24h', 'idle'], ['—', '30d', 'idle'])} />
        </>
    ),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const links = canvas.getAllByRole('link')
        expect(links.map(a => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([
            ['Signed extrinsics', '/charts/extrinsics-total'],
            ['Transfers', '/charts/transfers-total'],
            ['Treasury pot', '/charts/treasury'],
            ['Difficulty', '/charts/difficulty'],
            ['Average difficulty', '/charts/difficulty'],
            ['Miners', '/charts/miners'],
            ['EVM txs', '/charts/evm-transactions'],
            ['Hashrate', '/charts/difficulty'],
        ])

        // the jump arrow shares a nowrap span and horizontal line with the last word of every linked label
        for (const link of links) {
            const tail = link.querySelector<HTMLElement>('span.whitespace-nowrap')!
            expectOneLine(tail)
            const word = document.createRange()
            word.selectNodeContents(tail.firstChild!)
            const wordRect = word.getBoundingClientRect()
            const iconRect = tail.querySelector('svg')!.getBoundingClientRect()
            expect(Math.abs(iconRect.top + iconRect.height / 2 - (wordRect.top + wordRect.height / 2))).toBeLessThanOrEqual(4)
        }

        const chipTone = (text: string) =>
            [...canvasElement.querySelectorAll('[data-slot=card-content] > span')].find(span => span.textContent === text)?.firstElementChild?.className
        expect(chipTone('+401 · 24h')).toBe('text-good')
        expect(chipTone('−0.21% · 24h')).toBe('text-destructive')
        expect(chipTone('1 · unbinding')).toBe('text-warn')
        expect(chipTone('4 · upgrades')).toBe('text-primary')
        expect(chipTone('18 · pallets')).toBe('text-foreground')
        expect(chipTone('0.00% · 24h')).toBe('text-dim')
    }),
}

// the widest chips a home page tile can print keep to one line at the grid's 256px budget
export const WidestChips: Story = {
    args: {
        label: 'Active issuance',
        value: <Approx planck={numn(65_589_123)} decimals={CHAIN.decimals} symbol={CHAIN.symbol} />,
        href: '/charts/active-issuance',
        className: 'sm:[--card-spacing:--spacing(4)]',
        chips: chips([<Approx planck={numn(600_012_345)} decimals={CHAIN.decimals} move />, '24h', 'pos'], [<Approx planck={numn(600_012_345)} decimals={CHAIN.decimals} move />, '30d', 'pos']),
    },
    decorators: [
        Story => (
            <div className="col-span-full max-w-[256px]">
                <Story />
            </div>
        ),
    ],
    play: async ({canvasElement}) => {
        await document.fonts.ready
        const tile = canvasElement.querySelector('[data-slot=card]')!
        const chipTops = [...tile.querySelectorAll('[data-slot=card-content] > span')].map(chip => Math.round(chip.getBoundingClientRect().top))
        await expect(chipTops.length).toBe(2)
        if (tile.getBoundingClientRect().width >= 256) await expect(new Set(chipTops).size).toBe(1)
    },
}

export const LinkedChips: Story = {
    args: {
        label: 'Ongoing',
        value: '5',
        chips: [
            {text: '1', note: 'confirming', tone: 'primary', href: '/governance?status=Confirming'},
            {text: '1', note: 'deciding', tone: 'primary', href: '/governance?status=Deciding'},
            {text: '1', note: 'preparing', tone: 'warn', href: '/governance?status=Preparing'},
            {text: '0', note: 'queueing', tone: 'idle', href: '/governance?status=Queueing'},
            {text: '2', note: 'awaiting deposit', tone: 'warn', href: '/governance?status=WaitingForDeposit'},
        ],
    },
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const links = canvas.getAllByRole('link')
        expect(links.map(a => [a.textContent, a.getAttribute('href')])).toEqual([
            ['1 · confirming', '/governance?status=Confirming'],
            ['1 · deciding', '/governance?status=Deciding'],
            ['1 · preparing', '/governance?status=Preparing'],
            ['0 · queueing', '/governance?status=Queueing'],
            ['2 · awaiting deposit', '/governance?status=WaitingForDeposit'],
        ])
        expectOneLine(...canvasElement.querySelectorAll('[data-slot=card-content] > a'))
    }),
}

// a figure too long for the tile wraps between its digit groups, never inside one
const groupsWhole: Play = async ({canvasElement}) => {
    const groups = [...canvasElement.querySelector('[data-slot=card-title]')!.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && /^\d+$/.test(node.textContent!))
    expect(groups.length).toBeGreaterThan(1)
    for (const group of groups) {
        const range = document.createRange()
        range.selectNodeContents(group)
        expect({group: group.textContent, lines: new Set([...range.getClientRects()].map(r => Math.round(r.top))).size}).toEqual({group: group.textContent, lines: 1})
    }
}

export const LongValue: Story = {
    args: {label: 'Total supply', value: <Approx planck={((1n << 256n) - 1n).toString()} decimals={18} symbol="TEST" breakable />},
    play: all(cardsFit, groupsWhole),
}

const figureTops = (root: HTMLElement) => [...root.querySelectorAll('[data-slot=card-title]')].map(t => Math.round(t.getBoundingClientRect().top))

const oneLine = (root: HTMLElement) => {
    for (const t of root.querySelectorAll<HTMLElement>('[data-slot=card-title]')) expect(t.getBoundingClientRect().height).toBeLessThanOrEqual(parseFloat(getComputedStyle(t).lineHeight))
}

const IDENTITY_CHIPS = chips(['2', 'verified', 'pos'], ['5', 'unverified', 'idle'], ['0', 'flagged', 'neg'])

// a beside stat shares the row when room allows and drops below whole when squeezed
export const BesideStat: Story = {
    render: () => (
        <div className="col-span-full flex flex-col gap-4">
            <div data-case="inline" className="max-w-72">
                <StatTile label="Direct identities" value="7" beside={[{label: 'Sub identities', value: '4'}]} chips={IDENTITY_CHIPS} />
            </div>
            <div data-case="wrapped" className="max-w-56">
                <StatTile label="Direct identities" value="2,147,483,647" beside={[{label: 'Sub identities', value: '1,000,000'}]} chips={IDENTITY_CHIPS} />
            </div>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const inline = canvasElement.querySelector<HTMLElement>('[data-case=inline]')!
        const [inlineMain, inlineBeside] = figureTops(inline)
        expect(inlineBeside).toBe(inlineMain)
        oneLine(inline)

        const wrapped = canvasElement.querySelector<HTMLElement>('[data-case=wrapped]')!
        const [wrappedMain, wrappedBeside] = figureTops(wrapped)
        expect(wrappedBeside).toBeGreaterThan(wrappedMain)
        oneLine(wrapped)
    }),
}

const MAIN_TIP = 'Blocks authored by this miner across all eras'
const BESIDE_TIP = "Production rewards plus the miner's share of fees and tips"

// main and beside stats can both carry a chart link and a question mark note
export const StatTips: Story = {
    render: () => (
        <div className="col-span-full max-w-md">
            <StatTile
                label="Blocks produced"
                value="1,204"
                href="/charts/blocks-produced"
                tip={MAIN_TIP}
                beside={[{label: 'Cumulative rewards', value: '12,840.5 NUMN', href: '/charts/miner-income', tip: BESIDE_TIP}]}
            />
        </div>
    ),
    play: all(cardsFit, async ({canvas, userEvent}) => {
        expect(canvas.getByRole('link', {name: 'Blocks produced'})).toHaveAttribute('href', '/charts/blocks-produced')
        expect(canvas.getByRole('link', {name: 'Cumulative rewards'})).toHaveAttribute('href', '/charts/miner-income')

        const mainHelp = canvas.getByLabelText(MAIN_TIP)
        await userEvent.hover(mainHelp)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(MAIN_TIP)
        await userEvent.unhover(mainHelp)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const besideHelp = canvas.getByLabelText(BESIDE_TIP)
        await userEvent.hover(besideHelp)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(BESIDE_TIP)
        await userEvent.unhover(besideHelp)
    }),
}

// even shares width from sm up and stacks below it, row stays one line at every width, pairs sits two to a line below sm
export const MultiFigureLayouts: Story = {
    render: () => (
        <div className="col-span-full space-y-4">
            <div data-case="even" className="max-w-xl">
                <StatTile label="In lock" value="700,000 NUMN" beside={[{label: 'Still vesting across schedules', value: '520,000 NUMN'}, {label: 'Releasable by vest', value: '180,000 NUMN'}]} even />
            </div>
            <div data-case="row" className="max-w-sm">
                <StatTile label="Deployed contracts" value="128" beside={[{label: 'Yesterday', value: '4'}, {label: 'Verified source', value: '92'}]} row />
            </div>
            <div data-case="pairs">
                <StatTile label="All votes" value="12" beside={[{label: 'Active', value: '2'}, {label: 'Participation rate', value: '63.15%'}, {label: 'Total locked', value: '250,000 NUMN'}]} pairs />
            </div>
            <div data-case="grid">
                <StatTile
                    label="Status"
                    value="Active"
                    beside={[
                        {label: 'Locked', value: '100M NUMN'},
                        {label: 'Lock expiry', value: 'Auto-renews'},
                        {label: 'Rejoin after', value: '#1,012,000'},
                        {label: 'Offline (30d)', value: '0'},
                        {label: 'Equivocations (30d)', value: '1'},
                        {label: 'Last active session', value: '#16,666'},
                    ]}
                    grid
                />
            </div>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const wide = matchMedia('(min-width: 40rem)').matches

        const even = canvasElement.querySelector<HTMLElement>('[data-case=even]')!
        const evenTitles = [...even.querySelectorAll<HTMLElement>('[data-slot=card-title]')]
        const evenTops = new Set(figureTops(even))
        if (wide) {
            expect(evenTops.size).toBe(1)
            const widths = evenTitles.map(t => t.parentElement!.getBoundingClientRect().width)
            expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1)
        } else {
            expect(evenTops.size).toBe(3)
        }

        const row = canvasElement.querySelector<HTMLElement>('[data-case=row]')!
        expect(new Set(figureTops(row)).size).toBe(1)
        const rowWidths = [...row.querySelectorAll<HTMLElement>('[data-slot=card-title]')].map(t => t.parentElement!.getBoundingClientRect().width)
        expect(Math.max(...rowWidths) - Math.min(...rowWidths)).toBeLessThan(1)

        const pairs = canvasElement.querySelector<HTMLElement>('[data-case=pairs]')!
        expect(new Set(figureTops(pairs)).size).toBe(wide ? 1 : 2)

        const grid = canvasElement.querySelector<HTMLElement>('[data-case=grid]')!
        expectFits(...grid.querySelectorAll('[data-slot=card-title]'))
    }),
}

export const ProgressFoot: Story = {
    args: {
        label: 'Spend period',
        value: (
            <>
                6h 13m<span className="font-normal text-dim"> / 1d</span>
            </>
        ),
        foot: (
            <div className="flex items-center gap-3">
                <Progress value={74.07} className="h-1.5 min-w-10 flex-1" />
                <span className="shrink-0 font-mono text-muted-foreground">
                    74.07% <span className="text-dim">· #1,002,240</span>
                </span>
            </div>
        ),
    },
    play: all(cardsFit, async ({canvasElement}) => {
        expect(tileText(canvasElement, 'Spend period')).toEqual(['Spend period', '6h 13m / 1d', '74.07% · #1,002,240'])
        expect(progressIn(canvasElement)).toEqual([74.07])
    }),
}
