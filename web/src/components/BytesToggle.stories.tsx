import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {cardsFit} from '../../.storybook/fit'
import BytesToggle from './BytesToggle'

const meta = {
    title: 'Components/BytesToggle',
    component: BytesToggle,
} satisfies Meta<typeof BytesToggle>

export default meta
type Story = StoryObj<typeof meta>

const MEDIUM_HEX = `0x${'ab'.repeat(32)}`
const LARGE_HEX = `0x${'deadbeef'.repeat(120)}`

const CASES: {label: string; hex: string; lead?: string; trigger: string}[] = [
    {label: 'empty', hex: '0x', trigger: '0 bytes'},
    {label: 'singular', hex: '0xab', trigger: '1 byte'},
    {label: 'with lead', hex: MEDIUM_HEX, lead: 'Call data', trigger: 'Call data · 32 bytes'},
    {label: 'large payload', hex: LARGE_HEX, trigger: '480 bytes'},
]

export const States: Story = {
    args: {hex: MEDIUM_HEX, lead: 'Call data'},
    render: () => (
        <Card size="flush" className="divide-y px-5 py-2 text-sm">
            {CASES.map(({label, hex, lead}) => (
                <div key={label} data-case={label} className="grid grid-cols-1 items-start gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[120px_minmax(0,1fr)]">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <div className="min-w-0">
                        <BytesToggle hex={hex} lead={lead} />
                    </div>
                </div>
            ))}
        </Card>
    ),
    play: async ctx => {
        const {canvasElement, userEvent} = ctx
        await cardsFit(ctx)

        for (const {label, trigger} of CASES) {
            const row = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            const button = within(row).getByRole('button', {name: trigger})
            expect(button).toHaveAttribute('aria-expanded', 'false')
        }

        const leadRow = canvasElement.querySelector<HTMLElement>('[data-case="with lead"]')!
        const leadBtn = within(leadRow).getByRole('button', {name: 'Call data · 32 bytes'})
        await userEvent.click(leadBtn)
        expect(leadBtn).toHaveAttribute('aria-expanded', 'true')
        expect(within(leadRow).getByText(MEDIUM_HEX)).toBeVisible()
        await cardsFit(ctx)
        await userEvent.click(leadBtn)
        expect(leadBtn).toHaveAttribute('aria-expanded', 'false')

        const largeRow = canvasElement.querySelector<HTMLElement>('[data-case="large payload"]')!
        const largeBtn = within(largeRow).getByRole('button', {name: '480 bytes'})
        await userEvent.click(largeBtn)
        expect(largeBtn).toHaveAttribute('aria-expanded', 'true')
        const content = within(largeRow).getByText(LARGE_HEX)
        expect(content).toBeVisible()
        expect(content.getBoundingClientRect().height).toBeLessThanOrEqual(194)
        await cardsFit(ctx)
    },
}
