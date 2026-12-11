import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import TimeAgo from './TimeAgo'

const NOW = Date.parse('2026-09-30T12:00:00.000Z')
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString()

const meta = {
    title: 'Components/TimeAgo',
    beforeEach: () => {
        const realNow = Date.now
        Date.now = () => NOW
        return () => {
            Date.now = realNow
        }
    },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const CASES: [label: string, iso: string, expected: string][] = [
    ['clock ahead of the block', ago(-90), '0s ago'],
    ['just now', ago(0), '0s ago'],
    ['seconds', ago(42), '42s ago'],
    ['59 seconds', ago(59), '59s ago'],
    ['1 minute cutoff', ago(60), '1m ago'],
    ['minutes', ago(17 * 60), '17m ago'],
    ['59 minutes', ago(3599), '59m ago'],
    ['1 hour cutoff', ago(3600), '1h ago'],
    ['hours', ago(5 * 3600), '5h ago'],
    ['23 hours', ago(86399), '23h ago'],
    ['1 day cutoff', ago(86400), '1d ago'],
    ['days', ago(12 * 86400), '12d ago'],
    ['years in days', ago(800 * 86400), '800d ago'],
]

export const EveryRange: Story = {
    render: () => (
        <dl className="grid max-w-80 grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
            {CASES.map(([label, iso]) => (
                <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-mono">
                        <TimeAgo iso={iso} />
                    </dd>
                </div>
            ))}
        </dl>
    ),
    play: async ({canvasElement}) => {
        const got = [...canvasElement.querySelectorAll('dd')].map(dd => dd.textContent)
        await expect(got).toEqual(CASES.map(([, , text]) => text))
    },
}
