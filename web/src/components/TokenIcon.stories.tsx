import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {WellKnownProvider} from '@/components/wellKnown'
import {chainInfo} from '../../../mock/fixtures.js'
import {token, WTMR} from '../../../mock/fixtures/evm.js'
import TokenIcon from './TokenIcon'

const meta = {title: 'Components/TokenIcon'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// the icon is sized in em, so each line shows it against a different text size
function Lines({chainId, addr, label}: {chainId: number; addr: string; label: string}) {
    return (
        <WellKnownProvider treasury="" prime="" evmChainId={chainId}>
            {['text-xs', 'text-sm', 'text-lg font-semibold'].map(size => (
                <div key={size} className={`${size} py-1`}>
                    <TokenIcon addr={addr} />
                    {label}
                </div>
            ))}
        </WellKnownProvider>
    )
}

export const KnownLogo: Story = {
    render: () => <Lines chainId={chainInfo.evmChainId} addr={WTMR.id} label={WTMR.name} />,
}

export const NoLogo: Story = {
    render: () => <Lines chainId={chainInfo.evmChainId} addr={token(0).id} label={token(0).name} />,
}

export const KnownAddressOnOtherChain: Story = {
    render: () => <Lines chainId={1} addr={WTMR.id} label={WTMR.name} />,
}

export const Sizes: Story = {
    render: () => (
        <WellKnownProvider treasury="" prime="" evmChainId={chainInfo.evmChainId}>
            <div className="flex flex-wrap items-center gap-6 text-sm">
                <div data-testid="inline">
                    <TokenIcon addr={WTMR.id} size="inline" />
                    inline
                </div>
                <div data-testid="md" className="flex items-center gap-2">
                    <TokenIcon addr={WTMR.id} size="md" />
                    md (28px)
                </div>
                <div data-testid="lg" className="flex items-center gap-2">
                    <TokenIcon addr={WTMR.id} size="lg" />
                    lg (40px)
                </div>
            </div>
        </WellKnownProvider>
    ),
    play: async ({canvas}) => {
        const inlineImg = canvas.getByTestId('inline').querySelector('img')!
        const mdImg = canvas.getByTestId('md').querySelector('img')!
        const lgImg = canvas.getByTestId('lg').querySelector('img')!
        expect(mdImg.getBoundingClientRect().width).toBe(28)
        expect(lgImg.getBoundingClientRect().width).toBe(40)
        expect(inlineImg.getBoundingClientRect().width).toBeLessThan(28)
    },
}
