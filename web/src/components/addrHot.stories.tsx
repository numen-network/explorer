import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {EvmAddrLink} from '@/components/links'
import {evmAddress} from '../../../mock/fixtures/evm.js'
import {AddrMark} from './addrHot'

const meta = {title: 'Components/AddrHot'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const alice = evmAddress(0)
const bob = evmAddress(1)

function Marks() {
    return (
        <div className="space-y-3 text-sm">
            <div className="font-mono text-[13px] break-all text-muted-foreground">
                <AddrMark addr={alice}>{alice}</AddrMark>
            </div>
            {[
                [alice, bob],
                [bob, alice],
                [bob, bob],
            ].map(([from, to], i) => (
                <div key={i} className="flex items-center gap-2">
                    <EvmAddrLink addr={from} />
                    <span className="text-muted-foreground">→</span>
                    <EvmAddrLink addr={to} />
                </div>
            ))}
        </div>
    )
}

const litLinks = (root: Element, addr: string) => [...root.querySelectorAll(`[href="/address/${addr}"]`)].map(a => a.classList.contains('bg-primary-soft'))

export const Idle: Story = {
    render: () => <Marks />,
    play: async ({canvas, canvasElement}) => {
        expect(canvas.getByText(alice)).not.toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([false, false])
        expect(litLinks(canvasElement, bob)).toEqual([false, false, false, false])
    },
}

export const HoverLightsEveryMatch: Story = {
    render: () => <Marks />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const aliceMark = canvas.getByText(alice)
        const firstBob = canvasElement.querySelector<HTMLElement>(`[href="/address/${bob}"]`)!

        expect(aliceMark).not.toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([false, false])
        expect(litLinks(canvasElement, bob)).toEqual([false, false, false, false])

        await userEvent.hover(aliceMark)
        expect(aliceMark).toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([true, true])
        expect(litLinks(canvasElement, bob)).toEqual([false, false, false, false])

        await userEvent.hover(firstBob)
        expect(aliceMark).not.toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([false, false])
        expect(litLinks(canvasElement, bob)).toEqual([true, true, true, true])

        await userEvent.hover(aliceMark)
        expect(aliceMark).toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([true, true])
        expect(litLinks(canvasElement, bob)).toEqual([false, false, false, false])
    },
}

export const UnhoverAndClickClear: Story = {
    render: () => <Marks />,
    play: async ({canvas, canvasElement, userEvent}) => {
        const aliceMark = canvas.getByText(alice)

        await userEvent.hover(aliceMark)
        expect(aliceMark).toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([true, true])

        await userEvent.unhover(aliceMark)
        expect(aliceMark).not.toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([false, false])
        expect(litLinks(canvasElement, bob)).toEqual([false, false, false, false])

        await userEvent.hover(aliceMark)
        expect(aliceMark).toHaveClass('bg-primary-soft')
        await userEvent.click(aliceMark)
        expect(aliceMark).not.toHaveClass('bg-primary-soft')
        expect(litLinks(canvasElement, alice)).toEqual([false, false])
        expect(litLinks(canvasElement, bob)).toEqual([false, false, false, false])
    },
}
