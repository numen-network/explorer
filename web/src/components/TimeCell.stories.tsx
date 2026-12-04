import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {expectTimesFit} from '../../.storybook/fit'
import {TimeCell, TimeModeButton, TimeZoneLabel, TimeZoneToggle} from './TimeCell'

const meta = {title: 'Components/TimeCell'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString()
const TIMES = [ago(8), ago(25 * 60), ago(7 * 3600), ago(40 * 86400)]

function Column() {
    return (
        <table className="text-sm">
            <thead>
                <tr>
                    <th className="pb-2 text-left font-normal">
                        <TimeModeButton />
                    </th>
                </tr>
            </thead>
            <tbody className="text-muted-foreground">
                {TIMES.map(iso => (
                    <tr key={iso}>
                        <td className="py-1.5">
                            <TimeCell iso={iso} />
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    )
}

function Standalone() {
    return (
        <div className="space-y-2 text-xs text-muted-foreground">
            {TIMES.map(iso => (
                <div key={iso}>
                    <TimeCell iso={iso} cycle />
                </div>
            ))}
        </div>
    )
}

// the timezone is one switch every cell shares, so each story sets it instead of trusting the one before
const inTimezone = (local: boolean): Story => ({
    beforeEach: () => () => localStorage.removeItem('timeMode'),
    play: async ({canvas, userEvent}) => {
        const toggle = canvas.getAllByRole('button', {name: 'Switch timezone'})[0]
        if ((toggle.getAttribute('aria-pressed') === 'true') !== local) await userEvent.click(toggle)
        await expect(toggle).toHaveAttribute('aria-pressed', String(local))
    },
})

export const TableColumnUtc: Story = {...inTimezone(false), render: () => <Column />}

export const TableColumnLocal: Story = {...inTimezone(true), render: () => <Column />}

// compact timezone toggle for named columns like Deployed On shares the same mode store
export const CompactToggle: Story = {
    ...inTimezone(false),
    render: () => (
        <table className="text-sm">
            <thead>
                <tr>
                    <th className="pb-2 text-left font-normal">
                        <span className="inline-flex items-center gap-1.5">
                            Deployed On
                            <TimeZoneToggle />
                        </span>
                    </th>
                    <th className="pb-2 pl-6 text-left font-normal">
                        Verified At <TimeZoneLabel />
                    </th>
                </tr>
            </thead>
            <tbody className="text-muted-foreground">
                <tr>
                    <td className="py-1.5">
                        <TimeCell iso={TIMES[0]} />
                    </td>
                    <td className="py-1.5 pl-6">
                        <TimeCell iso={TIMES[1]} />
                    </td>
                </tr>
            </tbody>
        </table>
    ),
    play: async context => {
        await inTimezone(false).play!(context)
        const toggle = context.canvas.getByRole('button', {name: 'Switch timezone'})
        const verifiedHeader = context.canvas.getByRole('columnheader', {name: /Verified At/})
        await expect(toggle).toHaveTextContent('(UTC)')
        await expect(verifiedHeader).toHaveTextContent('Verified At (UTC)')
        await context.userEvent.click(toggle)
        await expect(toggle).toHaveTextContent('(Local)')
        await expect(verifiedHeader).toHaveTextContent('Verified At (Local)')
        await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    },
}

export const StandaloneUtc: Story = {...inTimezone(false), render: () => <Standalone />}

export const StandaloneLocal: Story = {...inTimezone(true), render: () => <Standalone />}

// genesis carries no timestamp, so its cell and its standalone row show the
// empty mark and no timezone switch
export const NoTimestamp: Story = {
    render: () => (
        <div className="space-y-2 text-xs text-muted-foreground">
            <div>
                <TimeCell iso={null} />
            </div>
            <div>
                <TimeCell iso={null} cycle />
            </div>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        await expect([...canvasElement.querySelectorAll('.space-y-2 > div')].map(row => row.textContent)).toEqual(['—', '—'])
        await expect(canvas.queryByRole('button', {name: 'Switch timezone'})).toBeNull()
    },
}

// a box too narrow for the whole stamp breaks it after the age first, and
// splits the timezone off the date only once the date fills a line itself
export const WrapsInNarrowBoxes: Story = {
    ...inTimezone(false),
    render: () => (
        <div className="space-y-4 text-xs text-muted-foreground">
            {['max-w-80', 'max-w-55', 'max-w-42'].map(width => (
                <div key={width} className={width}>
                    <TimeCell iso={TIMES[3]} cycle />
                </div>
            ))}
        </div>
    ),
    play: async context => {
        await inTimezone(false).play!(context)
        expectTimesFit(context.canvasElement)
        const lines = [...context.canvasElement.querySelectorAll('.space-y-4 > div')].map(box => Math.round(box.clientHeight / parseFloat(getComputedStyle(box).lineHeight)))
        await expect(lines).toEqual([1, 2, 3])
    },
}
