import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, userEvent, waitFor, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import Header from '@/components/account/Header'
import {controlRoles, multisigRole} from '@/components/account/shared'
import {shortHash} from '@/lib/format'
import type {AccountRef, AccountSummary, ProxyRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'
import {accountTransfers, CHAIN, delegatedFrom, EVERY_PAYOUT, FULL_FIELDS, minedDays, multisigOp, payout, proxyDelays, proxyFor, pureCreatedBy, SIGNATORIES, subject, SUBJECT, SUBJECT_EVM, subUnder, TREASURY, validatorRow} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, hashOf, HEAD, identity, PEOPLE} from '../../../../../mock/fixtures.js'
import {AVATAR_HOST, avatars} from '../../../../.storybook/avatar'
import {all, cardsFit, expectFits, type Play} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, story, AURORA, named, mapped, heading, addressLine, badges, roles, staked} from './page.stories.helpers'

export default {title: 'Pages/Account/Header', ...pageMeta(AccountPage), decorators: [wellKnown]}

const headerOf = (root: HTMLElement) => within(root).getByRole('heading', {level: 1}).parentElement!.parentElement!
const headerFits: Play = ({canvasElement}) => expectFits(headerOf(canvasElement).parentElement!)
const SUBJECT_ADDR = ss58Encode(SUBJECT, chainInfo.ss58)

export const IdentityNone: StoryObj = {
    ...story({transfers: accountTransfers(5)}),
    play: all(headerFits, async ({canvasElement}) => {
        expect(heading(canvasElement)).toBe('Account')
        expect(roles(canvasElement)).toEqual([])
    }),
}

