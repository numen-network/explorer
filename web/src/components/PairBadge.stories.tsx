import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor} from 'storybook/test'
import {RECEIPT_TOKEN_TIP} from '@/lib/evmLabels'
import {shortHash} from '@/lib/format'
import type {TokenPair} from '@/lib/gql'
import {expectFits} from '../../.storybook/fit'
import PairBadge from './PairBadge'

const meta = {title: 'Components/PairBadge'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const T0 = '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9'
const T1 = '0x000000000000000000000000000000000000b4d1'

const EMPTY_PAIR: TokenPair = {
    token0: null,
    token1: null,
    token0Symbol: null,
    token1Symbol: null,
    token0Decimals: null,
    token1Decimals: null,
    reserve0: null,
    reserve1: null,
}

const pair = (overrides: Partial<TokenPair>): TokenPair => ({...EMPTY_PAIR, ...overrides})

function Row({label, testId, children}: {label: string; testId: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div data-testid={testId} className="min-w-0">
                {children}
            </div>
        </div>
    )
}

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1">
            <Row label="both symbols" testId="both-symbols">
                <PairBadge token={pair({token0: T0, token1: T1, token0Symbol: 'WTMR', token1Symbol: 'USDC'})} />
            </Row>
            <Row label="one symbol missing" testId="one-symbol">
                <PairBadge token={pair({token0: T0, token1: T1, token0Symbol: 'WTMR'})} />
            </Row>
            <Row label="both symbols missing" testId="no-symbols">
                <PairBadge token={pair({token0: T0, token1: T1})} />
            </Row>
            <Row label="non-pair token" testId="non-pair">
                <PairBadge token={EMPTY_PAIR} />
            </Row>
            <Row label="partial pair (token1 null)" testId="partial-pair">
                <PairBadge token={pair({token0: T0, token0Symbol: 'WTMR'})} />
            </Row>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        expectFits(...canvasElement.querySelectorAll('[data-testid]'))

        const both = canvas.getByTestId('both-symbols')
        expect(both).toHaveTextContent('LP WTMR/USDC')
        await userEvent.hover(both.firstElementChild!)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(RECEIPT_TOKEN_TIP)
        await userEvent.unhover(both.firstElementChild!)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expect(canvas.getByTestId('one-symbol')).toHaveTextContent(`LP WTMR/${shortHash(T1)}`)
        expect(canvas.getByTestId('no-symbols')).toHaveTextContent(`LP ${shortHash(T0)}/${shortHash(T1)}`)
        expect(canvas.getByTestId('non-pair')).toBeEmptyDOMElement()
        expect(canvas.getByTestId('partial-pair')).toBeEmptyDOMElement()
    },
}
