import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {chainInfo} from '../../../mock/fixtures.js'
import {token, WTMR} from '../../../mock/fixtures/evm.js'
import TokenIcon from './TokenIcon'

const meta = {title: 'Components/TokenIcon'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Row({label, testId, children}: {label: string; testId: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-start gap-x-4 gap-y-1.5 py-2.5 text-sm sm:grid-cols-[180px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div data-testid={testId} className="min-w-0">
                {children}
            </div>
        </div>
    )
}

// the inline icon scales in em with its surrounding text
function Lines({chainId, addr, label}: {chainId: number; addr: string; label: string}) {
    return (
        <WellKnownProvider treasury="" prime="" evmChainId={chainId}>
            {['text-xs', 'text-sm', 'text-lg font-semibold'].map(size => (
                <div key={size} className={`${size} py-0.5`}>
                    <TokenIcon addr={addr} />
                    {label}
                </div>
            ))}
        </WellKnownProvider>
    )
}

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1">
            <Row label="known logo (em scaling)" testId="known">
                <Lines chainId={chainInfo.evmChainId} addr={WTMR.id} label={WTMR.name} />
            </Row>
            <Row label="unknown token address" testId="no-logo">
                <Lines chainId={chainInfo.evmChainId} addr={token(0).id} label={token(0).name} />
            </Row>
            <Row label="known address on other chain" testId="other-chain">
                <Lines chainId={1} addr={WTMR.id} label={WTMR.name} />
            </Row>
            <Row label="sizes (inline, md, lg)" testId="sizes">
                <WellKnownProvider treasury="" prime="" evmChainId={chainInfo.evmChainId}>
                    <div className="flex flex-wrap items-center gap-6 text-sm">
                        <div data-testid="size-inline">
                            <TokenIcon addr={WTMR.id} size="inline" />
                            inline
                        </div>
                        <div data-testid="size-md" className="flex items-center gap-2">
                            <TokenIcon addr={WTMR.id} size="md" />
                            md (28px)
                        </div>
                        <div data-testid="size-lg" className="flex items-center gap-2">
                            <TokenIcon addr={WTMR.id} size="lg" />
                            lg (40px)
                        </div>
                    </div>
                </WellKnownProvider>
            </Row>
        </div>
    ),
    play: async ({canvas}) => {
        const knownImgs = [...canvas.getByTestId('known').querySelectorAll('img')]
        expect(knownImgs).toHaveLength(3)
        for (const img of knownImgs) expect(img).toHaveAttribute('alt', '')
        const [xsW, smW, lgW] = knownImgs.map(img => img.getBoundingClientRect().width)
        expect(xsW).toBeGreaterThan(0)
        expect(smW).toBeGreaterThan(xsW)
        expect(lgW).toBeGreaterThan(smW)

        expect(canvas.getByTestId('no-logo').querySelector('img')).toBeNull()
        expect(canvas.getByTestId('other-chain').querySelector('img')).toBeNull()

        const inlineImg = canvas.getByTestId('size-inline').querySelector('img')!
        const mdImg = canvas.getByTestId('size-md').querySelector('img')!
        const lgImg = canvas.getByTestId('size-lg').querySelector('img')!
        for (const img of [inlineImg, mdImg, lgImg]) expect(img).toHaveAttribute('alt', '')
        expect(mdImg.getBoundingClientRect().width).toBe(28)
        expect(lgImg.getBoundingClientRect().width).toBe(40)
        expect(inlineImg.getBoundingClientRect().width).toBeLessThan(28)
    },
}
