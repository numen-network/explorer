import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import Link from '@/components/Link'
import {expect, screen, waitFor} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {account, chainInfo} from '../../../mock/fixtures.js'
import {Tip} from './Tip'

const meta = {title: 'Components/Tip'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
type PlayContext = Parameters<NonNullable<Story['play']>>[0]

const HASH = '0x568b1433558b12a0588b1759578b15c65a8b1a7f598b18ec5c8b1da55b8b1c12'
const SENTENCE = 'Accounts the chain has ever seen. An account joins the count on the day a block first touched it, and nothing removes it again.'
const ACCOUNT_ADDR = ss58Encode(account(1), chainInfo.ss58)

// room above the triggers so the open tip stays in frame
const Stage = ({children}: {children: ReactNode}) => <div className="divide-y pt-24 pb-6 text-sm">{children}</div>

function Row({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-6 gap-y-1 py-2 sm:grid-cols-[160px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

async function openTip(trigger: HTMLElement, userEvent: PlayContext['userEvent']) {
    await userEvent.hover(trigger)
    const tip = await screen.findByRole('tooltip')
    const box = tip.getBoundingClientRect()
    const onScreen = box.left >= -0.5 && box.right <= document.documentElement.clientWidth + 0.5
    const textLines = () => {
        const range = document.createRange()
        range.selectNodeContents(tip.firstChild!)
        return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size
    }
    return {tip, onScreen, textLines}
}

async function closeTip(trigger: HTMLElement, userEvent: PlayContext['userEvent']) {
    await userEvent.unhover(trigger)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
}

// short text, unbroken hashes (single line from sm up, breaking below sm),
// wrapping prose, rich content, empty text, and empty children guards
export const HoverStates: Story = {
    render: () => (
        <Stage>
            <Row label="short text">
                <Tip text="Download OBJ">
                    <span className="text-primary underline">Download</span>
                </Tip>
            </Row>
            <Row label="unbroken hash">
                <Tip text={HASH}>
                    <span className="font-mono text-primary underline">Hash</span>
                </Tip>
            </Row>
            <Row label="long sentence">
                <Tip text={SENTENCE}>
                    <span className="text-primary underline">Sentence</span>
                </Tip>
            </Row>
            <Row label="rich content">
                <Tip
                    align="start"
                    className="flex-col items-start sm:max-w-md"
                    text={
                        <>
                            <span className="font-mono">{ACCOUNT_ADDR}</span>
                            <span className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 border-t border-current/25 pt-1.5">
                                <span className="opacity-60">Web</span>
                                <span className="truncate">polaris.example</span>
                                <span className="opacity-60">X</span>
                                <span className="truncate">@polaris_guild</span>
                            </span>
                        </>
                    }
                >
                    <span className="font-medium text-primary underline">Identity</span>
                </Tip>
            </Row>
            <Row label="empty text">
                <Tip text="">
                    <span className="text-primary underline">No tip</span>
                </Tip>
            </Row>
            <Row label="null child">
                <span data-testid="null-child">
                    <Tip text="Hidden">{null}</Tip>
                </span>
            </Row>
            <Row label="false child">
                <span data-testid="false-child">
                    <Tip text="Hidden">{false as const}</Tip>
                </span>
            </Row>
        </Stage>
    ),
    play: async ({canvas, userEvent}) => {
        const shortTrigger = canvas.getByText('Download')
        const shortRes = await openTip(shortTrigger, userEvent)
        await expect(shortRes.tip).toHaveTextContent('Download OBJ')
        await expect(shortRes.onScreen).toBe(true)
        await closeTip(shortTrigger, userEvent)

        const hashTrigger = canvas.getByText('Hash')
        const hashRes = await openTip(hashTrigger, userEvent)
        await expect(hashRes.tip).toHaveTextContent(HASH)
        await expect({oneLine: hashRes.textLines() === 1, onScreen: hashRes.onScreen}).toEqual({
            oneLine: matchMedia('(width >= 40rem)').matches,
            onScreen: true,
        })
        await closeTip(hashTrigger, userEvent)

        const sentenceTrigger = canvas.getByText('Sentence')
        const sentenceRes = await openTip(sentenceTrigger, userEvent)
        await expect({wraps: sentenceRes.textLines() > 1, onScreen: sentenceRes.onScreen}).toEqual({wraps: true, onScreen: true})
        await closeTip(sentenceTrigger, userEvent)

        const richTrigger = canvas.getByText('Identity')
        const richRes = await openTip(richTrigger, userEvent)
        for (const text of [ACCOUNT_ADDR, 'Web', 'polaris.example', 'X', '@polaris_guild']) {
            await expect(richRes.tip).toHaveTextContent(text)
        }
        await closeTip(richTrigger, userEvent)

        const emptyTrigger = canvas.getByText('No tip')
        await userEvent.hover(emptyTrigger)
        await expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(emptyTrigger)

        await expect(canvas.getByTestId('null-child')).toBeEmptyDOMElement()
        await expect(canvas.getByTestId('false-child')).toBeEmptyDOMElement()
    },
}

// a screen with no hover, the way a phone answers the media query the tip reads
const touchScreen = () => {
    const real = window.matchMedia
    window.matchMedia = (query: string) =>
        query === '(hover: none)'
            ? ({matches: true, media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false} as MediaQueryList)
            : real.call(window, query)
    return () => {
        window.matchMedia = real
    }
}

// on a touch screen a tap opens a popover on plain triggers, while interactive
// elements keep their tap action and never open a popover
export const TouchTap: Story = {
    beforeEach: touchScreen,
    render: () => (
        <Stage>
            <Row label="plain element">
                <Tip text={HASH}>
                    <span>tap plain</span>
                </Tip>
            </Row>
            <Row label="interactive link">
                <Tip text={HASH}>
                    <Link href="/blocks" className="text-primary underline">
                        tap link
                    </Link>
                </Tip>
            </Row>
            <Row label="interactive button">
                <Tip text={HASH}>
                    <button type="button" className="text-primary underline">
                        tap button
                    </button>
                </Tip>
            </Row>
        </Stage>
    ),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByText('tap plain'))
        await expect(await screen.findByRole('dialog')).toHaveTextContent(HASH)
        await userEvent.click(document.body)
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        await userEvent.click(canvas.getByText('tap link'))
        await new Promise(r => setTimeout(r, 300))
        await expect(screen.queryByRole('dialog')).toBeNull()

        await userEvent.click(canvas.getByRole('button', {name: 'tap button'}))
        await new Promise(r => setTimeout(r, 100))
        await expect(screen.queryByRole('dialog')).toBeNull()
    },
}
