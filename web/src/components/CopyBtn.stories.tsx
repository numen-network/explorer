import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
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

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[140px_minmax(0,1fr)]" data-case={label}>
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0 font-mono text-sm break-all">{children}</div>
        </div>
    )
}

export const CopyBtnStates: Story = {
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    render: args => (
        <div className="divide-y">
            <Case label="idle">
                {args.text}
                <CopyBtn {...args} />
            </Case>
            <Case label="copied">
                {args.text}
                <CopyBtn {...args} />
            </Case>
        </div>
    ),
    play: async ({args, canvasElement, userEvent}) => {
        const idleBtn = within(canvasElement.querySelector<HTMLElement>('[data-case="idle"]')!).getByRole('button', {name: 'copy'})
        const copiedBtn = within(canvasElement.querySelector<HTMLElement>('[data-case="copied"]')!).getByRole('button', {name: 'copy'})
        expect(idleBtn.querySelector('.lucide-copy')).not.toBeNull()
        expect(idleBtn.querySelector('.lucide-check')).toBeNull()

        await userEvent.click(copiedBtn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(args.text)
        await waitFor(() => expect(copiedBtn.querySelector('.lucide-check')).not.toBeNull())
        expect(idleBtn.querySelector('.lucide-copy')).not.toBeNull()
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

        await waitFor(
            () => {
                expect(btn.querySelector('.lucide-copy')).not.toBeNull()
                expect(btn.querySelector('.lucide-check')).toBeNull()
                expect(getComputedStyle(btn).opacity).toBe(touch ? '1' : '0')
            },
            {timeout: 3000}
        )
    },
}

// rejected clipboard writes stay on the idle copy icon without throwing
export const ClipboardRejected: Story = {
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
        return () => write.mockRestore()
    },
    render: args => (
        <div className="divide-y pt-8">
            <Case label="CopyBtn">
                {args.text}
                <CopyBtn {...args} />
            </Case>
            <Case label="InlineCopy">
                <span className="group/addr inline-flex items-center gap-1.5">
                    <span>{args.text.slice(0, 12)}</span>
                    <InlineCopy text={args.text} />
                </span>
            </Case>
        </div>
    ),
    play: async ({args, canvasElement, userEvent}) => {
        const copyBtn = within(canvasElement.querySelector<HTMLElement>('[data-case="CopyBtn"]')!).getByRole('button', {name: 'copy'})
        await userEvent.click(copyBtn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(args.text)
        await new Promise(r => setTimeout(r, 50))
        expect(copyBtn.querySelector('.lucide-copy')).not.toBeNull()
        expect(copyBtn.querySelector('.lucide-check')).toBeNull()

        const inlineBtn = within(canvasElement.querySelector<HTMLElement>('[data-case="InlineCopy"]')!).getByRole('button', {name: 'Copy to clipboard'})
        await userEvent.hover(inlineBtn)
        await userEvent.click(inlineBtn)
        await new Promise(r => setTimeout(r, 50))
        expect(inlineBtn.querySelector('.lucide-copy')).not.toBeNull()
        expect(inlineBtn.querySelector('.lucide-check')).toBeNull()
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copy to clipboard')
    },
}
