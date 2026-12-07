import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, spyOn, waitFor, within} from 'storybook/test'
import {collectDecodedCallAddresses, collectDecodedLogAddresses, plainEvmLabel, RECEIPT_TOKEN_TIP, resolveEvmLabel, tokenMapOf, uniqueEvmAddresses, ZERO_ADDRESS} from '@/lib/evmLabels'
import {shortHash} from '@/lib/format'
import {HEAD, chainInfo, hashOf, squidId} from '../../../mock/fixtures.js'
import {evmTxHash} from '../../../mock/fixtures/blocks.js'
import {evmAddress, NUMN, pair, token, WTMR} from '../../../mock/fixtures/evm.js'
import {expectFits} from '../../.storybook/fit'
import {withNetworkConfig} from '../../.storybook/networkConfig'
import {BlockLink, EventLink, EvmAddrLink, EvmTxLink, ExtrinsicLink, Jump} from './links'
import {EvmLabelsProvider, WellKnownProvider} from './wellKnown'

const meta = {title: 'Components/Links'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-[220px_minmax(0,1fr)] items-center gap-4 py-2 text-sm">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

const ADDRESS = '0x' + hashOf('evm', 1).slice(2, 42)

export const BlockHeightLengths: Story = {
    render: () => (
        <>
            <Case label="genesis">
                <BlockLink height={0} />
            </Case>
            <Case label="head">
                <BlockLink height={HEAD} />
            </Case>
            <Case label="largest height the schema holds">
                <BlockLink height={2_147_483_647} />
            </Case>
        </>
    ),
}

export const BlockStatuses: Story = {
    render: () => (
        <>
            <Case label="finalized">
                <BlockLink height={chainInfo.finalizedHead} />
            </Case>
            <Case label="indexed, not finalized yet">
                <BlockLink height={HEAD} />
            </Case>
            <Case label="past the indexed head">
                <BlockLink height={HEAD + 1} />
            </Case>
        </>
    ),
    play: async ({canvas}) => {
        await expect(canvas.getAllByRole('img').map(icon => icon.getAttribute('aria-label'))).toEqual(['Finalized', 'Confirming'])
        await expect(canvas.getByRole('link', {name: `#${(HEAD + 1).toLocaleString('en-US')}`}).parentElement!.querySelector('svg')).toBeNull()
    },
}

export const ExtrinsicIdForms: Story = {
    render: () => (
        <>
            <Case label="first in its block">
                <ExtrinsicLink id={squidId(HEAD, 0)} />
            </Case>
            <Case label="deep in a busy block">
                <ExtrinsicLink id={squidId(4_962, 2_048)} />
            </Case>
            <Case label="id outside the indexer form">
                <ExtrinsicLink id="4962-2" />
            </Case>
        </>
    ),
}

export const EventIdLengths: Story = {
    render: () => (
        <>
            <Case label="first event of genesis">
                <EventLink height={0} index={0} />
            </Case>
            <Case label="last event of a payout block">
                <EventLink height={HEAD} index={3_693} />
            </Case>
        </>
    ),
}

const SHORT_ADDRESS = `${ADDRESS.slice(0, 6)}…${ADDRESS.slice(-4)}`

// an EVM address shortens like any hex, 0x4…4, and a full one in a table cell
// falls back to that on a phone
export const EvmAddressShortFullAndInCell: Story = {
    render: () => (
        <>
            <Case label="short">
                <EvmAddrLink addr={ADDRESS} />
            </Case>
            <Case label="full">
                <EvmAddrLink addr={ADDRESS} full />
            </Case>
            <Case label="full in a table cell">
                <table>
                    <tbody>
                        <tr>
                            <td>
                                <EvmAddrLink addr={ADDRESS} full />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </Case>
        </>
    ),
    play: async ({canvas, canvasElement}) => {
        const [short, full, cell] = canvas.getAllByRole('link')
        await expect(short).toHaveTextContent(SHORT_ADDRESS)
        await expect(full.textContent).toContain(ADDRESS)
        const phone = window.matchMedia('(max-width: 639px)').matches
        const shown = [...cell.querySelectorAll('span')].filter(s => s.offsetParent != null && s.childElementCount <= 1).map(s => s.textContent)
        await expect(shown).toContain(phone ? SHORT_ADDRESS : ADDRESS)
        expect(canvasElement.textContent).not.toContain(`${ADDRESS.slice(0, 7)}…`)
    },
}

const BRIDGE_EVM = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const BRIDGE_DEPLOYER = '0xc72c05f9a8605f69a05c4f88c386454fc9522778'
const CONTRACT_ADDR = evmAddress(42)

export const EvmAddressWellKnown: Story = {
    render: () => (
        <>
            <Case label="short">
                <EvmAddrLink addr={BRIDGE_EVM} />
            </Case>
            <Case label="full">
                <EvmAddrLink addr={BRIDGE_EVM} full />
            </Case>
        </>
    ),
    play: async ({canvas, userEvent}) => {
        const [short, full] = canvas.getAllByRole('link')
        await expect(short).toHaveTextContent('Hyperlane Bridge')
        await expect(full).toHaveTextContent('Hyperlane Bridge')
        await userEvent.hover(full)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(BRIDGE_EVM)
    },
}

const ROUTER_EVM = evmAddress(902)
const LABEL_24_EVM = evmAddress(903)
const LABEL_25_EVM = evmAddress(904)
const LABEL_24 = 'Protocol Router Contract'
const LABEL_25 = 'Protocol Router Contract2'

export const EvmAddressWellKnownDescriptions: Story = withNetworkConfig(
    {
        render: () => (
            <>
                <Case label="with description">
                    <EvmAddrLink addr={ROUTER_EVM} contract />
                </Case>
                <Case label="24-char label (at limit)">
                    <EvmAddrLink addr={LABEL_24_EVM} />
                </Case>
                <Case label="25-char label (over limit)">
                    <EvmAddrLink addr={LABEL_25_EVM} />
                </Case>
            </>
        ),
        play: async ({canvas, userEvent}) => {
            const [router, atLimit, overLimit] = canvas.getAllByRole('link')

            await userEvent.hover(router)
            const routerTip = await screen.findByRole('tooltip')
            expect(routerTip).toHaveTextContent('NumenDEX Router')
            expect(routerTip).toHaveTextContent('AMM swap router handling multi-hop pools')
            expect(routerTip).toHaveTextContent(ROUTER_EVM)
            await userEvent.unhover(router)

            await userEvent.hover(atLimit)
            const atLimitTip = await screen.findByRole('tooltip')
            expect(atLimitTip.textContent).toBe(LABEL_24_EVM)
            await userEvent.unhover(atLimit)

            await userEvent.hover(overLimit)
            const overLimitTip = await screen.findByRole('tooltip')
            expect(overLimitTip).toHaveTextContent(LABEL_25)
            expect(overLimitTip).toHaveTextContent(LABEL_25_EVM)
            await userEvent.unhover(overLimit)
        },
    },
    {
        accounts: {
            [ROUTER_EVM]: {
                label: 'NumenDEX Router',
                description: 'AMM swap router handling multi-hop pools',
            },
            [LABEL_24_EVM]: {label: LABEL_24},
            [LABEL_25_EVM]: {label: LABEL_25},
        },
    }
)

const DISPATCH_PRECOMPILE = '0x0000000000000000000000000000000008030000'
const NDEX_TOKEN = token(0, {name: 'NumenDEX Token', symbol: 'NDEX'})
const LP_PAIR = pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals})
const LONG_TOKEN = token(2, {name: 'Very Long Spam Token Name', symbol: 'SUPERLONGSPAMTOKENSYMBOL2026EDITION'})
const BARE_TOKEN = token(3, {name: null, symbol: null})
const LABEL_TOKENS = [WTMR, NDEX_TOKEN, LP_PAIR, LONG_TOKEN, BARE_TOKEN]
const PRECOMPILES = {[DISPATCH_PRECOMPILE]: 'Dispatch'}

