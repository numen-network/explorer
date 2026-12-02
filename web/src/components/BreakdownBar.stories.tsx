import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {expectFits} from '../../.storybook/fit'
import {BreakdownBar} from './BreakdownBar'

const SIX = [
    {label: 'Balances', count: 12},
    {label: 'Utility', count: 5},
    {label: 'Referenda', count: 3},
    {label: 'Preimage', count: 2},
    {label: 'ImOnline', count: 1},
    {label: 'Timestamp', count: 1},
]

const SEVEN = [...SIX, {label: 'Proxy', count: 1}]

function Bars() {
    return (
        <Card size="flush" className="max-w-sm space-y-4 px-4 py-3">
            <div data-case="empty">
                <BreakdownBar label="Empty" items={[{label: 'Zero', count: 0}]} />
            </div>
            <div data-case="single">
                <BreakdownBar label="Single" items={[{label: 'Timestamp', count: 1}]} />
            </div>
            <div data-case="sliver">
                <BreakdownBar
                    label="Sliver"
                    items={[
                        {label: 'Vesting', count: 526},
                        {label: 'Utility', count: 1},
                    ]}
                />
            </div>
            <div data-case="six">
                <BreakdownBar label="Six" items={SIX} />
            </div>
            <div data-case="seven">
                <BreakdownBar label="Seven" items={SEVEN} />
            </div>
        </Card>
    )
}

export default {title: 'Pages/Block/Overview', component: Bars} satisfies Meta<typeof Bars>

export const BreakdownBarStates: StoryObj<typeof Bars> = {
    play: async ({canvas, canvasElement, userEvent}) => {
        const bar = (name: string) => canvas.getByRole('img', {name})
        const box = (name: string) => canvasElement.querySelector(`[data-case=${name}]`) as HTMLElement

        const empty = bar('Empty')
        await expect(empty.querySelectorAll('[data-slot=segment]')).toHaveLength(0)
        await expect(box('empty').children).toHaveLength(1)

        const single = bar('Single')
        await expect(single.querySelectorAll('[data-slot=segment]')).toHaveLength(1)
        await expect(box('single')).toHaveTextContent('Timestamp 1')

        const sliver = bar('Sliver')
        const sliverSegs = sliver.querySelectorAll('[data-slot=segment]')
        await expect(sliverSegs).toHaveLength(2)
        await expect(sliverSegs[1].getBoundingClientRect().width).toBe(4)

        const six = bar('Six')
        await expect(six.querySelectorAll('[data-slot=segment]')).toHaveLength(6)
        await expect(box('six')).toHaveTextContent('Timestamp 1')
        await expect(box('six')).not.toHaveTextContent('Others')

        const seven = bar('Seven')
        await expect(seven.querySelectorAll('[data-slot=segment]')).toHaveLength(6)
        await expect(box('seven')).toHaveTextContent('Others 2')
        await expect(box('seven')).not.toHaveTextContent('Timestamp 1')

        await userEvent.hover(seven)
        const barTip = await screen.findByRole('tooltip')
        await expect(barTip).toHaveTextContent('Balances1248.00%')
        await expect(barTip).toHaveTextContent('Proxy14.00%')
        await expect(barTip).toHaveTextContent('Timestamp14.00%')

        await userEvent.hover(within(box('seven')).getByText('Others 2'))
        const othersTip = await screen.findByRole('tooltip')
        await expect(othersTip).toHaveTextContent('Proxy14.00%')
        await expect(othersTip).toHaveTextContent('Timestamp14.00%')
        await expect(othersTip).not.toHaveTextContent('Balances')

        expectFits(canvasElement.querySelector('[data-slot=card]')!, empty, single, sliver, six, seven)
    },
}
