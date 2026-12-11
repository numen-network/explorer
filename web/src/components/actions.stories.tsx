import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {paging} from '@/lib/paging'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN} from '../../../mock/fixtures/accounts.js'
import {at, HEAD, numn, person} from '../../../mock/fixtures.js'
import {all, cardsFit, expectPagersFit} from '../../.storybook/fit'
import {urlUpdates} from '../../.storybook/url'
import ActionList, {type ActionActor, type ActionRow} from './actions'

const meta = {title: 'Pages/Referendum/Curves'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const actor = (i: number): ActionActor => {
    const acc = person(i)
    return {addr: ss58Encode(acc.id, CHAIN.ss58), acc}
}

const base = (i: number, own: string, delegated = '0') => ({
    id: `action-${i}`,
    block: HEAD - 40 * i,
    iso: at(HEAD - 40 * i),
    actor: actor(i),
    own,
    delegated,
})

// a move in percentage points as the fraction it makes of the whole
const points = (n: number): [bigint, bigint] => [BigInt(Math.round(n * 1e6)), 100_000_000n]

// every action and decision, each impact sign, moves under a hundredth of a
// point, a flat move, a row with no snapshot and lossy amounts
const EVERY_KIND: ActionRow[] = [
    {...base(0, numn(3_200_000)), kind: 'vote', decision: 'aye', impact: {approval: points(1.25), support: points(0.4)}},
    {...base(1, numn(1_234_567.891), numn(500_000)), kind: 'vote', decision: 'nay', impact: {approval: points(-2.1), support: points(0.05)}},
    {...base(2, numn(48_000)), kind: 'vote', decision: 'split', impact: {approval: points(0.001), support: points(-0.004)}},
    {...base(3, numn(9_800)), kind: 'vote', decision: 'abstain'},
    {...base(4, numn(800_000)), kind: 'remove', decision: 'aye', impact: {approval: points(-0.8), support: points(-0.3)}},
    {...base(5, numn(2_000_000), numn(150_000)), kind: 'delegate', by: actor(9), impact: {approval: points(0.5), support: points(0)}},
    {...base(6, numn(2_000_000), '0'), kind: 'undelegate', by: actor(8), impact: {approval: points(-0.5), support: points(-0.02)}},
]

const NUMN = 10n ** 18n

const REPLACED_VARIANTS: ActionRow[] = [
    {
        ...base(0, numn(800_000)),
        kind: 'vote',
        decision: 'nay',
        change: {from: {decision: 'aye', weight: 500_000n * NUMN}, to: {decision: 'nay', weight: 800_000n * NUMN}},
        impact: {approval: points(-1.5), support: points(-0.5)},
    },
    {
        ...base(1, numn(400_000)),
        kind: 'vote',
        decision: 'aye',
        change: {from: {decision: 'aye', weight: 400_000n * NUMN}, to: {decision: 'aye', weight: 400_000n * NUMN}},
        impact: {approval: points(0), support: points(0)},
    },
    {
        ...base(2, numn(500_000)),
        kind: 'vote',
        decision: 'aye',
        change: {from: {decision: 'aye', weight: 200_000n * NUMN}, to: {decision: 'aye', weight: 500_000n * NUMN}},
        impact: {approval: points(0.4), support: points(0.2)},
    },
    {
        ...base(3, numn(300_000)),
        kind: 'vote',
        decision: 'nay',
        change: {from: {decision: 'nay', weight: 900_000n * NUMN}, to: {decision: 'nay', weight: 300_000n * NUMN}},
        impact: {approval: points(0.9), support: points(0)},
    },
]

const list = (rows: ActionRow[], total = rows.length) => <ActionList rows={rows} total={total} filtered={false} paging={paging({})} href="/referendum/12?tab=curves" decimals={CHAIN.decimals} symbol={CHAIN.symbol} />

// the url the list opens on, the third page at fifty a page
const PAGE_3 = {tab: 'curves', page: '3', size: '50'}

const lastUpdate = () => urlUpdates.mock.lastCall![0]

const impacts = (root: HTMLElement) => [...root.querySelectorAll('tbody tr')].map(row => row.lastElementChild!.textContent)

async function pickOption(trigger: HTMLElement, label: string, user: Parameters<NonNullable<Story['play']>>[0]['userEvent']) {
    await user.click(trigger)
    await user.click(await within(document.body).findByRole('option', {name: label}))
    await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
}

export const ActionsEveryImpact: Story = {
    render: () => list(EVERY_KIND),
    play: all(cardsFit, async ({canvasElement}) => {
        await expect(impacts(canvasElement)).toEqual([
            'Approval +1.25%Support +0.40%',
            'Approval −2.10%Support +0.05%',
            'Approval <+0.01%Support <−0.01%',
            '—',
            'Approval −0.80%Support −0.30%',
            'Approval +0.50%Support 0.00%',
            'Approval −0.50%Support −0.02%',
        ])
    }),
}

// all four ReplacedVote branches: side flip, zero delta, positive delta and negative delta
export const ActionsReplacedVoteVariants: Story = {
    render: () => list(REPLACED_VARIANTS),
    play: all(cardsFit, async ({canvasElement}) => {
        const amountCells = [...canvasElement.querySelectorAll<HTMLElement>('tbody tr')].map(row => row.children[4] as HTMLElement)
        await expect(amountCells.map(cell => cell.textContent)).toEqual(['800K NUMNfrom Aye 500K', '400K NUMN±0', '500K NUMN+300K', '300K NUMN−600K'])
        await expect(within(amountCells[0]).getByText('Aye')).toHaveClass('text-good')
        await expect(within(amountCells[1]).getByText('±0')).toHaveClass('text-dim')
        await expect(within(amountCells[2]).getByText('+300K')).toHaveClass('text-good')
        await expect(within(amountCells[3]).getByText('−600K')).toHaveClass('text-destructive')
    }),
}

// a search goes into the url once typing pauses, as a history entry of its
// own that asks the server again and starts over at the first page
export const ActionsSearchGoesToUrl: Story = {
    render: () => list(EVERY_KIND),
    parameters: {searchParams: PAGE_3},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByPlaceholderText('Search address or identity'), 'Polaris')
        await waitFor(() => expect(urlUpdates).toHaveBeenCalledTimes(1))
        await expect(lastUpdate().queryString).toBe('?tab=curves&q=Polaris')
        await expect(lastUpdate().options).toMatchObject({history: 'push', shallow: false, scroll: false})
    },
}

