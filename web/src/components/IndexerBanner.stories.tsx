import type {Decorator, Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, mocked, spyOn, waitFor, within} from 'storybook/test'
import {HEAD, chainInfo} from '../../../mock/fixtures.js'
import {expectFits} from '../../.storybook/fit'
import IndexerBanner from './IndexerBanner'
import SearchBar from './SearchBar'

const FIXED_NOW = Date.parse('2026-10-01T12:00:00Z')
const ago = (seconds: number) => new Date(FIXED_NOW - seconds * 1000).toISOString()
const heads = (indexed: number, best: number, indexedAt: string | null) => ({best, finalized: indexed, indexed, indexedAt})

// the layout puts the banner under the search bar, which keeps a live-poll story from rendering blank once cleared
const underSearchBar: Decorator = Story => (
    <div>
        <div className="mt-5">
            <SearchBar />
        </div>
        <Story />
    </div>
)

const meta = {
    title: 'Components/IndexerBanner',
    component: IndexerBanner,
    beforeEach: () => {
        const realNow = Date.now
        Date.now = () => FIXED_NOW
        return () => {
            Date.now = realNow
        }
    },
} satisfies Meta<typeof IndexerBanner>
export default meta
type Story = StoryObj<typeof IndexerBanner>

interface BannerCase {
    label: string
    indexed: number
    best: number
    age: number | null
    blockTime?: number
    expected: string | null
}

const SYNC_AND_BEHIND_CASES: BannerCase[] = [
    {label: 'In sync', indexed: HEAD, best: HEAD, age: 4, expected: null},
    {label: 'At 10-block threshold', indexed: HEAD, best: HEAD + 10, age: 4, expected: null},
    {label: '11 blocks behind', indexed: HEAD, best: HEAD + 11, age: 4, expected: 'Indexer is 11 blocks behind the chain head at #1,000,011.'},
    {label: 'Behind and stalled (behind wins)', indexed: HEAD, best: HEAD + 11, age: 300, expected: 'Indexer is 11 blocks behind the chain head at #1,000,011.'},
    {label: 'Behind by 4,000 blocks', indexed: HEAD, best: HEAD + 4_000, age: 4, expected: 'Indexer is 4,000 blocks behind the chain head at #1,004,000.'},
    {label: 'Far behind from genesis', indexed: 12, best: HEAD, age: 4, expected: 'Indexer is 999,988 blocks behind the chain head at #1,000,000.'},
    {label: 'Only genesis indexed', indexed: 0, best: 3, age: null, expected: null},
    {label: 'Only genesis indexed, far behind', indexed: 0, best: HEAD, age: null, expected: 'Indexer is 1,000,000 blocks behind the chain head at #1,000,000.'},
]

const STALLED_CASES: BannerCase[] = [
    {label: '120s at 10s block time (at floor)', indexed: HEAD, best: HEAD, age: 120, blockTime: 10, expected: null},
    {label: '121s at 10s block time (past floor)', indexed: HEAD, best: HEAD, age: 121, blockTime: 10, expected: 'No new block indexed for 2 minutes. The chain or the indexer has stopped.'},
    {label: '150s at 20s block time (under factor)', indexed: HEAD, best: HEAD, age: 150, blockTime: 20, expected: null},
    {label: '200s at 20s block time (at factor)', indexed: HEAD, best: HEAD, age: 200, blockTime: 20, expected: null},
    {label: '201s at 20s block time (past factor)', indexed: HEAD, best: HEAD, age: 201, blockTime: 20, expected: 'No new block indexed for 3 minutes. The chain or the indexer has stopped.'},
    {label: '7,199s (last second of minutes)', indexed: HEAD, best: HEAD, age: 7_199, blockTime: 10, expected: 'No new block indexed for 119 minutes. The chain or the indexer has stopped.'},
    {label: '7,200s (switches to hours)', indexed: HEAD, best: HEAD, age: 7_200, blockTime: 10, expected: 'No new block indexed for 2 hours. The chain or the indexer has stopped.'},
    {label: '172,799s (last second of hours)', indexed: HEAD, best: HEAD, age: 172_799, blockTime: 10, expected: 'No new block indexed for 47 hours. The chain or the indexer has stopped.'},
    {label: '172,800s (switches to days)', indexed: HEAD, best: HEAD, age: 172_800, blockTime: 10, expected: 'No new block indexed for 2 days. The chain or the indexer has stopped.'},
]

const sheet = (cases: BannerCase[]): Story => ({
    render: () => (
        <div className="space-y-4">
            {cases.map(c => (
                <div key={c.label} data-testid={c.label} className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground">{c.label}</div>
                    <IndexerBanner rendered={heads(c.indexed, c.best, c.age == null ? null : ago(c.age))} renderedAt={FIXED_NOW} blockTime={c.blockTime ?? chainInfo.blockTime} />
                </div>
            ))}
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        for (const c of cases) {
            const alert = within(canvas.getByTestId(c.label)).queryByRole('alert')
            if (c.expected == null) expect(alert).toBeNull()
            else await expect(alert).toHaveTextContent(c.expected)
        }
        expectFits(canvasElement.firstElementChild!, ...canvasElement.querySelectorAll('[data-testid]'), ...canvasElement.querySelectorAll('[role=alert]'))
    },
})

export const SyncAndBehindStates: Story = sheet(SYNC_AND_BEHIND_CASES)

export const StalledDurations: Story = sheet(STALLED_CASES)

// the layout renders once per visit, the banner leaves once a poll finds the index caught up
export const ClearsOnPoll: Story = {
    decorators: [underSearchBar],
    render: args => <IndexerBanner {...args} rendered={heads(HEAD, HEAD + 4_000, ago(4))} renderedAt={FIXED_NOW} />,
    args: {blockTime: 0.02},
    beforeEach: () => {
        spyOn(globalThis, 'fetch')
        mocked(globalThis.fetch).mockImplementation(async () => Response.json(heads(HEAD + 4_000, HEAD + 4_000, ago(1))))
        return () => mocked(globalThis.fetch).mockRestore()
    },
    play: async ({canvas}) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Indexer is 4,000 blocks behind the chain head at #1,004,000.')
        await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull())
    },
}
