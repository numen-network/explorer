import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import {expect, screen} from 'storybook/test'
import {FilterSwitch} from './FilterSwitch'
import {RISKY_TIP} from './TokenTransfersPanel'

const meta = {title: 'Components/FilterSwitch'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const AllStates: Story = {
    render: () => (
        <div className="flex flex-col items-start gap-4 pt-12">
            <FilterSwitch label="Hide risky txns" checked={false} href="/address/0x1?tab=transfers&hide=risky" tip={RISKY_TIP} />
            <FilterSwitch label="Active filter" checked href="/address/0x1?tab=transfers" />
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const router = getRouter()
        const off = canvas.getByRole('switch', {name: 'Hide risky txns'})
        const on = canvas.getByRole('switch', {name: 'Active filter'})
        await expect(off).toHaveAttribute('aria-checked', 'false')
        await expect(on).toHaveAttribute('aria-checked', 'true')

        await userEvent.click(off)
        await expect(router.push).toHaveBeenLastCalledWith('/address/0x1?tab=transfers&hide=risky', {scroll: false})

        await userEvent.click(on)
        await expect(router.push).toHaveBeenLastCalledWith('/address/0x1?tab=transfers', {scroll: false})

        await userEvent.click(canvas.getByText('Hide risky txns'))
        await expect(router.push).toHaveBeenLastCalledWith('/address/0x1?tab=transfers&hide=risky', {scroll: false})

        const callsBeforeTip = router.push.mock.calls.length
        const icon = canvas.getByLabelText(RISKY_TIP)
        await userEvent.hover(icon)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(RISKY_TIP)
        await userEvent.click(icon)
        await expect(router.push).toHaveBeenCalledTimes(callsBeforeTip)
    },
}
