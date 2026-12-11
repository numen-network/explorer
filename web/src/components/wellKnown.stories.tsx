import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import type {IdentityRef} from '@/lib/identity'
import {ss58Encode} from '@/lib/ss58'
import {chainInfo, person} from '../../../mock/fixtures.js'
import {evmAddress, WTMR} from '../../../mock/fixtures/evm.js'
import {MOCK_TOKEN_LOGO, withNetworkConfig} from '../../.storybook/networkConfig'
import AccountLink from './AccountLink'
import {shortAddr} from './AddressText'
import {EvmAddrLink} from './links'
import TokenIcon from './TokenIcon'
import {WellKnownProvider} from './wellKnown'

const meta = {title: 'Components/WellKnown'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const ss58 = (hex: string) => ss58Encode(hex, chainInfo.ss58)

const TREASURY = ss58(chainInfo.treasuryAccount)
const PRIME = person(0)
const BRIDGE_EVM = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const BRIDGE_HEX = BRIDGE_EVM + 'ee'.repeat(12)

const CASES: [label: string, id: string, acc?: IdentityRef][] = [
    ['treasury', chainInfo.treasuryAccount],
    ['prime with an identity of its own', PRIME.id, PRIME],
    ['network well-known account', BRIDGE_HEX],
    ['identity', person(1).id, person(1)],
    ['no identity', person(2).id],
]

function Grid({children}: {children: ReactNode}) {
    return (
        <div className="overflow-x-auto">
            <div className="grid w-max grid-cols-[220px_repeat(3,auto)] items-center gap-x-8 gap-y-3 text-sm">
                <span />
                <span className="text-xs text-muted-foreground">list line</span>
                <span className="text-xs text-muted-foreground">full</span>
                <span className="text-xs text-muted-foreground">plain</span>
                {children}
            </div>
        </div>
    )
}

const lines = CASES.flatMap(([label, id, acc]) => [
    <span key={label} className="text-xs text-muted-foreground">
        {label}
    </span>,
    <AccountLink key={`${label} line`} addr={ss58(id)} acc={acc} />,
    <AccountLink key={`${label} full`} addr={ss58(id)} acc={acc} full />,
    <AccountLink key={`${label} plain`} addr={ss58(id)} acc={acc} plain />,
])

function readPrecedenceRows(root: HTMLElement) {
    const links = within(root).getAllByRole('link')
    return CASES.map(([label], row) => {
        const [line, full, plain] = links.slice(row * 3, row * 3 + 3)
        return [label, line.textContent, row === 4 ? full.innerText.trim() : full.textContent, plain.textContent]
    })
}

export const TreasuryAndPrimePrecedence: Story = {
    render: () => (
        <div className="space-y-8">
            <div data-testid="with-prime" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Prime set</div>
                <WellKnownProvider treasury={TREASURY} prime={ss58(PRIME.id)} evmChainId={chainInfo.evmChainId}>
                    <Grid>{lines}</Grid>
                </WellKnownProvider>
            </div>
            <div data-testid="no-prime" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Prime empty</div>
                <WellKnownProvider treasury={TREASURY} prime="" evmChainId={chainInfo.evmChainId}>
                    <Grid>{lines}</Grid>
                </WellKnownProvider>
            </div>
        </div>
    ),
    play: async ({canvas}) => {
        const bareFull = ss58(person(2).id)
        const bareShort = shortAddr(bareFull)
        const expected = (primeLabel: string) => [
            ['treasury', '\u{1F3DB}\u{FE0F}Treasury', '\u{1F3DB}\u{FE0F}Treasury', shortAddr(TREASURY)],
            ['prime with an identity of its own', primeLabel, primeLabel, shortAddr(ss58(PRIME.id))],
            ['network well-known account', '\u{1F309}Hyperlane Bridge', '\u{1F309}Hyperlane Bridge', shortAddr(ss58(BRIDGE_HEX))],
            ['identity', 'Orbit Labs', 'Orbit Labs', shortAddr(ss58(person(1).id))],
            ['no identity', bareShort, bareFull, bareShort],
        ]

        expect(readPrecedenceRows(canvas.getByTestId('with-prime'))).toEqual(expected('\u{1F511}Prime'))
        expect(readPrecedenceRows(canvas.getByTestId('no-prime'))).toEqual(expected('Polaris Guild'))
    },
}

export const NetworkAccountsScopedToMainnet: Story = {
    render: () => (
        <div className="space-y-4 text-sm">
            <WellKnownProvider treasury={TREASURY} prime="" evmChainId={32026}>
                <div data-testid="mainnet" className="flex flex-wrap items-center gap-6">
                    <AccountLink addr={ss58(BRIDGE_HEX)} />
                    <EvmAddrLink addr={BRIDGE_EVM} full />
                </div>
            </WellKnownProvider>
            <WellKnownProvider treasury={TREASURY} prime="" evmChainId={320261}>
                <div data-testid="testnet" className="flex flex-wrap items-center gap-6">
                    <AccountLink addr={ss58(BRIDGE_HEX)} />
                    <EvmAddrLink addr={BRIDGE_EVM} />
                </div>
            </WellKnownProvider>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const mainnet = within(canvas.getByTestId('mainnet'))
        const [ss58Link, evmLink] = mainnet.getAllByRole('link')
        await expect(ss58Link).toHaveTextContent('Hyperlane Bridge')
        await expect(evmLink).toHaveTextContent('Hyperlane Bridge')
        await userEvent.hover(evmLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(BRIDGE_EVM)
        await userEvent.unhover(evmLink)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const testnet = within(canvas.getByTestId('testnet'))
        for (const link of testnet.getAllByRole('link')) await expect(link).not.toHaveTextContent('Hyperlane Bridge')
    },
}

const ROUTER_EVM = evmAddress(901)
const ROUTER_HEX = ROUTER_EVM + 'ee'.repeat(12)

export const ContractWithoutEmoji: Story = withNetworkConfig(
    {
        render: () => (
            <WellKnownProvider treasury={TREASURY} prime="" evmChainId={32026}>
                <Grid>
                    <span className="text-xs text-muted-foreground">SS58 mapped</span>
                    <AccountLink addr={ss58(ROUTER_HEX)} />
                    <AccountLink addr={ss58(ROUTER_HEX)} full />
                    <AccountLink addr={ss58(ROUTER_HEX)} plain />
                    <span className="text-xs text-muted-foreground">EVM contract</span>
                    <EvmAddrLink addr={ROUTER_EVM} contract />
                    <EvmAddrLink addr={ROUTER_EVM} full contract />
                    <EvmAddrLink addr={ROUTER_EVM} plain contract />
                </Grid>
            </WellKnownProvider>
        ),
        play: async ({canvas, userEvent}) => {
            const links = canvas.getAllByRole('link')
            await expect(links).toHaveLength(6)
            for (const labeled of [links[0], links[1], links[3], links[4]]) {
                await expect(labeled).toHaveTextContent('NumenDEX Router')
                expect(labeled.querySelector('[aria-hidden]')).toBeNull()
            }
            await expect(links[2]).toHaveTextContent(shortAddr(ss58(ROUTER_HEX)))
            await expect(links[2]).not.toHaveTextContent('NumenDEX Router')
            await expect(links[5]).toHaveTextContent(shortHash(ROUTER_EVM))
            await expect(links[5]).not.toHaveTextContent('NumenDEX Router')

            await userEvent.hover(links[3])
            const tip = await screen.findByRole('tooltip')
            expect(tip).toHaveTextContent('NumenDEX Router')
            expect(tip).toHaveTextContent('Automated market maker router for token swaps')
            expect(tip).toHaveTextContent(ROUTER_EVM)
            await userEvent.unhover(links[3])
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        },
    },
    {
        accounts: {
            [ROUTER_EVM]: {
                label: 'NumenDEX Router',
                project: 'NumenDEX',
                website: 'https://dex.numen-network.org',
                description: 'Automated market maker router for token swaps',
            },
        },
    }
)

const CUSTOM_TOKEN = evmAddress(905)
const DISPATCH_PRECOMPILE = '0x0000000000000000000000000000000008030000'

function Row({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-6 gap-y-1.5 py-2.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

// explicit tokenProfiles override global assets on the provider, inherit into
// nested providers on the same chainId, and reset when chainId changes
export const NestedProviderAndTokenProfiles: Story = {
    render: () => (
        <WellKnownProvider
            treasury={TREASURY}
            prime=""
            evmChainId={32026}
            nativeErc20={chainInfo.nativeErc20}
            symbol={chainInfo.symbol}
            precompiles={{[DISPATCH_PRECOMPILE]: 'Dispatch'}}
            tokenProfiles={{[CUSTOM_TOKEN]: {logo: MOCK_TOKEN_LOGO}}}
        >
            <div className="divide-y rounded-lg border bg-card px-4 py-1">
                <Row label="explicit tokenProfiles">
                    <div className="flex flex-wrap items-center gap-4">
                        <span data-testid="explicit-custom">
                            <TokenIcon addr={CUSTOM_TOKEN.toUpperCase()} />
                            Custom token
                        </span>
                        <span data-testid="explicit-wtmr">
                            <TokenIcon addr={WTMR.id} />
                            WTMR omitted
                        </span>
                    </div>
                </Row>
                <WellKnownProvider treasury="" prime="" evmChainId={32026}>
                    <Row label="nested same chainId">
                        <div className="flex flex-wrap items-center gap-4">
                            <span data-testid="same-custom">
                                <TokenIcon addr={CUSTOM_TOKEN} />
                                Inherited logo
                            </span>
                            <span data-testid="same-native">
                                <EvmAddrLink addr={chainInfo.nativeErc20} />
                            </span>
                            <span data-testid="same-precompile">
                                <EvmAddrLink addr={DISPATCH_PRECOMPILE} />
                            </span>
                        </div>
                    </Row>
                </WellKnownProvider>
                <WellKnownProvider treasury="" prime="" evmChainId={320261}>
                    <Row label="nested different chainId">
                        <div className="flex flex-wrap items-center gap-4">
                            <span data-testid="other-custom">
                                <TokenIcon addr={CUSTOM_TOKEN} />
                                Custom dropped
                            </span>
                            <span data-testid="other-wtmr">
                                <TokenIcon addr={WTMR.id} />
                                WTMR absent
                            </span>
                        </div>
                    </Row>
                </WellKnownProvider>
            </div>
        </WellKnownProvider>
    ),
    play: async ({canvas}) => {
        const explicitCustom = canvas.getByTestId('explicit-custom').querySelector('img')
        expect(explicitCustom).not.toBeNull()
        expect(explicitCustom).toHaveAttribute('src', MOCK_TOKEN_LOGO)
        expect(canvas.getByTestId('explicit-wtmr').querySelector('img')).toBeNull()

        const sameCustom = canvas.getByTestId('same-custom').querySelector('img')
        expect(sameCustom).not.toBeNull()
        expect(sameCustom).toHaveAttribute('src', MOCK_TOKEN_LOGO)
        await expect(within(canvas.getByTestId('same-native')).getByRole('link')).toHaveTextContent('NUMN (native)')
        await expect(within(canvas.getByTestId('same-precompile')).getByRole('link')).toHaveTextContent('Dispatch precompile')

        expect(canvas.getByTestId('other-custom').querySelector('img')).toBeNull()
        expect(canvas.getByTestId('other-wtmr').querySelector('img')).toBeNull()
    },
}
