import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {accountTransferCases, accountTransfers, delegatedOnTracks, funds, MAX_U128, subject, SUBJECT, SUBJECT_EVM, TRACKS} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD, numn, PEOPLE} from '../../../../../mock/fixtures.js'
import {REVIVE_SPEC} from '../../../../../mock/fixtures/evm.js'
import {isRevivePaddedAccount} from '@/lib/evm'
import {all, cardsFit, expectWholeWords} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {wellKnown, build, story, rowValue, lock, mapped} from './page.stories.helpers'

export default {title: 'Pages/Account/Balance', ...pageMeta(AccountPage), decorators: [wellKnown]}

// the bar's colours in order, a grey track when there is nothing to split
const barParts = (root: HTMLElement) =>
    [...root.querySelector('[data-slot=balance-bar]')!.children].map(c => ['bg-good', 'bg-dim', 'bg-border'].find(bg => c.classList.contains(bg)))

const shares = (root: HTMLElement) => [...root.querySelectorAll('[data-slot=share]')].map(e => e.textContent)

// every amount in a card ends at the same x, which is what lines the decimal points up
const expectAligned = (root: HTMLElement) => {
    const groups = [...root.querySelectorAll('[data-slot=amount-rows]')]
    expect(groups).toHaveLength(2)
    expect(groups.map(g => g.querySelectorAll('[data-slot=amount-label]').length)).toEqual([6, 2])
    for (const group of groups) {
        const rights = [...group.querySelectorAll('[data-slot=amount-label] + div > span:first-child')].map(e => Math.round(e.getBoundingClientRect().right))
        expect(new Set(rights).size).toBe(1)
        const labels = [...group.querySelectorAll('[data-slot=amount-label]')]
        const lefts = labels.map(l => Math.round(l.getBoundingClientRect().left))
        expect(new Set(lefts).size).toBe(1)
        for (const label of labels) expect(label.firstElementChild!.getClientRects()).toHaveLength(1)
    }
    const nonce = within(root).getByText('Nonce', {selector: 'div'}).getBoundingClientRect()
    for (const label of groups[1].querySelectorAll('[data-slot=amount-label]')) {
        expect(Math.round(label.getBoundingClientRect().left)).toBe(Math.round(nonce.left))
    }
}

const expectSplit = (root: HTMLElement, balance: string, transferable: string, locked: string) =>
    expect([rowValue(root, 'Total'), rowValue(root, 'Transferable *'), rowValue(root, 'Locked *')]).toEqual([balance, transferable, locked].map(v => `${v} NUMN`))

// a valid address the index has never seen, the message stands where the balance and the tabs would
export const NotActivated: StoryObj = {
    ...pageStory({...build({}), accountById: null}, {params: {id: SUBJECT}}),
    play: async ({canvas}) => {
        expect(canvas.getByText('Not activated')).toBeVisible()
        expect(canvas.queryByRole('navigation', {name: 'Account'})).toBeNull()
    },
}

export const Zero: StoryObj = {
    ...story({account: subject({...funds('0'), nonce: 4}), transfers: accountTransfers(4)}),
    play: ({canvasElement}) => {
        expect(barParts(canvasElement)).toEqual(['bg-border'])
        expect(shares(canvasElement)).toEqual([])
    },
}

export const AllTransferable: StoryObj = {
    ...story({account: subject(funds(numn(1250.5))), transfers: accountTransfers(3)}),
    play: ({canvasElement}) => {
        expect(barParts(canvasElement)).toEqual(['bg-good'])
        expect(shares(canvasElement)).toEqual(['100.00%', '0.00%'])
    },
}

export const AllLocked: StoryObj = {
    ...story({account: subject(funds('0', numn(500))), transfers: accountTransfers(3)}),
    play: ({canvasElement}) => {
        expectSplit(canvasElement, '500.000000000000000000', '0.000000000000000000', '500.000000000000000000')
        expect(barParts(canvasElement)).toEqual(['bg-dim'])
        expect(shares(canvasElement)).toEqual(['0.00%', '100.00%'])
    },
}

// the widest amounts the chain can hold still split the bar and line up on their decimal points
export const Extremes: StoryObj = {
    ...story({
        account: subject({
            ...funds(MAX_U128, numn(0.000001), MAX_U128),
            nonce: 2_147_483_647,
            firstSeenBlock: 0,
            firstSeenTimestamp: null,
            lastActiveBlock: HEAD,
            locksJson: [lock('democrac', MAX_U128)],
        }),
        delegationsIn: delegatedOnTracks(PEOPLE[1], TRACKS.slice(0, 1), MAX_U128),
        transfers: accountTransferCases(HEAD - 3),
    }),
    play: all(cardsFit, ({canvasElement}) => {
        expect(barParts(canvasElement)).toEqual(['bg-good', 'bg-dim'])
        expectAligned(canvasElement)
    }),
}

export const ReserveOverLocks: StoryObj = {
    ...story({account: subject(funds('98512014386512943379', '5870000000000000000')), transfers: accountTransfers(3)}),
    play: ({canvasElement}) => {
        expectSplit(canvasElement, '104.382014386512943379', '98.512014386512943379', '5.870000000000000000')
        expect(barParts(canvasElement)).toEqual(['bg-good', 'bg-dim'])
        expect(shares(canvasElement)).toEqual(['94.37%', '5.62%'])
    },
}