const LABEL_CASES: [label: string, addr: string][] = [
    ['zero address', ZERO_ADDRESS],
    ['native ERC20', chainInfo.nativeErc20],
    ['runtime precompile', DISPATCH_PRECOMPILE],
    ['token with logo', WTMR.id],
    ['token without logo', NDEX_TOKEN.id],
    ['LP pair', LP_PAIR.id],
    ['long token symbol', LONG_TOKEN.id],
    ['token without metadata', BARE_TOKEN.id],
    ['unlabeled address', ADDRESS],
]

export const EvmAddressLabels: Story = {
    render: () => (
        <WellKnownProvider
            treasury=""
            prime=""
            evmChainId={chainInfo.evmChainId}
            nativeErc20={chainInfo.nativeErc20}
            symbol={chainInfo.symbol}
            precompiles={PRECOMPILES}
        >
            <EvmLabelsProvider tokens={LABEL_TOKENS}>
                <div className="space-y-4">
                    <div className="overflow-x-auto rounded-lg border bg-card px-4 py-2">
                        <div className="grid w-max grid-cols-[170px_180px_auto_130px] items-center gap-x-6 gap-y-2.5 text-sm">
                            <span className="text-xs font-medium text-muted-foreground">Case</span>
                            <span className="text-xs font-medium text-muted-foreground">Compact</span>
                            <span className="text-xs font-medium text-muted-foreground">Full</span>
                            <span className="text-xs font-medium text-muted-foreground">Plain</span>
                            {LABEL_CASES.flatMap(([name, addr]) => [
                                <span key={`${name}-k`} className="text-xs text-muted-foreground">
                                    {name}
                                </span>,
                                <div key={`${name}-c`} data-testid={`compact-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} />
                                </div>,
                                <div key={`${name}-f`} data-testid={`full-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} full />
                                </div>,
                                <div key={`${name}-p`} data-testid={`plain-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} plain />
                                </div>,
                            ])}
                        </div>
                    </div>
                    <div data-testid="muted-surface" className="max-w-full space-y-2 rounded-lg border bg-background p-3 font-code text-xs">
                        <div>
                            <EvmAddrLink addr={ZERO_ADDRESS} full />
                        </div>
                        <div>
                            <EvmAddrLink addr={WTMR.id} />
                        </div>
                    </div>
                </div>
            </EvmLabelsProvider>
        </WellKnownProvider>
    ),
    play: async ({canvas, userEvent}) => {
        const zeroCompact = within(canvas.getByTestId('compact-zero address')).getByRole('link')
        await expect(zeroCompact).toHaveTextContent('Zero Address')
        await expect(zeroCompact).toHaveAttribute('href', `/address/${ZERO_ADDRESS}`)

        const nativeCompact = within(canvas.getByTestId('compact-native ERC20')).getByRole('link')
        await expect(nativeCompact).toHaveTextContent('NUMN (native)')

        const precompileCompact = within(canvas.getByTestId('compact-runtime precompile')).getByRole('link')
        await expect(precompileCompact).toHaveTextContent('Dispatch precompile')

        const wtmrCompact = within(canvas.getByTestId('compact-token with logo')).getByRole('link')
        await expect(wtmrCompact).toHaveTextContent('wWTMR')
        expect(wtmrCompact.querySelector('img')).not.toBeNull()

        const lpCompact = within(canvas.getByTestId('compact-LP pair')).getByRole('link')
        await expect(lpCompact).toHaveTextContent('LP NUMN/wWTMR')

        const bareCompact = within(canvas.getByTestId('compact-token without metadata')).getByRole('link')
        await expect(bareCompact).toHaveTextContent(shortHash(BARE_TOKEN.id))

        const plainWtmr = within(canvas.getByTestId('plain-token with logo')).getByRole('link')
        await expect(plainWtmr).toHaveTextContent(shortHash(WTMR.id))

        const fullNative = canvas.getByTestId('full-native ERC20')
        await expect(within(fullNative).getByRole('link')).toHaveTextContent(chainInfo.nativeErc20)
        await expect(fullNative).toHaveTextContent('NUMN (native)')

        await userEvent.hover(wtmrCompact)
        const wtmrTip = await screen.findByRole('tooltip')
        await expect(wtmrTip).toHaveTextContent('Wrapped WTMR')
        await expect(wtmrTip).toHaveTextContent(WTMR.id)

        await userEvent.hover(lpCompact)
        const lpTip = await screen.findByRole('tooltip')
        await expect(lpTip).toHaveTextContent(RECEIPT_TOKEN_TIP)
        await expect(lpTip).toHaveTextContent(LP_PAIR.id)
        await userEvent.unhover(lpCompact)

        expectFits(canvas.getByTestId('muted-surface'))

        const ctx = {
            evmChainId: chainInfo.evmChainId,
            nativeErc20: chainInfo.nativeErc20,
            symbol: chainInfo.symbol,
            precompiles: PRECOMPILES,
            tokens: tokenMapOf(LABEL_TOKENS),
        }
        expect(resolveEvmLabel(ZERO_ADDRESS, ctx)).toEqual({kind: 'zero', text: 'Zero Address'})
        expect(plainEvmLabel(ZERO_ADDRESS, ctx)).toBe('Zero Address')
        expect(resolveEvmLabel(BRIDGE_EVM, ctx)?.kind).toBe('wellKnown')
        expect(plainEvmLabel(LP_PAIR.id, ctx)).toBe('LP NUMN/wWTMR')
        expect(plainEvmLabel(ADDRESS, ctx)).toBe(shortHash(ADDRESS))
        expect(uniqueEvmAddresses([ZERO_ADDRESS, WTMR.id.toUpperCase(), WTMR.id, 'not-hex', null])).toEqual([WTMR.id])
        const nested = evmAddress(44)
        expect(
            collectDecodedCallAddresses({
                name: 'f',
                signature: 'f()',
                selector: '0x00000000',
                source: 'builtin',
                params: [{index: 0, name: 'x', type: 'tuple', value: {kind: 'tuple', fields: [['a', {kind: 'list', items: [{kind: 'address', address: nested}]}]]}}],
            })
        ).toEqual([nested])
        expect(
            collectDecodedLogAddresses([
                {
                    id: '1',
                    logIndex: 0,
                    address: WTMR.id,
                    topics: [{raw: '0x0', decoded: {kind: 'address', address: ZERO_ADDRESS}, hashed: false}],
                    rawData: '0x',
                    event: {name: 'T', source: 'builtin', params: [], dataParams: [{name: 'to', type: 'address', value: {kind: 'address', address: nested}}]},
                },
            ])
        ).toEqual([WTMR.id, ZERO_ADDRESS, nested])
    },
}

const CONTRACT_MARK_CASES: [label: string, addr: string, expectSc: boolean][] = [
    ['unlabeled contract', CONTRACT_ADDR, true],
    ['unlabeled EOA', ADDRESS, false],
    ['well-known contract', BRIDGE_EVM, true],
    ['well-known EOA', BRIDGE_DEPLOYER, false],
    ['token contract', WTMR.id, true],
    ['LP pair contract', LP_PAIR.id, true],
    ['native ERC20', chainInfo.nativeErc20, true],
    ['zero address', ZERO_ADDRESS, false],
]

export const ContractMarks: Story = {
    render: () => (
        <WellKnownProvider
            treasury=""
            prime=""
            evmChainId={chainInfo.evmChainId}
            nativeErc20={chainInfo.nativeErc20}
            symbol={chainInfo.symbol}
            precompiles={PRECOMPILES}
        >
            <EvmLabelsProvider tokens={LABEL_TOKENS} contracts={[CONTRACT_ADDR, BRIDGE_EVM, WTMR.id, LP_PAIR.id, chainInfo.nativeErc20]}>
                <div className="space-y-4">
                    <div className="overflow-x-auto rounded-lg border bg-card px-4 py-2">
                        <div className="grid w-max grid-cols-[150px_190px_auto_160px_170px] items-center gap-x-6 gap-y-2.5 text-sm">
                            <span className="text-xs font-medium text-muted-foreground">Case</span>
                            <span className="text-xs font-medium text-muted-foreground">Compact</span>
                            <span className="text-xs font-medium text-muted-foreground">Full</span>
                            <span className="text-xs font-medium text-muted-foreground">Plain</span>
                            <span className="text-xs font-medium text-muted-foreground">Suppressed</span>
                            {CONTRACT_MARK_CASES.flatMap(([name, addr]) => [
                                <span key={`${name}-k`} className="text-xs text-muted-foreground">
                                    {name}
                                </span>,
                                <div key={`${name}-c`} data-testid={`sc-compact-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} />
                                </div>,
                                <div key={`${name}-f`} data-testid={`sc-full-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} full />
                                </div>,
                                <div key={`${name}-p`} data-testid={`sc-plain-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} plain />
                                </div>,
                                <div key={`${name}-s`} data-testid={`sc-off-${name}`} className="min-w-0">
                                    <EvmAddrLink addr={addr} contract={false} />
                                </div>,
                            ])}
                        </div>
                    </div>
                    <div data-testid="sc-muted-surface" className="max-w-full space-y-2 rounded-lg border bg-background p-3 font-code text-xs">
                        <div>
                            <EvmAddrLink addr={CONTRACT_ADDR} full />
                        </div>
                        <div>
                            <EvmAddrLink addr={WTMR.id} />
                        </div>
                    </div>
                </div>
            </EvmLabelsProvider>
        </WellKnownProvider>
    ),
    play: async ({canvas, userEvent}) => {
        for (const [name, , expectSc] of CONTRACT_MARK_CASES) {
            for (const mode of ['compact', 'full', 'plain'] as const) {
                const cell = canvas.getByTestId(`sc-${mode}-${name}`)
                const mark = within(cell).queryByText('SC')
                if (expectSc) await expect(mark).toBeVisible()
                else expect(mark).toBeNull()
            }
            expect(within(canvas.getByTestId(`sc-off-${name}`)).queryByText('SC')).toBeNull()
        }

        const wtmrCell = canvas.getByTestId('sc-compact-token contract')
        const scMark = within(wtmrCell).getByText('SC')
        await userEvent.hover(scMark)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Smart contract account')
        await userEvent.unhover(scMark)

        const wtmrLink = within(wtmrCell).getByRole('link')
        await userEvent.hover(wtmrLink)
        const tokenTip = await screen.findByRole('tooltip')
        await expect(tokenTip).toHaveTextContent('Wrapped WTMR')
        await expect(tokenTip).toHaveTextContent(WTMR.id)
        await userEvent.unhover(wtmrLink)

        const midY = (el: Element) => {
            const r = el.getBoundingClientRect()
            return (r.top + r.bottom) / 2
        }
        for (const id of ['sc-compact-unlabeled contract', 'sc-plain-token contract', 'sc-full-unlabeled contract']) {
            const grp = canvas.getByTestId(id).querySelector('[class*="group/addr"]')!
            const sc = within(grp as HTMLElement).getByText('SC')
            const link = within(grp as HTMLElement).getByRole('link')
            expect(sc.getBoundingClientRect().height).toBeLessThanOrEqual(17)
            expect(link.getBoundingClientRect().left - sc.getBoundingClientRect().right).toBeGreaterThanOrEqual(3)
        }
        for (const id of ['sc-full-token contract', 'sc-full-LP pair contract', 'sc-full-native ERC20', 'sc-full-zero address']) {
            const grp = canvas.getByTestId(id).querySelector('[class*="group/addr"]')!
            const link = within(grp as HTMLElement).getByRole('link')
            const sc = within(grp as HTMLElement).queryByText('SC')
            const badge = [...grp.children].find(el => el.tagName === 'SPAN' && el !== sc)!
            if (sc) {
                expect(sc.getBoundingClientRect().height).toBeLessThanOrEqual(17)
                expect(link.getBoundingClientRect().left - sc.getBoundingClientRect().right).toBeGreaterThanOrEqual(3)
                expect(Math.abs(midY(sc) - midY(link))).toBeLessThanOrEqual(1.5)
            }
            expect(badge.getBoundingClientRect().left - link.getBoundingClientRect().right).toBeGreaterThanOrEqual(3)
            expect(Math.abs(midY(badge) - midY(link))).toBeLessThanOrEqual(1.5)
        }

        expectFits(canvas.getByTestId('sc-muted-surface'))
    },
}

