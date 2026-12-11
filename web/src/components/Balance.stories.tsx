import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {CHAIN, MAX_U128, PLANCK} from '../../../mock/fixtures/accounts.js'
import {numn} from '../../../mock/fixtures.js'
import Balance from './Balance'

const meta = {title: 'Components/Balance'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// where the ink stops is the point
const CASES: [label: string, planck: string | bigint, ink: string, dim: string][] = [
    ['zero', '0', '0.', '000000000000000000'],
    ['one planck', PLANCK, '0.', '000000000000000001'],
    ['whole', numn(1_250), '1,250.', '000000000000000000'],
    ['one decimal', numn(1_250.5), '1,250.5', '00000000000000000'],
    ['two decimals from a bigint', 7n * 10n ** 18n + 120_000_000_000_000_005n, '7.12', '0000000000000005'],
    ['four decimals', numn(0.1234), '0.1234', '00000000000000'],
    ['fourth decimal lone digit', numn(0.0001), '0.0001', '00000000000000'],
    ['fifth decimal lone digit', numn(0.00001), '0.', '000010000000000000'],
    ['zero after the first decimal', numn(7.0105), '7.0105', '00000000000000'],
    ['ink past the fourth decimal', '1234567890123456789', '1.2345', '67890123456789'],
    ['issuance scale', '602518848000000000000000000', '602,518,848.', '000000000000000000'],
    ['u128 ceiling', MAX_U128, '340,282,366,920,938,463,463.3746', '07431768211455'],
]

// a figure wraps the way the balance card wraps it
export const Values: Story = {
    render: () => (
        <div className="grid gap-y-2 font-mono text-sm sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center sm:gap-x-6">
            {CASES.map(([label, planck]) => (
                <div key={label} className="grid sm:contents">
                    <span className="font-sans text-xs text-muted-foreground">{label}</span>
                    <span className="wrap-anywhere" data-case={label}>
                        <Balance planck={planck} chain={CHAIN} />
                    </span>
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [label, , ink, dim] of CASES) {
            const root = canvasElement.querySelector(`[data-case="${label}"] > span`)!
            const faint = root.querySelector('.text-dim')!
            const prefix = root.firstChild!.textContent
            const suffix = [...root.childNodes].slice(2).map(n => n.textContent).join('')
            expect({label, ink: prefix, dim: faint.textContent, suffix}).toEqual({label, ink, dim, suffix: ` ${CHAIN.symbol}`})
            expect(prefix!.split('.')[1].length + faint.textContent!.length).toBe(CHAIN.decimals)
        }
    },
}