export const IdentityFull: StoryObj = {
    ...story({account: named(identity('Aurora Labs', FULL_FIELDS)), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => {
        expect(heading(canvasElement)).toBe('Aurora Labs')
        expect(within(headerOf(canvasElement)).getByRole('button', {name: 'Bio'})).toBeVisible()
    }),
}

const BIOGRAPHED = {...AURORA, bio: 'Validator operator since genesis.\n## Votes\n- **Root** and Treasurer tracks'}

// the header carries the first line of the bio, the rest opens behind its button
export const IdentityBio: StoryObj = {
    ...story({account: named(identity('Aurora Labs', BIOGRAPHED)), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => {
        const header = headerOf(canvasElement)
        expect(within(header).getByText('Validator operator since genesis.')).toBeVisible()
        await userEvent.click(within(header).getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByRole('heading', {name: 'Votes'})).toBeInTheDocument()
        expectFits(dialog)
    }),
}

const PICTURED = {...AURORA, avatar: `${AVATAR_HOST}/aurora.png`}

// the header leads with the avatar and swaps to the identicon on a click
export const IdentityAvatar: StoryObj = {
    ...pageStory(build({account: named(identity('Aurora Labs', PICTURED)), transfers: accountTransfers(3)}), {params: {id: SUBJECT}, msw: [avatars]}),
    play: all(headerFits, async ({canvasElement}) => {
        const header = within(canvasElement).getByRole('heading', {level: 1}).parentElement!.parentElement!.parentElement!
        await userEvent.click(await within(header).findByRole('button', {name: 'Show identicon'}))
        expect(within(header).getByRole('button', {name: 'Show avatar'})).toBeInTheDocument()
    }),
}

export const IdentityDisplayOnly: StoryObj = {
    ...story({account: named(identity('Aurora Labs')), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => expect(within(headerOf(canvasElement)).queryByRole('button', {name: 'Bio'})).toBeNull()),
}

// a registration with an empty display goes by the account's username
export const DisplayEmptyUsername: StoryObj = {
    ...story({account: named({...identity(null, AURORA), username: 'aurora.numen'}), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => expect(heading(canvasElement)).toBe('aurora.numen')),
}

export const UsernameOnly: StoryObj = {
    ...story({account: subject({username: 'aurora.numen'}), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => {
        expect(heading(canvasElement)).toBe('aurora.numen')
        expect(addressLine(canvasElement)).toBe(`aurora.numen|${ss58Encode(SUBJECT, chainInfo.ss58)}`)
    }),
}

// a sub with no registration of its own goes by its super's name and its own
export const SubIdentity: StoryObj = {
    ...story({account: subject(subUnder(PEOPLE[0], 'payouts')), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => expect(heading(canvasElement)).toBe('Polaris Guild/payouts')),
}

const SUB_HASH = hashOf('sub', 1)

const IDENTITY_FALLBACK_CASES = [
    {
        id: 'empty-display-no-username',
        label: 'Registered identity with empty display and no username',
        account: named(identity(null, AURORA)),
        heading: 'Account',
        addrLine: SUBJECT_ADDR,
        hasBioBtn: false,
        hasBioText: false,
    },
    {
        id: 'sub-with-own-identity',
        label: 'Sub-account with its own registration takes precedence over super/sub',
        account: subject({...subUnder(PEOPLE[0], 'payouts'), ...identity('Own Identity', {judgements: ['KnownGood']})}),
        heading: 'Own Identity',
        addrLine: SUBJECT_ADDR,
        hasBioBtn: false,
        hasBioText: false,
    },
    {
        id: 'display-and-username',
        label: 'Both identity display and username',
        account: named({...identity('Aurora Labs', AURORA), username: 'aurora.numen'}),
        heading: 'Aurora Labs',
        addrLine: `aurora.numen|${SUBJECT_ADDR}`,
        hasBioBtn: false,
        hasBioText: false,
    },
    {
        id: 'bio-empty-first-line',
        label: 'Bio with empty first line renders Bio button without short paragraph',
        account: named(identity('Aurora Labs', {bio: '\n## Votes\n- **Root** track'})),
        heading: 'Aurora Labs',
        addrLine: SUBJECT_ADDR,
        hasBioBtn: true,
        hasBioText: false,
    },
    {
        id: 'sub-hash-name',
        label: 'Sub-account named by non-Raw hash (BlakeTwo256)',
        account: subject({...subUnder(PEOPLE[0], null), identitySubName: null, identitySubData: {__kind: 'BlakeTwo256', value: SUB_HASH}}),
        heading: `Polaris Guild/BlakeTwo256 ${shortHash(SUB_HASH)}`,
        addrLine: SUBJECT_ADDR,
        hasBioBtn: false,
        hasBioText: false,
    },
]

export const IdentityFallbacks: StoryObj = {
    ...story({}),
    render: () => (
        <div className="divide-y">
            {IDENTITY_FALLBACK_CASES.map(({id, label, account}) => (
                <section key={id} data-case={id} className="py-4 first:pt-0 last:pb-0">
                    <div className="text-xs font-medium text-muted-foreground">{label}</div>
                    <Header a={account} addr={SUBJECT_ADDR} roles={[]} />
                </section>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const c of IDENTITY_FALLBACK_CASES) {
            const box = canvasElement.querySelector<HTMLElement>(`[data-case="${c.id}"]`)!
            expectFits(box)
            expect(heading(box)).toBe(c.heading)
            expect(addressLine(box)).toBe(c.addrLine)
            expect(box.querySelector('p') != null).toBe(c.hasBioText)
            if (c.hasBioBtn) {
                const btn = within(box).getByRole('button', {name: 'Bio'})
                expect(btn).toBeVisible()
                await userEvent.click(btn)
                const dialog = await screen.findByRole('dialog')
                await waitFor(() => expect(within(dialog).getByRole('heading', {name: 'Votes'})).toBeVisible())
                expectFits(dialog)
                await userEvent.click(within(dialog).getByRole('button', {name: 'Close'}))
                await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            } else {
                expect(within(box).queryByRole('button', {name: 'Bio'})).toBeNull()
            }
        }
    },
}

// each badge's text and tone in the order the header shows them
const badgeTones = (root: HTMLElement) => badges(root).map(b => [b.textContent, b.dataset.variant])
const tones = (root: HTMLElement) => Object.fromEntries(badgeTones(root))

// the treasury account wearing every other role as well, in the order the page adds them
export const EveryRole: StoryObj = {
    ...story({
        account: subject({id: TREASURY.id, evmAddress: SUBJECT_EVM}),
        prime: true,
        validator: validatorRow(),
        minerDays: minedDays(30),
        registrar: 2,
        deploys: 5,
        tokens: 3,
        payouts: EVERY_PAYOUT,
        curated: 1,
        delegationsIn: delegatedFrom(3),
        multisigOps: [multisigOp(0, {multisig: TREASURY, approvals: SIGNATORIES.slice(1, 3), signatories: SIGNATORIES, threshold: 3})],
        proxiesIn: proxyFor(2),
        pure: pureCreatedBy(PEOPLE[0], HEAD - 9_000),
        proxiesOut: proxyDelays(PEOPLE[1], 'Governance', [100]),
    }),
    play: all(headerFits, async ({canvasElement}) =>
        expect(badgeTones(canvasElement)).toEqual([
            ['Treasury', 'primary'],
            ['Prime', 'warn'],
            ['Active validator', 'pos'],
            ['Miner', 'primary'],
            ['Registrar #2', 'primary'],
            ['Token issuer · 3', 'primary'],
            ['Contract deployer', 'idle'],
            ['Treasury beneficiary', 'idle'],
            ['Bounty curator', 'idle'],
            ['Delegate', 'idle'],
            ['Multisig 3/5', 'idle'],
            ['Proxy', 'idle'],
            ['Pure proxy', 'idle'],
            ['Has proxies', 'idle'],
        ])
    ),
}

const BRIDGE_EVM = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'

export const WellKnownBridge: StoryObj = {
    ...story({account: subject({id: BRIDGE_EVM + 'ee'.repeat(12), evmAddress: BRIDGE_EVM}), transfers: accountTransfers(2)}),
    play: all(headerFits, async ({canvasElement}) => expect(badgeTones(canvasElement)).toEqual([['Hyperlane Bridge', 'primary']])),
}

// a validator outside the active set wears the plain grey badge
export const ValidatorInactive: StoryObj = {
    ...story({account: staked(), validator: validatorRow({active: false})}),
    play: all(headerFits, async ({canvasElement}) => expect(tones(canvasElement)).toEqual({Validator: 'idle'})),
}

// the roles an account earns from the contracts and tokens it deployed
const deployed = (contracts: number, tokens: number, earned: string[]): StoryObj => ({
    ...story({account: mapped(), deploys: contracts, tokens}),
    play: all(headerFits, async ({canvasElement}) => expect(roles(canvasElement)).toEqual(earned)),
})

export const DeployedContractsOnly = deployed(3, 0, ['Contract deployer'])

export const DeployedOneToken = deployed(1, 1, ['Token issuer'])

export const DeployedManyTokens = deployed(150, 150, ['Token issuer · 150'])

// spawned by Polaris Guild at #991,000, which kept an Any proxy on it, and the badge's tip says so
export const PureProxy: StoryObj = {
    ...story({pure: pureCreatedBy(PEOPLE[0], HEAD - 9_000), proxiesOut: proxyDelays(PEOPLE[0], 'Any', [0]), refs: [PEOPLE[0]], transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvasElement}) => {
        const badge = badges(canvasElement).find(b => b.textContent === 'Pure proxy')!
        expect(badge.dataset.variant).toBe('idle')
        await userEvent.hover(badge)
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Created by Polaris Guild at #991,000')
    }),
}

const UNNAMED_SHORT = shortAddr(ss58Encode(PEOPLE[2].id, chainInfo.ss58))

const PROXY_ROLE_CASES: {id: string; label: string; proxiesOut: ProxyRow[]; tone: string; lines: string[]}[] = [
    {
        id: 'any-instant',
        label: 'Any proxy with no delay warns even beside delayed proxies',
        proxiesOut: proxyDelays(PEOPLE[0], 'Any', [0, 14_400]),
        tone: 'warn',
        lines: ['Any · Polaris Guild · no delay', 'Any · Polaris Guild · delay 1d 16h'],
    },
    {
        id: 'any-delayed',
        label: 'Delayed Any proxies stay idle',
        proxiesOut: proxyDelays(PEOPLE[0], 'Any', [100, 14_400]),
        tone: 'idle',
        lines: ['Any · Polaris Guild · delay 16m 40s', 'Any · Polaris Guild · delay 1d 16h'],
    },
    {
        id: 'non-any-instant',
        label: 'Non-Any proxies with no delay stay idle',
        proxiesOut: [...proxyDelays(PEOPLE[0], 'Governance', [0]), ...proxyDelays(PEOPLE[2], 'NonTransfer', [0])],
        tone: 'idle',
        lines: ['Governance · Polaris Guild · no delay', `NonTransfer · ${UNNAMED_SHORT} · no delay`],
    },
]

export const ProxyRoleTones: StoryObj = {
    ...story({}),
    render: () => {
        const emptyRefs = new Map<string, AccountRef>()
        return (
            <div className="divide-y">
                {PROXY_ROLE_CASES.map(({id, label, proxiesOut}) => {
                    const roleList = controlRoles({pureCreated: [], proxiesOut} as unknown as AccountSummary, emptyRefs, CHAIN)
                    return (
                        <section key={id} data-case={id} className="py-4 first:pt-0 last:pb-0">
                            <div className="text-xs font-medium text-muted-foreground">{label}</div>
                            <Header a={subject()} addr={SUBJECT_ADDR} roles={roleList} />
                        </section>
                    )
                })}
            </div>
        )
    },
    play: async ({canvasElement}) => {
        for (const c of PROXY_ROLE_CASES) {
            const box = canvasElement.querySelector<HTMLElement>(`[data-case="${c.id}"]`)!
            expectFits(box)
            expect(tones(box)).toEqual({'Has proxies': c.tone})
            const badge = badges(box).find(b => b.textContent === 'Has proxies')!
            await userEvent.hover(badge)
            await waitFor(() => {
                const tip = screen.getByRole('tooltip')
                expect([...tip.querySelectorAll('span > span')].map(s => s.textContent)).toEqual(c.lines)
            })
            await userEvent.unhover(badge)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }
    },
}

const SIGNATORY_REFS = new Map<string, AccountRef>(PEOPLE.slice(0, 3).map(p => [p.id, p as AccountRef]))

const MULTISIG_ROLE_CASES = [
    {
        id: 'two-of-three',
        label: '2 of 3 (idle)',
        threshold: 2,
        signatories: PEOPLE.slice(0, 3).map(p => p.id),
        tone: 'idle',
        lines: ['Polaris Guild', 'Orbit Labs', UNNAMED_SHORT],
    },
    {
        id: 'one-of-two',
        label: '1 of 2 (warn)',
        threshold: 1,
        signatories: PEOPLE.slice(0, 2).map(p => p.id),
        tone: 'warn',
        lines: ['Polaris Guild', 'Orbit Labs'],
    },
    {
        id: 'three-of-three',
        label: '3 of 3 (warn)',
        threshold: 3,
        signatories: PEOPLE.slice(0, 3).map(p => p.id),
        tone: 'warn',
        lines: ['Polaris Guild', 'Orbit Labs', UNNAMED_SHORT],
    },
]

export const MultisigRoleThresholds: StoryObj = {
    ...story({}),
    render: () => (
        <div className="divide-y">
            {MULTISIG_ROLE_CASES.map(({id, label, threshold, signatories}) => {
                const role = multisigRole({threshold, signatories, pending: 0, operations: 1}, SIGNATORY_REFS, CHAIN)
                return (
                    <section key={id} data-case={id} className="py-4 first:pt-0 last:pb-0">
                        <div className="text-xs font-medium text-muted-foreground">{label}</div>
                        <Header a={subject()} addr={SUBJECT_ADDR} roles={[role]} />
                    </section>
                )
            })}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const c of MULTISIG_ROLE_CASES) {
            const box = canvasElement.querySelector<HTMLElement>(`[data-case="${c.id}"]`)!
            expectFits(box)
            const text = `Multisig ${c.threshold}/${c.signatories.length}`
            expect(tones(box)).toEqual({[text]: c.tone})
            const badge = badges(box).find(b => b.textContent === text)!
            await userEvent.hover(badge)
            await waitFor(() => {
                const tip = screen.getByRole('tooltip')
                expect([...tip.querySelectorAll('span > span')].map(s => s.textContent)).toEqual(c.lines)
            })
            await userEvent.unhover(badge)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
        }
    },
}

// curator fees alone earn no Treasury beneficiary badge
export const CuratorFeesOnly: StoryObj = {
    ...story({payouts: [payout(0, 'Bounty', 'Curator', 380, {bounty: {index: 3, description: 'Wallet audit', referendum: null}})]}),
    play: all(headerFits, async ({canvasElement}) => expect(roles(canvasElement)).toEqual([])),
}

// with no username the code card shows the address alone
export const QrCode: StoryObj = {
    ...story({transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvas, userEvent}) => {
        const addr = ss58Encode(SUBJECT, chainInfo.ss58)
        await userEvent.click(canvas.getByRole('button', {name: 'QR code'}))
        const popover = await within(document.body).findByRole('dialog')
        await waitFor(() => expect(within(popover).getByRole('img', {name: `QR code for ${addr}`})).toBeVisible())
        await expect(within(popover).getByRole('button', {name: 'Save PNG'})).toBeVisible()
        expect(popover.textContent).toBe(`${addr}Save PNG`)
        expectFits(popover)
    }),
}

export const QrCodeWithUsername: StoryObj = {
    ...story({account: subject({username: 'aurora.numen'}), transfers: accountTransfers(3)}),
    play: all(headerFits, async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'QR code'}))
        const popover = await within(document.body).findByRole('dialog')
        await waitFor(() => expect(within(popover).getByText('aurora.numen')).toBeVisible())
        expect(within(popover).getByRole('img', {name: `QR code for ${ss58Encode(SUBJECT, chainInfo.ss58)}`})).toBeVisible()
        expectFits(popover)
    }),
}

// a foreign-prefix ss58 url renders the account with its canonical Numen address and links
export const ForeignSs58Url: StoryObj = {
    ...pageStory(build({account: named(identity('Aurora Labs')), transfers: accountTransfers(3)}), {params: {id: ss58Encode(SUBJECT, 0)}}),
    play: all(headerFits, async ({canvasElement}) => {
        const canonical = ss58Encode(SUBJECT, chainInfo.ss58)
        expect(heading(canvasElement)).toBe('Aurora Labs')
        expect(addressLine(canvasElement)).toBe(canonical)
        const nav = within(canvasElement).getByRole('navigation', {name: 'Account'})
        for (const a of within(nav).getAllByRole('link')) {
            expect(a.getAttribute('href')).toMatch(new RegExp(`^/account/${canonical}\\?`))
        }
    }),
}

// widest display name, long username, all 14 role badges, full socials, and unbroken bio stay within 320px
export const LongNamesAndAllRoles: StoryObj = {
    ...story({
        account: named({
            ...identity('W'.repeat(32), {
                ...FULL_FIELDS,
                bio: `${'UnbrokenAccountBiographySegmentWithoutSpaces'.repeat(4)}\nSecond line of bio`,
            }),
            id: TREASURY.id,
            evmAddress: SUBJECT_EVM,
            username: 'extraordinarily-long-account-handle.numen',
        }),
        prime: true,
        validator: validatorRow(),
        minerDays: minedDays(30),
        registrar: 2,
        deploys: 5,
        tokens: 3,
        payouts: EVERY_PAYOUT,
        curated: 1,
        delegationsIn: delegatedFrom(3),
        multisigOps: [multisigOp(0, {multisig: TREASURY, approvals: SIGNATORIES.slice(1, 3), signatories: SIGNATORIES, threshold: 3})],
        proxiesIn: proxyFor(2),
        pure: pureCreatedBy(PEOPLE[0], HEAD - 9_000),
        proxiesOut: proxyDelays(PEOPLE[1], 'Governance', [100]),
    }),
    play: all(headerFits, cardsFit, async ({canvasElement}) => {
        expect(heading(canvasElement)).toBe('W'.repeat(32))
        expect(roles(canvasElement)).toHaveLength(14)
    }),
}
