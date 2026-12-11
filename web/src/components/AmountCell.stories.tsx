import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {CHAIN, PLANCK} from '../../../mock/fixtures/accounts.js'
import {numn} from '../../../mock/fixtures.js'
import {expectFits} from '../../.storybook/fit'
import {AmountCell} from './AmountCell'

const meta = {
    title: 'Components/AmountCell',
    component: AmountCell,
} satisfies Meta<typeof AmountCell>

export default meta
type Story = StoryObj<typeof meta>

interface Case {
    label: string
    planck: string
    text: string
    tip: string | null
    showSymbol?: boolean
    move?: boolean
}

const CASES: Case[] = [
    {label: 'exact', planck: numn(12.5), text: '12.5 NUMN', tip: null},
    {label: 'approx positive', planck: numn(138_412.3456), text: '≈138.41K NUMN', tip: '138,412.3456 NUMN'},
    {label: 'approx negative', planck: `-${numn(528.456)}`, text: '≈−528.45 NUMN', tip: '−528.456 NUMN'},
    {label: 'move positive', planck: numn(138_412.3456), text: '≈+138.41K NUMN', tip: '+138,412.3456 NUMN', move: true},
    {label: 'move negative', planck: `-${numn(528.456)}`, text: '≈−528.45 NUMN', tip: '−528.456 NUMN', move: true},
    {label: 'move exact positive', planck: numn(12.5), text: '+12.5 NUMN', tip: null, move: true},
    {label: 'no symbol', planck: numn(1_234_567.8), text: '≈1.23M', tip: '1,234,567.8 NUMN', showSymbol: false},
    {label: 'one planck negative', planck: `-${PLANCK}`, text: '≈−0 NUMN', tip: '−0.000000000000000001 NUMN', move: true},
]

export const StatesAndTooltips: Story = {
    args: {planck: numn(138_412.3456), chain: CHAIN},
    render: () => (
        <div className="grid grid-cols-1 items-center gap-x-6 gap-y-2 pt-8 font-mono text-sm sm:grid-cols-[180px_minmax(0,1fr)]">
            {CASES.map(({label, planck, showSymbol, move}) => (
                <div key={label} className="grid sm:contents">
                    <span className="font-sans text-xs text-muted-foreground">{label}</span>
                    <span data-case={label}>
                        <AmountCell planck={planck} chain={CHAIN} showSymbol={showSymbol} move={move} />
                    </span>
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        for (const {label, text, tip} of CASES) {
            const cell = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            expect({label, text: cell.textContent}).toEqual({label, text})
            const target = (cell.firstElementChild as HTMLElement | null) ?? cell
            await userEvent.hover(target)
            if (tip) {
                await expect(await screen.findByRole('tooltip')).toHaveTextContent(tip)
                await userEvent.unhover(target)
                await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
            } else {
                expect(screen.queryByRole('tooltip')).toBeNull()
                await userEvent.unhover(target)
            }
        }
    },
}

export const BreakableInNarrowBox: Story = {
    args: {planck: numn(9_999.999), chain: CHAIN, breakable: true},
    render: args => (
        <div className="pt-8">
            <div className="max-w-14 font-mono text-sm" data-testid="narrow-amount">
                <AmountCell {...args} />
            </div>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const box = canvas.getByTestId('narrow-amount')
        expectFits(box)
        const trigger = box.firstElementChild as HTMLElement
        await userEvent.hover(trigger)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('9,999.999 NUMN')
        await userEvent.unhover(trigger)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    },
}
