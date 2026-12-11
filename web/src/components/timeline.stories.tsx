import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectFits, expectTimesFit, expectWholeWords} from '../../.storybook/fit'
import {CROSS, RING, StepLinks, TICK, TimelineItem, TimelineList, TimelineRows} from './timeline'

const NOW = Date.parse('2026-10-05T12:00:00.000Z')
const ISO = '2026-09-30T12:00:00.000Z'

const meta = {
    title: 'Components/Timeline',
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

export const Empty: Story = {
    render: () => <TimelineList empty>{null}</TimelineList>,
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvasElement.querySelectorAll('li')).toHaveLength(0)
    },
}

const DETAIL_ROWS: [string, string][] = [
    ['Ayes', '3,200,000 NUMN'],
    ['Nays', '400,000 NUMN'],
    ['Proposal hash', '0x' + 'a1'.repeat(32)],
]

const TONE_CLASSES: [string, string][] = [
    ['bg-background', 'text-muted-foreground'],
    ['bg-primary-soft', 'text-primary'],
    ['bg-warn-soft', 'text-warn'],
    ['bg-good-soft', 'text-good'],
    ['bg-destructive-soft', 'text-destructive'],
]

// all five tones, a step with no timestamp, full-width timestamps, and a step
// carrying detail rows beside its timestamp
export const StepsAndDetails: Story = {
    render: () => (
        <TimelineList>
            <TimelineItem tone="idle" icon={RING} title="Submitted" />
            <TimelineItem tone="primary" icon={RING} title="Deciding" iso={ISO} />
            <TimelineItem tone="warn" icon={RING} title="Confirming" iso={ISO} />
            <TimelineItem tone="pos" icon={TICK} title="Approved" iso={ISO} detail={<TimelineRows rows={DETAIL_ROWS} />} />
            <TimelineItem tone="neg" icon={CROSS} title="Killed" iso={ISO} />
        </TimelineList>
    ),
    play: async ({canvasElement}) => {
        const steps = [...canvasElement.querySelectorAll('li')]
        await expect(steps).toHaveLength(5)
        for (const [i, [bg, fg]] of TONE_CLASSES.entries()) {
            const dot = steps[i].firstElementChild!
            await expect(dot).toHaveClass(bg, fg)
        }

        // the first step omits iso and renders no timestamp controls
        await expect(steps[0].textContent).toBe('Submitted')
        await expect(steps[0].querySelector('button[aria-label="Switch timezone"]')).toBeNull()

        expectTimesFit(canvasElement)

        const detail = [...steps[3].querySelectorAll('dl > div')].map(row => [row.querySelector('dt')!.textContent, row.querySelector('dd')!.textContent])
        await expect(detail).toEqual(DETAIL_ROWS)
        expectFits(...steps[3].querySelectorAll('dd'))
    },
}

// a step links its block, its extrinsic when it has one and its event, each
// after a grey icon and nothing in place of a missing one, stacked below sm
export const StepLinksEveryForm: Story = {
    render: () => (
        <TimelineList>
            <TimelineItem tone="idle" icon={RING} title="Raised by an extrinsic" links={<StepLinks block={520_000} event={{indexInBlock: 7, extrinsic: {id: '0000520000-00000-000003'}}} />} />
            <TimelineItem tone="primary" icon={RING} title="Raised by the runtime" links={<StepLinks block={521_440} event={{indexInBlock: 0, extrinsic: null}} />} />
            <TimelineItem tone="idle" icon={RING} title="Known by its block alone" links={<StepLinks block={0} />} />
        </TimelineList>
    ),
    play: async ({canvasElement}) => {
        const steps = [...canvasElement.querySelectorAll('li')].map(step => [...step.querySelectorAll('a')])
        await expect(steps.map(links => links.map(link => link.textContent))).toEqual([['#520,000', '520000-3', '520000-7'], ['#521,440', '521440-0'], ['#0']])
        const items = steps.map(links => links.map(link => link.closest('[data-slot=step-link]')!))
        await expect(items.map(row => row[0].parentElement!.textContent)).toEqual(steps.map(links => links.map(link => link.textContent).join('')))
        for (const item of items.flat()) await expect(item.firstElementChild).toHaveClass('text-muted-foreground')
        const stacked = matchMedia('(width < 40rem)').matches
        for (const links of steps) {
            const tops = links.map(link => Math.round(link.getBoundingClientRect().top))
            await expect(new Set(tops).size).toBe(stacked ? tops.length : 1)
        }
    },
}

const AMOUNT = '1,000,000.12345678 NUMN'
const PROSE = "minted reward plus the miner's cut of any fees and tips paid here"

// a value column narrower than a value wraps its words whole and breaks the
// hash where the line runs out
export const DetailWraps: Story = {
    render: () => (
        <div className="max-w-md">
            <TimelineList>
                <TimelineItem
                    tone="idle"
                    icon={RING}
                    title="Submitted"
                    detail={
                        <TimelineRows
                            rows={[
                                ['Amount', AMOUNT],
                                ['Note', PROSE],
                                ['Hash', '0x' + 'a1'.repeat(32)],
                            ]}
                        />
                    }
                />
            </TimelineList>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        expectWholeWords(canvas.getByText(AMOUNT), canvas.getByText(PROSE))
        expectFits(...canvasElement.querySelectorAll('dd'))
    },
}
