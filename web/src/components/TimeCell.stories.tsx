import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {fmtDateTime} from '@/lib/format'
import {expectTimesFit} from '../../.storybook/fit'
import {TimeCell, TimeModeButton, TimeZoneLabel, TimeZoneToggle} from './TimeCell'

const NOW = Date.parse('2026-09-30T12:00:00.000Z')
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString()

const ROWS: [iso: string, age: string][] = [
    [ago(8), '8s ago'],
    [ago(25 * 60), '25m ago'],
    [ago(7 * 3600), '7h ago'],
    [ago(40 * 86400), '40d ago'],
]

const meta = {
    title: 'Components/TimeCell',
    beforeEach: () => {
        const realNow = Date.now
        Date.now = () => NOW
        return () => {
            Date.now = realNow
            localStorage.removeItem('timeMode')
        }
    },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

type PlayContext = Parameters<NonNullable<Story['play']>>[0]

// the timezone is one switch every cell shares, so each story resets it to UTC before testing
async function resetUtc(toggle: HTMLElement, userEvent: PlayContext['userEvent']) {
    if (toggle.getAttribute('aria-pressed') === 'true') await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
}

export const TableColumn: Story = {
    render: () => (
        <div className="overflow-x-auto">
            <table className="text-sm">
                <thead>
                    <tr>
                        <th className="pb-2 text-left font-normal">
                            <TimeModeButton />
                        </th>
                    </tr>
                </thead>
                <tbody className="text-muted-foreground">
                    {ROWS.map(([iso]) => (
                        <tr key={iso}>
                            <td className="py-1.5">
                                <TimeCell iso={iso} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const toggle = canvas.getByRole('button', {name: 'Switch timezone'})
        await resetUtc(toggle, userEvent)

        const cells = () => [...canvasElement.querySelectorAll('tbody td')].map(td => td.textContent)
        await expect(toggle).toHaveTextContent('Age | Date (UTC)')
        await expect(cells()).toEqual(ROWS.map(([iso, age]) => `${age} | ${fmtDateTime(iso, true)}`))

        await userEvent.click(toggle)
        await expect(toggle).toHaveAttribute('aria-pressed', 'true')
        await expect(toggle).toHaveTextContent('Age | Date (Local)')
        await expect(localStorage.getItem('timeMode')).toBe('local')
        await expect(cells()).toEqual(ROWS.map(([iso, age]) => `${age} | ${fmtDateTime(iso, false)}`))

        await userEvent.click(toggle)
        await expect(toggle).toHaveAttribute('aria-pressed', 'false')
        await expect(toggle).toHaveTextContent('Age | Date (UTC)')
        await expect(localStorage.getItem('timeMode')).toBe('utc')
        await expect(cells()).toEqual(ROWS.map(([iso, age]) => `${age} | ${fmtDateTime(iso, true)}`))
    },
}

// compact timezone toggle for named columns like Deployed On shares the same mode store
export const CompactToggle: Story = {
    render: () => (
        <div className="overflow-x-auto">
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
                            <TimeCell iso={ROWS[0][0]} />
                        </td>
                        <td className="py-1.5 pl-6">
                            <TimeCell iso={ROWS[1][0]} />
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const toggle = canvas.getByRole('button', {name: 'Switch timezone'})
        await resetUtc(toggle, userEvent)

        const verifiedHeader = canvas.getByRole('columnheader', {name: /Verified At/})
        const cells = () => [...canvasElement.querySelectorAll('tbody td')].map(td => td.textContent)
        await expect(toggle).toHaveTextContent('(UTC)')
        await expect(verifiedHeader).toHaveTextContent('Verified At (UTC)')
        await expect(cells()).toEqual([`${ROWS[0][1]} | ${fmtDateTime(ROWS[0][0], true)}`, `${ROWS[1][1]} | ${fmtDateTime(ROWS[1][0], true)}`])

        await userEvent.click(toggle)
        await expect(toggle).toHaveAttribute('aria-pressed', 'true')
        await expect(toggle).toHaveTextContent('(Local)')
        await expect(verifiedHeader).toHaveTextContent('Verified At (Local)')
        await expect(localStorage.getItem('timeMode')).toBe('local')
        await expect(cells()).toEqual([`${ROWS[0][1]} | ${fmtDateTime(ROWS[0][0], false)}`, `${ROWS[1][1]} | ${fmtDateTime(ROWS[1][0], false)}`])
    },
}

export const Standalone: Story = {
    render: () => (
        <div data-testid="rows" className="space-y-2 text-xs text-muted-foreground">
            {ROWS.map(([iso]) => (
                <div key={iso}>
                    <TimeCell iso={iso} cycle />
                </div>
            ))}
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const toggles = canvas.getAllByRole('button', {name: 'Switch timezone'})
        await resetUtc(toggles[0], userEvent)

        const rows = () => [...canvas.getByTestId('rows').children].map(row => row.textContent)
        for (const toggle of toggles) await expect(toggle).toHaveAttribute('aria-pressed', 'false')
        await expect(rows()).toEqual(ROWS.map(([iso, age]) => `${age} | ${fmtDateTime(iso, true)} (UTC)`))

        // clicking one row updates every sibling row through the shared store
        await userEvent.click(toggles[1])
        for (const toggle of toggles) await expect(toggle).toHaveAttribute('aria-pressed', 'true')
        await expect(localStorage.getItem('timeMode')).toBe('local')
        await expect(rows()).toEqual(ROWS.map(([iso, age]) => `${age} | ${fmtDateTime(iso, false)} (Local)`))

        await userEvent.click(toggles[0])
        for (const toggle of toggles) await expect(toggle).toHaveAttribute('aria-pressed', 'false')
        await expect(localStorage.getItem('timeMode')).toBe('utc')
        await expect(rows()).toEqual(ROWS.map(([iso, age]) => `${age} | ${fmtDateTime(iso, true)} (UTC)`))
    },
}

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
    render: () => (
        <div className="space-y-4 text-xs text-muted-foreground">
            {['max-w-80', 'max-w-55', 'max-w-42'].map(width => (
                <div key={width} className={width}>
                    <TimeCell iso={ROWS[3][0]} cycle />
                </div>
            ))}
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        await resetUtc(canvas.getAllByRole('button', {name: 'Switch timezone'})[0], userEvent)
        expectTimesFit(canvasElement)
        const lines = [...canvasElement.querySelectorAll('.space-y-4 > div')].map(box => Math.round(box.clientHeight / parseFloat(getComputedStyle(box).lineHeight)))
        await expect(lines).toEqual([1, 2, 3])
    },
}
