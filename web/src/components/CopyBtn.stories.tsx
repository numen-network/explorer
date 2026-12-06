import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, fn, screen, spyOn, waitFor, within} from 'storybook/test'
import CopyBtn, {InlineCopy} from './CopyBtn'

const HASH = '0x568b1433558b12a0588b1759578b15c65a8b1a7f598b18ec5c8b1da55b8b1c12'

const meta = {
    title: 'Components/CopyBtn',
    component: CopyBtn,
    args: {text: HASH},
} satisfies Meta<typeof CopyBtn>
export default meta
type Story = StoryObj<typeof meta>

const hashRow: Story = {
    render: args => (
        <div className="font-mono text-sm break-all">
            {args.text}
            <CopyBtn {...args} />
        </div>
    ),
}

export const Idle: Story = {...hashRow}

export const Copied: Story = {
    ...hashRow,
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    play: async ({args, canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'copy'}))
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(args.text)
        await waitFor(() => expect(canvas.getByRole('button', {name: 'copy'}).querySelector('.lucide-check')).not.toBeNull())
    },
}

const onParentClick = fn()

export const InlineCopyHoverAndClick: Story = {
    beforeEach: () => {
        onParentClick.mockClear()
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    render: () => (
        <div className="space-y-4 pt-10 text-sm">
            <div data-testid="flex-row" onClick={onParentClick}>
                <span className="group/addr inline-flex items-center gap-1.5">
                    <span className="font-mono">{HASH.slice(0, 12)}</span>
                    <InlineCopy text={HASH} />
                </span>
            </div>
            <div data-testid="inline-row" className="font-mono text-xs break-all">
                <span className="group/addr">
                    {HASH}
                    <InlineCopy text={HASH} inline />
                </span>
            </div>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const row = canvas.getByTestId('flex-row')
        const btn = within(row).getByRole('button', {name: 'Copy to clipboard'})
        const touch = window.matchMedia('(hover: none)').matches
        expect(getComputedStyle(btn).opacity).toBe(touch ? '1' : '0')

        await userEvent.tab()
        expect(btn).toHaveFocus()
        await waitFor(() => expect(getComputedStyle(btn).opacity).toBe('1'))

        await userEvent.hover(btn)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copy to clipboard')

        await userEvent.click(btn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(HASH)
        await waitFor(() => expect(btn.querySelector('.lucide-check')).not.toBeNull())
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copied')
        expect(onParentClick).not.toHaveBeenCalled()

        btn.blur()
        await userEvent.unhover(btn)
        expect(getComputedStyle(btn).opacity).toBe('1')
    },
}