export const EvmAddressCopyAndSuppressed: Story = {
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    render: () => (
        <div className="pt-8">
            <Case label="labeled contract">
                <div data-testid="labeled">
                    <EvmAddrLink addr={BRIDGE_EVM} contract />
                </div>
            </Case>
            <Case label="short">
                <div data-testid="short">
                    <EvmAddrLink addr={ADDRESS} />
                </div>
            </Case>
            <Case label="full">
                <div data-testid="full">
                    <EvmAddrLink addr={ADDRESS} full />
                </div>
            </Case>
            <Case label="suppressed">
                <div data-testid="suppressed">
                    <EvmAddrLink addr={ADDRESS} copy={false} />
                </div>
            </Case>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const labeled = canvas.getByTestId('labeled')
        const labeledLink = within(labeled).getByRole('link')
        const labeledBtn = within(labeled).getByRole('button', {name: 'Copy to clipboard'})
        await userEvent.hover(labeledBtn)
        expect(labeledLink).not.toHaveClass('bg-primary-soft')
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copy to clipboard')
        await userEvent.click(labeledBtn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(BRIDGE_EVM)
        await waitFor(() => expect(labeledBtn.querySelector('.lucide-check')).not.toBeNull())
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copied')

        const fullBtn = within(canvas.getByTestId('full')).getByRole('button', {name: 'Copy to clipboard'})
        await userEvent.click(fullBtn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(ADDRESS)

        expect(within(canvas.getByTestId('suppressed')).queryByRole('button', {name: 'Copy to clipboard'})).toBeNull()
    },
}

const TX = evmTxHash(HEAD)
const SHORT_TX = `${TX.slice(0, 6)}…${TX.slice(-4)}`

// a tx hash shows the way an EVM address does, 0x4…4 short, and a full one in
// a table cell falls back to that on a phone
export const EvmTxShortFullAndInCell: Story = {
    render: () => (
        <>
            <Case label="short">
                <EvmTxLink hash={TX} />
            </Case>
            <Case label="full">
                <EvmTxLink hash={TX} full />
            </Case>
            <Case label="full in a table cell">
                <table>
                    <tbody>
                        <tr>
                            <td>
                                <EvmTxLink hash={TX} full />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </Case>
        </>
    ),
    play: async ({canvas}) => {
        const [short, full, cell] = canvas.getAllByRole('link')
        await expect(short).toHaveTextContent(SHORT_TX)
        await expect(full.textContent).toContain(TX)
        const phone = window.matchMedia('(max-width: 639px)').matches
        const shown = [...cell.querySelectorAll('span')].filter(s => s.offsetParent != null && s.childElementCount <= 1).map(s => s.textContent)
        await expect(shown).toContain(phone ? SHORT_TX : TX)
    },
}

export const JumpAtThreeTextSizes: Story = {
    render: () => (
        <>
            {['text-xs', 'text-sm', 'text-lg'].map(size => (
                <Case key={size} label={size}>
                    <a href="https://numen-network.org" className={`${size} text-primary hover:underline`}>
                        numen-network.org <Jump />
                    </a>
                </Case>
            ))}
        </>
    ),
}
