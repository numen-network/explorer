import type {Decorator, Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, spyOn, waitFor, within} from 'storybook/test'
import type {IdentityRef} from '@/lib/identity'
import {ss58Encode} from '@/lib/ss58'
import {PRIME_KEY, TREASURY} from '../../../mock/fixtures/accounts.js'
import {acct, chainInfo, hashOf, identity, PEOPLE, subOf} from '../../../mock/fixtures.js'
import {expectFits, expectInContentBox, expectOneLine} from '../../.storybook/fit'
import AccountLink from './AccountLink'
import {shortAddr} from './AddressText'
import {shortHash} from '@/lib/format'
import {WellKnownProvider} from './wellKnown'

const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

const meta = {title: 'Components/AccountLink', decorators: [wellKnown]} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const addr = (acc: {id: string}) => ss58Encode(acc.id, chainInfo.ss58)
const short = (acc: {id: string}) => shortAddr(addr(acc))

// the text each link shows and the mark its judgement badge draws
const shown = (links: HTMLElement[]) => links.map(l => [l.textContent, [...(l.querySelector('svg')?.classList ?? [])].find(c => c.startsWith('lucide-')) ?? null])

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[220px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

const [polaris, orbit, bare, redshift, spamlord, nova, muddy, longName, sub] = PEOPLE

const anon = acct(26, identity(null, {judgements: ['KnownGood']}))
const anonSpam = acct(27, identity(null, {judgements: ['Erroneous']}))
const anonSub = acct(29, subOf(anon, 'payouts'))

const CASES: [string, IdentityRef & {id: string}][] = [
    ['KnownGood', polaris],
    ['Reasonable', orbit],
    ['OutOfDate', redshift],
    ['FeePaid', nova],
    ['no judgement yet', muddy],
    ['Unknown', acct(21, identity('Quiet Registry', {judgements: ['Unknown']}))],
    ['LowQuality', acct(22, identity('Lowball Ltd', {judgements: ['LowQuality']}))],
    ['Erroneous', spamlord],
    ['Erroneous beats KnownGood', acct(23, identity('Mixed Signals', {judgements: ['KnownGood', 'Erroneous']}))],
    ['sub of a judged super', sub],
    ['sub with its own registration', acct(24, identity('Polaris Payouts', {judgements: []}), {identitySubName: 'payouts', identitySuper: polaris})],
    ['sub filed under a hash', acct(25, {identitySubName: null, identitySubData: {__kind: 'BlakeTwo256', value: hashOf('sub', 1)}, identitySuper: polaris})],
    ['KnownGood, no display', anon],
    ['Erroneous, no display', anonSpam],
    ['no display, a username', acct(28, identity(null, {judgements: ['KnownGood']}), {username: 'anon.numen'})],
    ['sub of a super with no display', anonSub],
    ['a username and no identity', acct(30, {username: 'satoshi.numen'})],
    ['a username beside a display', acct(31, identity('Nakamoto Labs'), {username: 'satoshin.numen'})],
    ['no identity', bare],
]

export const EveryIdentity: Story = {
    render: () => (
        <>
            {CASES.map(([label, acc]) => (
                <Case key={label} label={label}>
                    <AccountLink addr={addr(acc)} acc={acc} />
                </Case>
            ))}
        </>
    ),
    play: async ({canvas}) =>
        expect(shown(canvas.getAllByRole('link'))).toEqual([
            ['Polaris Guild', 'lucide-circle-check'],
            ['Orbit Labs', 'lucide-circle-check'],
            ['Redshift', 'lucide-circle-alert'],
            ['Nova Fund', 'lucide-circle-question-mark'],
            ['Muddy Waters', 'lucide-circle-question-mark'],
            ['Quiet Registry', 'lucide-circle-question-mark'],
            ['Lowball Ltd', 'lucide-circle-x'],
            ['Spamlord', 'lucide-circle-x'],
            ['Mixed Signals', 'lucide-circle-x'],
            ['Polaris Guild/payouts', 'lucide-circle-check'],
            ['Polaris Payouts', 'lucide-circle-question-mark'],
            [`Polaris Guild/BlakeTwo256 ${shortHash(hashOf('sub', 1))}`, 'lucide-circle-check'],
            [short(anon), 'lucide-circle-check'],
            [short(anonSpam), 'lucide-circle-x'],
            ['anon.numen', 'lucide-circle-check'],
            [short(anonSub), 'lucide-circle-check'],
            ['satoshi.numen', null],
            ['Nakamoto Labs', 'lucide-circle-check'],
            [short(bare), null],
        ]),
}

export const WellKnown: Story = {
    render: () => (
        <>
            <Case label="treasury">
                <AccountLink addr={addr(TREASURY)} />
            </Case>
            <Case label="prime key over its identity">
                <AccountLink addr={addr(PRIME_KEY)} acc={PRIME_KEY} />
            </Case>
            <Case label="treasury, plain">
                <AccountLink plain full addr={addr(TREASURY)} />
            </Case>
        </>
    ),
    play: async ({canvas}) => {
        const [treasury, prime, plain] = canvas.getAllByRole('link')
        expect([treasury.textContent, treasury.querySelector('[aria-hidden]')?.textContent ?? null, treasury.querySelector('svg')]).toEqual(['\u{1F3DB}\u{FE0F}Treasury', '\u{1F3DB}\u{FE0F}', null])
        expect([prime.textContent, prime.querySelector('[aria-hidden]')?.textContent ?? null, prime.querySelector('svg')]).toEqual(['\u{1F511}Prime', '\u{1F511}', null])
        expect([plain.innerText, plain.querySelector('[aria-hidden]'), plain.querySelector('svg')]).toEqual([addr(TREASURY), null, null])
    },
}

export const AddressOnly: Story = {
    render: () => (
        <>
            <Case label="short">
                <AccountLink addr={addr(bare)} />
            </Case>
            <Case label="full">
                <AccountLink full addr={addr(bare)} />
            </Case>
            <Case label="full, judged with no display">
                <AccountLink full addr={addr(anon)} acc={anon} />
            </Case>
            <Case label="plain hides the identity">
                <AccountLink plain addr={addr(polaris)} acc={polaris} />
            </Case>
        </>
    ),
    play: async ({canvas}) => {
        const links = canvas.getAllByRole('link')
        const badge = (l: HTMLElement) => [...(l.querySelector('svg')?.classList ?? [])].find(c => c.startsWith('lucide-')) ?? null
        expect(links.map(l => [l.innerText, badge(l)])).toEqual([
            [short(bare), null],
            [addr(bare), null],
            [addr(anon), 'lucide-circle-check'],
            [short(polaris), null],
        ])
    },
}

// a label truncates in a column too narrow for it, a full address wraps with
// its badge on the first line
export const NarrowColumn: Story = {
    render: () => (
        <div className="grid w-40 gap-2 rounded-md border p-2">
            <AccountLink addr={addr(longName)} acc={longName} />
            <AccountLink addr={addr(sub)} acc={sub} />
            <AccountLink full addr={addr(bare)} />
            <AccountLink full addr={addr(anon)} acc={anon} />
        </div>
    ),
    play: async ({canvas}) => {
        const [long, , full, judged] = canvas.getAllByRole('link')
        const label = long.lastElementChild!
        expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
        expect(full.innerText).toBe(addr(bare))
        expect(judged.innerText).toBe(addr(anon))
        expect(judged.querySelector('svg')!.getBoundingClientRect().bottom - judged.getBoundingClientRect().top).toBeLessThanOrEqual(parseFloat(getComputedStyle(judged).lineHeight))
        expectFits(full.closest('.w-40')!, full, ...full.querySelectorAll('span'), judged, ...judged.querySelectorAll('span'))
    },
}

// a short bare address keeps its 7…4 form on one line inside tight flex rows
export const ShortBareStaysSingleLine: Story = {
    render: () => (
        <div className="w-40 space-y-2 rounded-md border p-2 text-xs">
            <div className="flex items-center justify-between gap-2" data-testid="tight-with-copy">
                <span className="truncate text-muted-foreground">Author</span>
                <AccountLink addr={addr(bare)} />
            </div>
            <div className="flex items-center justify-between gap-2" data-testid="tight-no-copy">
                <span className="truncate text-muted-foreground">Very long neighbor label</span>
                <AccountLink addr={addr(bare)} copy={false} />
            </div>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        const links = canvas.getAllByRole('link')
        expect(links).toHaveLength(2)
        expectOneLine(...links)
        expectInContentBox(canvas.getByTestId('tight-with-copy'), links[0].firstElementChild!)
        expectInContentBox(canvas.getByTestId('tight-no-copy'), links[1].firstElementChild!)
        expectFits(canvasElement.firstElementChild!)
    },
}

// an account named in a line of text stays on that line, and one too long for
// what is left of it moves down and truncates
export const InText: Story = {
    render: () => (
        <div className="space-y-3 text-sm">
            <div>
                5 NUMN <span className="text-dim">·</span> <AccountLink addr={addr(polaris)} acc={polaris} />
            </div>
            <div className="w-56 rounded-md border p-2">
                200 NUMN <span className="text-dim">·</span> <AccountLink addr={addr(longName)} acc={longName} />
            </div>
        </div>
    ),
    play: async ({canvas}) => {
        const [inline, wrapped] = canvas.getAllByRole('link')
        const top = (el: Element) => el.getBoundingClientRect().top
        const line = (link: HTMLElement) => link.closest('.space-y-3 > div')!
        expect(top(inline)).toBeCloseTo(top(line(inline)), 0)
        expect(top(wrapped)).toBeGreaterThan(top(line(wrapped)) + 10)
        const label = wrapped.lastElementChild!
        expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
        expectFits(line(wrapped))
    },
}

const longContact = acct(
    32,
    identity('Long Contact Validator', {
        judgements: ['KnownGood'],
        web: 'https://validator.extremely-long-subdomain-example-for-tooltip-truncation.example.com/charter/2026',
        email: 'governance-operations-team-contact@extremely-long-validator-domain.example.com',
    })
)

// hovering floats the full address and the identity's contact fields within the viewport
export const HoverShowsAddressAndFields: Story = {
    render: () => (
        <div className="space-y-3 pt-28">
            <div>
                <AccountLink addr={addr(polaris)} acc={polaris} />
            </div>
            <div>
                <AccountLink addr={addr(longContact)} acc={longContact} />
            </div>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const [first, second] = canvas.getAllByRole('link')
        await userEvent.hover(first)
        const tooltip = await screen.findByRole('tooltip')
        const box = tooltip.getBoundingClientRect()
        expect(box.left).toBeGreaterThanOrEqual(-0.5)
        expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth + 0.5)
        const tip = within(tooltip)
        for (const text of [addr(polaris), 'Web', 'polaris.example', 'X', '@polaris_guild', 'Discord', 'polarisguild']) expect(tip.getByText(text)).toBeInTheDocument()
        await userEvent.unhover(first)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        await userEvent.hover(second)
        const longTip = await screen.findByRole('tooltip')
        const longBox = longTip.getBoundingClientRect()
        expect(longBox.left).toBeGreaterThanOrEqual(-0.5)
        expect(longBox.right).toBeLessThanOrEqual(document.documentElement.clientWidth + 0.5)
        expectFits(longTip)
        await userEvent.unhover(second)
    },
}