// a pick goes into the url at once, along with what the search box holds
export const ActionsPickGoesToUrl: Story = {
    render: () => list(EVERY_KIND),
    parameters: {searchParams: PAGE_3},
    play: async ({canvas, userEvent}) => {
        await userEvent.type(canvas.getByPlaceholderText('Search address or identity'), 'Orbit')
        await pickOption(canvas.getAllByRole('combobox')[0], 'Delegate', userEvent)
        await waitFor(() => expect(lastUpdate().queryString).toBe('?tab=curves&q=Orbit&action=delegate'))
    },
}

// a cleared box goes into the url without waiting for a pause
export const ActionsClearGoesToUrl: Story = {
    render: () => list(EVERY_KIND),
    parameters: {searchParams: {...PAGE_3, q: 'Polaris'}},
    play: async ({canvas, userEvent}) => {
        await userEvent.clear(canvas.getByPlaceholderText('Search address or identity'))
        await waitFor(() => expect(lastUpdate().queryString).toBe('?tab=curves'), {timeout: 200})
    },
}

// sweeping every Action kind option and resetting back to All actions clears the key from the url
export const ActionsKindFilters: Story = {
    render: () => list(EVERY_KIND),
    parameters: {searchParams: PAGE_3},
    play: async ({canvas, userEvent}) => {
        const trigger = canvas.getAllByRole('combobox')[0]
        const cases: [string, string][] = [
            ['Vote', '?tab=curves&action=vote'],
            ['Remove vote', '?tab=curves&action=remove'],
            ['Delegate', '?tab=curves&action=delegate'],
            ['Undelegate', '?tab=curves&action=undelegate'],
            ['All actions', '?tab=curves'],
        ]
        for (const [label, queryString] of cases) {
            await pickOption(trigger, label, userEvent)
            await waitFor(() => expect(lastUpdate().queryString).toBe(queryString))
            await expect(trigger).toHaveTextContent(label)
        }
    },
}

// sweeping every Impact option and resetting back to All impact clears the key from the url
export const ActionsImpactFilters: Story = {
    render: () => list(EVERY_KIND),
    parameters: {searchParams: PAGE_3},
    play: async ({canvas, userEvent}) => {
        const trigger = canvas.getAllByRole('combobox')[1]
        const cases: [string, string][] = [
            ['Approval up', '?tab=curves&impact=approval-up'],
            ['Approval down', '?tab=curves&impact=approval-down'],
            ['Support up', '?tab=curves&impact=support-up'],
            ['Support down', '?tab=curves&impact=support-down'],
            ['All impact', '?tab=curves'],
        ]
        for (const [label, queryString] of cases) {
            await pickOption(trigger, label, userEvent)
            await waitFor(() => expect(lastUpdate().queryString).toBe(queryString))
            await expect(trigger).toHaveTextContent(label)
        }
    },
}

// MAX_LIST_ROWS cap boundary: 10,000 stays uncapped, 10,001 shows Latest 10,000
export const ActionsCapped: Story = {
    render: () => (
        <div className="space-y-6">
            {list(EVERY_KIND, 10_000)}
            {list(EVERY_KIND, 10_001)}
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const pagers = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=pagination]')]
        await expect(pagers).toHaveLength(2)
        await expect(within(pagers[0]).queryByText('Latest 10,000')).toBeNull()
        await expect(within(pagers[1]).getByText('Latest 10,000')).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}
