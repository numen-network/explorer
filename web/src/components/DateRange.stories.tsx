import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {cardsFit, expectFits} from '../../.storybook/fit'
import DateRange from './DateRange'

function expectPopoverInView(popover: HTMLElement) {
    const rect = popover.getBoundingClientRect()
    expect(rect.left).toBeGreaterThanOrEqual(0)
    expect(rect.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
    expectFits(popover)
}

const LAST_DAY = '2026-10-15'

const meta = {
    title: 'Components/DateRange',
    component: DateRange,
    args: {after: '', before: '', lastDay: LAST_DAY},
    // the chart and extrinsics pages set it in a small form row on a card
    decorators: [
        Story => (
            <Card size="flush" className="w-fit max-w-full px-5 py-4">
                <form className="flex flex-wrap items-center gap-2 text-xs">
                    <Story />
                </form>
            </Card>
        ),
    ],
} satisfies Meta<typeof DateRange>
export default meta
type Story = StoryObj<typeof meta>

const TRIGGER_CASES: {label: string; after: string; before: string; active?: boolean; text: string}[] = [
    {label: 'any date', after: '', before: '', text: 'Any date'},
    {label: 'full range', after: '2026-09-01', before: '2026-09-30', text: '2026-09-01 to 2026-09-30'},
    {label: 'from only', after: '2026-09-25', before: '', text: '2026-09-25 to …'},
    {label: 'to only', after: '', before: '2026-08-15', text: '… to 2026-08-15'},
    {label: 'active range', after: '2026-09-01', before: '2026-09-30', active: true, text: '2026-09-01 to 2026-09-30'},
]

export const TriggerStates: Story = {
    render: () => (
        <div className="divide-y">
            {TRIGGER_CASES.map(({label, after, before, active}) => (
                <div key={label} data-case={label} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[120px_auto]">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <div>
                        <DateRange after={after} before={before} lastDay={LAST_DAY} active={active} />
                    </div>
                </div>
            ))}
        </div>
    ),
    play: async ctx => {
        await document.fonts.ready
        await cardsFit(ctx)
        for (const {label, after, before, active = false, text} of TRIGGER_CASES) {
            const row = ctx.canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            const trigger = within(row).getByRole('button')
            expect(trigger).toHaveTextContent(text)
            expect(trigger).toHaveAttribute('data-active', String(active))
            expectFits(trigger, trigger.firstElementChild!)
            expect(row.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe(after)
            expect(row.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe(before)
        }
    },
}

// opens on the month of range.from (September) rather than lastDay's month (October)
export const CalendarOpen: Story = {
    args: {after: '2026-09-10', before: '2026-09-20'},
    play: async ctx => {
        const {canvas, userEvent} = ctx
        await document.fonts.ready
        await cardsFit(ctx)
        const trigger = canvas.getByRole('button')
        expectFits(trigger, trigger.firstElementChild!)
        await userEvent.click(trigger)
        expect(trigger).toHaveAttribute('data-active', 'false')
        expect(trigger).toHaveAttribute('aria-expanded', 'true')
        const popover = (await screen.findByRole('grid')).closest<HTMLElement>('[data-slot=calendar]')!
        expectPopoverInView(popover.closest<HTMLElement>('[data-slot=popover-content]')!)
        expect(within(popover).getByLabelText('Choose the Month')).toHaveValue('8')
        expect(within(popover).getByLabelText('Choose the Year')).toHaveValue('2026')
    },
}

export const ActiveCalendarOpen: Story = {
    args: {after: '2026-09-10', before: '2026-09-20', active: true},
    play: async ctx => {
        const {canvas, userEvent} = ctx
        await document.fonts.ready
        await cardsFit(ctx)
        const trigger = canvas.getByRole('button')
        expectFits(trigger, trigger.firstElementChild!)
        await userEvent.click(trigger)
        expect(trigger).toHaveAttribute('data-active', 'true')
        expect(trigger).toHaveAttribute('aria-expanded', 'true')
        const popover = (await screen.findByRole('grid')).closest<HTMLElement>('[data-slot=calendar]')!
        expectPopoverInView(popover.closest<HTMLElement>('[data-slot=popover-content]')!)
        expect(within(popover).getByLabelText('Choose the Month')).toHaveValue('8')
    },
}

// empty range opens on lastDay's month (October), with lastDay selectable and lastDay + 1 disabled
export const AnyDateCalendarOpen: Story = {
    play: async ctx => {
        const {canvas, userEvent} = ctx
        await document.fonts.ready
        await cardsFit(ctx)
        await userEvent.click(canvas.getByRole('button'))
        const grid = await screen.findByRole('grid')
        const calendar = grid.closest<HTMLElement>('[data-slot=calendar]')!
        expectPopoverInView(calendar.closest<HTMLElement>('[data-slot=popover-content]')!)
        expect(within(calendar).getByLabelText('Choose the Month')).toHaveValue('9')
        expect(within(calendar).getByLabelText('Choose the Year')).toHaveValue('2026')
        expect(within(grid).getByRole('button', {name: /October 15th, 2026/})).toBeEnabled()
        expect(within(grid).getByRole('button', {name: /October 16th, 2026/})).toBeDisabled()
    },
}

// picking two dates updates both the trigger label and hidden after/before inputs, and clicking the start twice clears the range
export const SelectRange: Story = {
    play: async ctx => {
        const {canvas, canvasElement, userEvent} = ctx
        await document.fonts.ready
        await cardsFit(ctx)
        const trigger = canvas.getByRole('button')
        await userEvent.click(trigger)
        const grid = await screen.findByRole('grid')
        expectPopoverInView(grid.closest<HTMLElement>('[data-slot=popover-content]')!)

        const oct5 = () => within(screen.getByRole('grid')).getByRole('button', {name: /October 5th, 2026/})
        await userEvent.click(oct5())
        expect(trigger).toHaveTextContent('2026-10-05 to 2026-10-05')
        expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe('2026-10-05')
        expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe('2026-10-05')

        await userEvent.click(within(screen.getByRole('grid')).getByRole('button', {name: /October 12th, 2026/}))
        expect(trigger).toHaveTextContent('2026-10-05 to 2026-10-12')
        expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe('2026-10-05')
        expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe('2026-10-12')

        await userEvent.click(oct5())
        expect(trigger).toHaveTextContent('2026-10-05 to 2026-10-05')
        await userEvent.click(oct5())
        expect(trigger).toHaveTextContent('Any date')
        expect(canvasElement.querySelector<HTMLInputElement>('input[name=after]')!.value).toBe('')
        expect(canvasElement.querySelector<HTMLInputElement>('input[name=before]')!.value).toBe('')
    },
}

// only genesis is indexed, which carries no timestamp, so there is no day to pick
export const NoDayToPick: Story = {
    args: {lastDay: null},
    play: async ({canvas}) => {
        await expect(canvas.queryByRole('button')).toBeNull()
    },
}