// inline copy copies the full SS58 address even when a label stands in for it,
// and copy={false} omits the button where a page places CopyBtn itself
export const CopyAddressAndSuppressed: Story = {
    beforeEach: () => {
        const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        return () => write.mockRestore()
    },
    render: () => (
        <div className="pt-8">
            <Case label="labeled identity">
                <div data-testid="labeled">
                    <AccountLink addr={addr(polaris)} acc={polaris} />
                </div>
            </Case>
            <Case label="full address">
                <div data-testid="full">
                    <AccountLink full addr={addr(bare)} />
                </div>
            </Case>
            <Case label="suppressed">
                <div data-testid="suppressed">
                    <AccountLink addr={addr(bare)} copy={false} />
                </div>
            </Case>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const labeledBtn = within(canvas.getByTestId('labeled')).getByRole('button', {name: 'Copy to clipboard'})
        await userEvent.hover(labeledBtn)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copy to clipboard')
        await userEvent.click(labeledBtn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(addr(polaris))
        await waitFor(() => expect(labeledBtn.querySelector('.lucide-check')).not.toBeNull())
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Copied')

        const fullBtn = within(canvas.getByTestId('full')).getByRole('button', {name: 'Copy to clipboard'})
        await userEvent.click(fullBtn)
        await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(addr(bare))

        expect(within(canvas.getByTestId('suppressed')).queryByRole('button', {name: 'Copy to clipboard'})).toBeNull()
    },
}