// the transferable slice is a hundred-millionth of the bar and still shows
export const LocksOverReserve: StoryObj = {
    ...story({
        account: subject({
            ...funds('2122000258102383578190096', numn(2000), numn(2_124_000)),
            locksJson: [lock('vesting', '2068174533895410780646470'), lock('pyconvot', numn(2_124_000))],
        }),
        transfers: accountTransfers(3),
    }),
    play: ({canvasElement}) => {
        expectSplit(canvasElement, '2,124,000.258102383578190096', '0.258102383578190096', '2,124,000.000000000000000000')
        expect(shares(canvasElement)).toEqual(['<0.01%', '99.99%'])
        const sliver = canvasElement.querySelector('[data-slot=balance-bar] > .bg-good')!
        expect(sliver.getBoundingClientRect().width).toBeGreaterThanOrEqual(4)
    },
}

// a locked sliver under 0.01% of the bar still renders at minimum width
export const TinyLockedSliver: StoryObj = {
    ...story({account: subject(funds(numn(2_000_000), numn(1))), transfers: accountTransfers(3)}),
    play: ({canvasElement}) => {
        expectSplit(canvasElement, '2,000,001.000000000000000000', '2,000,000.000000000000000000', '1.000000000000000000')
        expect(barParts(canvasElement)).toEqual(['bg-good', 'bg-dim'])
        expect(shares(canvasElement)).toEqual(['99.99%', '<0.01%'])
        const sliver = canvasElement.querySelector('[data-slot=balance-bar] > .bg-dim')!
        expect(sliver.getBoundingClientRect().width).toBeGreaterThanOrEqual(4)
    },
}

// 1,250.5 at 6x plus the 4,500 votes Root carries, the larger of its two tracks
export const VotesPower: StoryObj = {
    ...story({
        delegationsIn: [...delegatedOnTracks(PEOPLE[1], TRACKS.slice(0, 2), numn(1_000)), ...delegatedOnTracks(PEOPLE[2], TRACKS.slice(0, 1), numn(500))],
        transfers: accountTransfers(3),
    }),
    play: async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Votes power **')).toBe('12,003.000000000000000000 NUMN')
        expect(rowValue(canvasElement, 'Max delegations')).toBe('4,500.000000000000000000 NUMN')
    },
}

// an account that never signed anything, only received, has no Last active row
export const NeverActive: StoryObj = {
    ...story({account: subject({nonce: 0, lastActiveBlock: null}), transfers: accountTransfers(3, 'to')}),
    play: async ({canvas}) => expect(canvas.queryByText('Last active')).toBeNull(),
}

// the H160 leaves its note little room on the line, which wraps it between whole words
export const EvmOriginNoteWraps: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(3)}),
    play: async ({canvas}) => expectWholeWords(await canvas.findByText('mapped account of this H160')),
}

// under revive a native Numen account's H160 works on Numen only
export const NumenOnlyAddressUnderRevive: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(3), specVersion: REVIVE_SPEC}),
    play: all(cardsFit, async ({canvas}) => {
        await expect(canvas.getByText('0x address')).toBeVisible()
        expect(canvas.queryByText('EVM address')).toBeNull()
        const badge = canvas.getByText('Numen only')
        await expect(badge).toBeVisible()
        expect(badge.dataset.variant).toBe('neg')
        expect(canvas.getByRole('link', {name: SUBJECT_EVM})).toHaveAttribute('href', `/address/${SUBJECT_EVM}`)
        expect(canvas.queryByText('mapped both ways')).toBeNull()
    }),
}

const PADDED_EVM_ACCOUNT = SUBJECT_EVM + 'ee'.repeat(12)

// under revive an 0xEE-padded account mirrors a standard EVM address
export const EvmAddressUnderRevive: StoryObj = {
    ...story({account: subject({id: PADDED_EVM_ACCOUNT, evmAddress: SUBJECT_EVM}), transfers: accountTransfers(3), specVersion: REVIVE_SPEC}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('EVM address')).toBeVisible()
        expect(canvas.queryByText('0x address')).toBeNull()
        expect(canvas.queryByText('Numen only')).toBeNull()
        expect(rowValue(canvasElement, 'EVM address')).toBe(SUBJECT_EVM)
        expect(isRevivePaddedAccount(PADDED_EVM_ACCOUNT)).toBe(true)
        expect(isRevivePaddedAccount(`0x${PADDED_EVM_ACCOUNT.slice(2).toUpperCase()}`)).toBe(true)
        expect(isRevivePaddedAccount(SUBJECT_EVM + 'ee'.repeat(11) + 'ef')).toBe(false)
        expect(isRevivePaddedAccount(SUBJECT_EVM + 'ee'.repeat(11))).toBe(false)
        expect(isRevivePaddedAccount(SUBJECT_EVM + 'ee'.repeat(13))).toBe(false)
        expect(isRevivePaddedAccount(SUBJECT)).toBe(false)
    }),
}

const BORN_AT_GENESIS = subject({firstSeenBlock: 0, firstSeenTimestamp: null})
const firstSeen = (root: HTMLElement) => within(root).getByText('First seen').nextElementSibling!.textContent

// an account genesis endowed is dated by the network's genesis time from the config
export const FirstSeenAtGenesis: StoryObj = {
    ...story({account: BORN_AT_GENESIS, transfers: accountTransfers(3)}),
    play: async ({canvasElement}) => {
        expect(firstSeen(canvasElement)).toMatch(/^#0/)
        expect(firstSeen(canvasElement)).toContain('| 2026-09-14 01:00:00 (UTC)')
    },
}

// a network the config has no genesis time for, like the testnet, leaves the empty mark
export const FirstSeenAtGenesisUnconfigured: StoryObj = {
    ...pageStory({...build({account: BORN_AT_GENESIS, transfers: accountTransfers(3)}), chainInfos: [{...chainInfo, evmChainId: 320261}]}, {params: {id: SUBJECT}}),
    play: async ({canvasElement}) => expect(firstSeen(canvasElement)).toBe('#0—'),
}
