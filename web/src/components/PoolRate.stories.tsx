import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor} from 'storybook/test'
import {fmtBalance} from '@/lib/format'
import {UINT256_MAX} from '@/lib/nft'
import {poolRate} from '@/lib/poolRatio'
import {expectFits} from '../../.storybook/fit'
import {PoolRateText, ReserveAmount} from './PoolRate'

const meta = {title: 'Components/PoolRate'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const UNIT = 10n ** 18n
const EXACT_RATE = poolRate(UNIT, 18, 2n * UNIT, 18)!
const EXACT_INVERSE = poolRate(2n * UNIT, 18, UNIT, 18)!
const LARGE_RATE = poolRate(UNIT, 18, 123_456_789n * UNIT, 18)!
const SUB_RATE = poolRate(UNIT, 18, 123_456_789n * 10n ** 2n, 18)!
const EXACT_RESERVE = (1_000n * UNIT).toString()
const APPROX_RESERVE = '1234567890123456789012'
const MAX_RESERVE = UINT256_MAX.toString()

function Row({label, testId, children}: {label: string; testId: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div data-testid={testId} className="min-w-0 font-mono">
                {children}
            </div>
        </div>
    )
}

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1">
            <Row label="exact ratio with inverse" testId="exact-rate">
                <PoolRateText baseLabel="WTMR" quoteLabel="USDC" rate={EXACT_RATE} inverse={EXACT_INVERSE} />
            </Row>
            <Row label="large approximate ratio" testId="large-rate">
                <PoolRateText baseLabel="WTMR" quoteLabel="USDC" rate={LARGE_RATE} />
            </Row>
            <Row label="subscript zero ratio" testId="sub-rate">
                <PoolRateText baseLabel="WTMR" quoteLabel="USDC" rate={SUB_RATE} />
            </Row>
            <Row label="exact reserve (no tooltip)" testId="reserve-exact">
                <ReserveAmount planck={EXACT_RESERVE} decimals={18} symbol="NUMN" />
            </Row>
            <Row label="approx reserve (tooltip)" testId="reserve-approx">
                <ReserveAmount planck={APPROX_RESERVE} decimals={18} symbol="NUMN" />
            </Row>
            <Row label="breakable max reserve" testId="reserve-breakable">
                <div className="max-w-44 wrap-anywhere">
                    <ReserveAmount planck={MAX_RESERVE} decimals={18} symbol="NUMN" breakable />
                </div>
            </Row>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        expectFits(...canvasElement.querySelectorAll('[data-testid]'))

        const exact = canvas.getByTestId('exact-rate')
        expect(exact).toHaveTextContent('1 WTMR = 2 USDC')
        await userEvent.hover(exact.firstElementChild!)
        const exactTip = await screen.findByRole('tooltip')
        expect(exactTip).toHaveTextContent('1 WTMR = 2 USDC')
        expect(exactTip).toHaveTextContent('1 USDC = 0.5 WTMR')
        await userEvent.unhover(exact.firstElementChild!)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const large = canvas.getByTestId('large-rate')
        expect(large).toHaveTextContent('1 WTMR ≈ 123.45M USDC')
        await userEvent.hover(large.firstElementChild!)
        const largeTip = await screen.findByRole('tooltip')
        expect(largeTip).toHaveTextContent('1 WTMR = 123,456,789 USDC')
        await userEvent.unhover(large.firstElementChild!)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const sub = canvas.getByTestId('sub-rate')
        expect(sub.querySelector('sub')).toHaveTextContent('7')
        expect(sub).toHaveTextContent('1 WTMR ≈ 0.071234 USDC')
        await userEvent.hover(sub.firstElementChild!)
        const subTip = await screen.findByRole('tooltip')
        expect(subTip).toHaveTextContent(`1 WTMR ≈ ${SUB_RATE.detail} USDC`)
        await userEvent.unhover(sub.firstElementChild!)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const exactReserve = canvas.getByTestId('reserve-exact')
        expect(exactReserve).toHaveTextContent('1,000 NUMN')
        await userEvent.hover(exactReserve)
        expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(exactReserve)

        const approxReserve = canvas.getByTestId('reserve-approx')
        expect(approxReserve).toHaveTextContent('≈1,234.56 NUMN')
        await userEvent.hover(approxReserve.firstElementChild!)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(fmtBalance(APPROX_RESERVE, 18, 'NUMN'))
        await userEvent.unhover(approxReserve.firstElementChild!)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        expectFits(canvas.getByTestId('reserve-breakable').firstElementChild!)
    },
}
