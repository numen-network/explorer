import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {accountTransfers, delegatedFrom, delegatedVoteActionRows, delegatedVoteOut, delegationAction, delegationActionRows, EVERY_PAYOUT, EVERY_REFUND, funds, HOLDING, identitySet, JJFU_OFFLINE, ME, membership, MULTISIG_ENDS, multisigOp, NOT_HELD, proxyFor, seatEntries, seatTimeline, seatVerdicts, SIGNATORIES, subject, SUBJECT_EVM, subRows, subUnder, tokenTransferRows, validatorLifecycle, validatorRow, vote, voteAction, voteActionRows} from '../../../../../mock/fixtures/accounts.js'
import {chainInfo, HEAD, identity, numn, PEOPLE} from '../../../../../mock/fixtures.js'
import {evmAddress, tokenApproval, tokenApprovalEvent, units, WTMR} from '../../../../../mock/fixtures/evm.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../../.storybook/page'
import AccountPage from './page'
import {build, wellKnown, story, voting, named, mapped, staked, subTabs, strip, viewOptions, asAddress, lock, PARTIAL} from './page.stories.helpers'

export default {title: 'Pages/Account/Tabs', ...pageMeta(AccountPage), decorators: [wellKnown]}

const accountTabs = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'Account'}))
const openTab = (root: HTMLElement, name: string) => within(within(root).getByRole('navigation', {name})).getByRole('link', {current: 'page'})

// every group links its first tab and sums its tabs' counts.
// Direct and Charts go uncounted, so Identity and Charts show no count
export const EveryAccountTab: StoryObj = {
    ...story({
        account: subject({...subUnder(PEOPLE[0], 'payouts'), ...funds(numn(1_001_250.5), '0', numn(400_000)), evmAddress: SUBJECT_EVM, vestingJson: [PARTIAL], locksJson: [lock('vesting', numn(400_000))]}),
        transfers: accountTransfers(3),
        tokenTransfers: tokenTransferRows(2),
        holdings: [HOLDING],
        approvals: [tokenApproval({token: WTMR.id, owner: SUBJECT_EVM, spender: evmAddress(20), amount: units(500, 1)})],
        approvalEvents: [tokenApprovalEvent({token: WTMR.id, owner: SUBJECT_EVM, spender: evmAddress(20), amount: units(500, 1)})],
        registrar: 2,
        seatEvents: seatTimeline(),
        verdicts: seatVerdicts(),
        entries: seatEntries(),
        validator: validatorRow({active: false, status: 'Kicked', kicked: {__kind: 'Offline'}}),
        offences: JJFU_OFFLINE,
        steps: validatorLifecycle(),
        proxiesIn: proxyFor(2),
        multisigOps: [multisigOp(0)],
        memberships: [membership(0)],
        votes: [vote(0)],
        counts: {extrinsics: 4, mined: 9, accountDays: 3},
    }),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Account', 'tab')).toEqual([
            ['transfers', '5', 'page'],
            ['holdings', '1', null],
            ['approvals', '1', null],
            ['extrinsics', '4', null],
            ['locks', '1', null],
            ['vesting', '1', null],
            ['direct', null, null],
            ['registrar-current', '11', null],
            ['validator-timeline', '7', null],
            ['mining', '9', null],
            ['proxies', '2', null],
            ['multisig-signatory', '2', null],
            ['votes', '1', null],
            ['charts', null, null],
        ]),
}

// native and ERC20 transfers each get a tab with its count, and their counterparties an uncounted third
export const EveryTransfersTab: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(3), tokenTransfers: tokenTransferRows(2)}),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Transfers', 'tab')).toEqual([
            ['transfers', '3', 'page'],
            ['tokens', '2', null],
            ['counterparties', null, null],
        ])
        expect(within(within(canvasElement).getByRole('navigation', {name: 'Transfers'})).getByRole('link', {name: /^ERC20/})).toBeVisible()
    },
}

// an identity with subs, a judgement and events of its own shows all four Identity tabs, Direct uncounted
export const EveryIdentityTab: StoryObj = {
    ...story({account: named(), subs: subRows(2), timeline: [identitySet(HEAD - 10_000)]}, {tab: 'direct'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Identity', 'tab')).toEqual([
            ['direct', null, 'page'],
            ['subs', '2', null],
            ['judgements-received', '1', null],
            ['timeline', '1', null],
        ]),
}

// a registrar's Current and History tabs, each counted
export const EveryRegistrarTab: StoryObj = {
    ...story({account: named(), registrar: 2, refs: PEOPLE, seatEvents: seatTimeline(), verdicts: seatVerdicts(), entries: seatEntries()}, {tab: 'registrar-current'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Registrar', 'tab')).toEqual([
            ['registrar-current', '4', 'page'],
            ['registrar', '7', null],
        ]),
}

const bonded = subject()

export const EveryValidatorTab: StoryObj = {
    ...pageStory(
        {
            ...build({
                account: bonded,
                specVersion: 10400,
                validator: validatorRow({bondedAmount: '0', lockedAmount: '0', lockExpiry: null, offlineSessionCount: 0, rewards: numn(600)}),
                offences: JJFU_OFFLINE,
                steps: validatorLifecycle(),
            }),
            chainInfos: [{...chainInfo, totalBondedEscrow: '0', burnUntil: 4_799_997}],
            validatorPayoutsConnection: {totalCount: 3},
        },
        {params: {id: bonded.id}, searchParams: {tab: 'validator-timeline'}}
    ),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'validator-timeline')).toBe('10')
        expect(strip(canvasElement, 'Validator', 'tab')).toEqual([
            ['validator-timeline', '5', 'page'],
            ['validator-rewards', '3', null],
            ['validator', '2', null],
        ])
    },
}

export const LegacyValidatorTabs: StoryObj = {
    ...story({account: staked(), validator: validatorRow({active: false, status: 'Kicked', kicked: {__kind: 'Offline'}}), offences: JJFU_OFFLINE, steps: validatorLifecycle()}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Validator', 'tab')).toEqual([
            ['validator-timeline', '5', 'page'],
            ['validator', '2', null],
        ]),
}

// a multisig that signs for another multisig flattens both sides into one 2nd-level strip
export const EveryMultisigTab: StoryObj = {
    ...story({multisigOps: [...asAddress(2), multisigOp(10)], memberships: [membership(0)]}, {tab: 'multisig'}),
    play: async ({canvas, canvasElement}) => {
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig', '2', 'page'],
            ['multisig-signatories', String(SIGNATORIES.length), null],
            ['multisig-signatory', '1', null],
            ['multisig-memberships', '1', null],
        ])
        expect(canvas.queryByRole('navigation', {name: 'As a multisig address'})).toBeNull()
    },
}

// governance shows all five 2nd-level tabs with their counts
export const EveryGovernanceTab: StoryObj = {
    ...story(
        {account: voting(numn(3_000.5)), votes: [vote(0)], voteActions: voteActionRows(), delegatedVotesOut: [delegatedVoteOut(0, 'Approved'), delegatedVoteOut(1, 'Ongoing')], delegatedVoteActions: delegatedVoteActionRows(), delegationsIn: delegatedFrom(2), delegationActions: delegationActionRows(), proposed: EVERY_REFUND, payouts: EVERY_PAYOUT},
        {tab: 'votes'}
    ),
    play: async ({canvasElement}) => {
        expect(openTab(canvasElement, 'Account')).toHaveAccessibleName(/^Governance/)
        expect(strip(canvasElement, 'Governance', 'tab')).toEqual([
            ['votes', '3', 'page'],
            ['delegators', '2', null],
            ['delegations', '1', null],
            ['proposed', '5', null],
            ['treasury', '7', null],
        ])
    },
}

// an account with no history has only the two tabs every account gets, and Native alone under Transfers
export const BareAccountTabs: StoryObj = {
    ...story({}),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Account', 'tab')).toEqual([
            ['transfers', '0', 'page'],
            ['extrinsics', '0', null],
        ])
        expect(subTabs(canvasElement, 'Transfers')).toEqual(['transfers'])
    },
}

// a mapped EVM account with no transfers shows Native and ERC20 at zero without Counterparties
export const TransfersMappedEmpty: StoryObj = {
    ...story({account: mapped()}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Transfers', 'tab')).toEqual([
            ['transfers', '0', 'page'],
            ['tokens', '0', null],
        ]),
}

// a non-mapped account with native transfers shows Native and Counterparties without ERC20
export const TransfersNativeOnlyWithCounterparties: StoryObj = {
    ...story({transfers: accountTransfers(3)}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Transfers', 'tab')).toEqual([
            ['transfers', '3', 'page'],
            ['counterparties', null, null],
        ]),
}

// a mapped account with only ERC20 transfers still shows Counterparties
export const TransfersErc20OnlyWithCounterparties: StoryObj = {
    ...story({account: mapped(), tokenTransfers: tokenTransferRows(2)}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Transfers', 'tab')).toEqual([
            ['transfers', '0', 'page'],
            ['tokens', '2', null],
            ['counterparties', null, null],
        ]),
}

// with nothing held there is no Tokens tab, and a link to it opens the first tab
export const NoTokensTab: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(2), notHeld: NOT_HELD}, {tab: 'holdings'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'holdings')).toBeNull()
        expect(openTab(canvasElement, 'Account')).toHaveAccessibleName(/^Transfers/)
        expect(openTab(canvasElement, 'Transfers')).toHaveAccessibleName(/^Native/)
    },
}

// a token at a zero balance or with no answer to balanceOf is not counted on the Tokens tab
export const TokensCountHeldOnly: StoryObj = {
    ...story({account: mapped(), holdings: [HOLDING], notHeld: NOT_HELD}, {tab: 'holdings'}),
    play: async ({canvasElement}) => expect(tabCount(canvasElement, 'holdings')).toBe('1'),
}

// with no approval activity there is no Approvals tab, and a link to it opens Transfers
export const NoApprovalsTab: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(2)}, {tab: 'approvals'}),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'approvals')).toBeNull()
        expect(openTab(canvasElement, 'Account')).toHaveAccessibleName(/^Transfers/)
    },
}

// an account whose approvals were all revoked still shows Approvals at zero so history stays reachable
export const RevokedAllApprovalsShowsZeroTab: StoryObj = {
    ...story(
        {
            account: mapped(),
            approvals: [tokenApproval({token: WTMR.id, owner: SUBJECT_EVM, spender: evmAddress(20), amount: '0', active: false, eventCount: 2})],
            approvalEvents: [
                tokenApprovalEvent({token: WTMR.id, owner: SUBJECT_EVM, spender: evmAddress(20), amount: '0', height: HEAD - 5}),
                tokenApprovalEvent({token: WTMR.id, owner: SUBJECT_EVM, spender: evmAddress(20), amount: units(500, 1), height: HEAD - 8}),
            ],
        },
        {tab: 'approvals'}
    ),
    play: async ({canvasElement}) => {
        expect(tabCount(canvasElement, 'approvals')).toBe('0')
        expect(openTab(canvasElement, 'Account')).toHaveAccessibleName(/^Approvals/)
    },
}

// an identity nobody judged has no Judgements tab
export const IdentityUnjudged: StoryObj = {
    ...story({account: named(identity('Aurora Labs', {judgements: []})), timeline: [identitySet(HEAD - 10_000)]}, {tab: 'direct'}),
    play: async ({canvasElement}) => expect(subTabs(canvasElement, 'Identity')).toEqual(['direct', 'timeline']),
}

// a sub set through set_subs raises no event naming it, so Direct stands alone
export const IdentitySubOnly: StoryObj = {
    ...story({account: subject(subUnder(PEOPLE[0], 'payouts')), transfers: accountTransfers(3)}, {tab: 'direct'}),
    play: async ({canvasElement}) => expect(subTabs(canvasElement, 'Identity')).toEqual(['direct']),
}

// an account that cleared its identity still shows Identity linked to its Timeline tab
export const IdentityClearedTimelineOnly: StoryObj = {
    ...story({timeline: [identitySet(HEAD - 10_000)]}, {tab: 'timeline'}),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Account', 'tab')).toContainEqual(['timeline', '1', 'page'])
        expect(strip(canvasElement, 'Identity', 'tab')).toEqual([['timeline', '1', 'page']])
    },
}

// a username alone opens no Identity tab
export const UsernameOnlyNoIdentityTab: StoryObj = {
    ...story({account: subject({username: 'aurora.numen'}), transfers: accountTransfers(3)}),
    play: async ({canvasElement}) => expect(accountTabs(canvasElement).queryByRole('link', {name: /^Identity/})).toBeNull(),
}

// an exemption alone leaves no Validator row, so the group has its timeline alone
export const ValidatorExemptOnly: StoryObj = {
    ...story({steps: validatorLifecycle().slice(-1)}, {tab: 'validator-timeline'}),
    play: async ({canvasElement}) => expect(subTabs(canvasElement, 'Validator')).toEqual(['validator-timeline']),
}

// a multisig that signs for no other multisig has Operations and Signatories in its strip
export const MultisigAddressOnly: StoryObj = {
    ...story({multisigOps: asAddress(MULTISIG_ENDS.length)}, {tab: 'multisig'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig', String(MULTISIG_ENDS.length), 'page'],
            ['multisig-signatories', String(SIGNATORIES.length), null],
        ]),
}

// a multisig link opens the signatory side of an account that is no multisig
export const MultisigLinkOpensSignatory: StoryObj = {
    ...story({multisigOps: [multisigOp(0)], memberships: [membership(0)]}, {tab: 'multisig'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig-signatory', '1', 'page'],
            ['multisig-memberships', '1', null],
        ]),
}

// legacy mtab=signatories opens the Signatories sub-tab on a multisig account
export const MultisigLegacySignatoriesParam: StoryObj = {
    ...story({multisigOps: asAddress(2)}, {tab: 'multisig', mtab: 'signatories'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig', '2', null],
            ['multisig-signatories', String(SIGNATORIES.length), 'page'],
        ]),
}

// legacy mtab=memberships opens the Memberships sub-tab on a signatory account
export const MultisigLegacyMembershipsParam: StoryObj = {
    ...story({multisigOps: [multisigOp(0)], memberships: [membership(0)]}, {tab: 'multisig-signatory', mtab: 'memberships'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig-signatory', '1', null],
            ['multisig-memberships', '1', 'page'],
        ]),
}

// an account that only ever delegated has no vote or delegator tabs, so Governance opens on Delegations
export const GovernanceOpensOnDelegations: StoryObj = {
    ...story({account: voting(numn(1_000.5)), delegationActions: [delegationAction(0)]}, {tab: 'delegations'}),
    play: async ({canvasElement}) => {
        const group = accountTabs(canvasElement).getByRole('link', {name: /^Governance/})
        expect(new URL(group.getAttribute('href')!, 'http://x').searchParams.get('tab')).toBe('delegations')
        expect(strip(canvasElement, 'Governance', 'tab')).toEqual([['delegations', '1', 'page']])
    },
}

// governance tabs with history only remain visible with zero active counts
export const GovernanceHistoryOnlyShowsZeroTabs: StoryObj = {
    ...story(
        {
            voteActions: [voteAction(0)],
            delegationActions: [
                delegationAction(0, {who: PEOPLE[1], target: ME}),
                delegationAction(1, {target: PEOPLE[2], conviction: null, balance: null}),
            ],
        },
        {tab: 'votes'}
    ),
    play: async ({canvasElement}) => {
        expect(strip(canvasElement, 'Account', 'tab')).toContainEqual(['votes', '0', 'page'])
        expect(strip(canvasElement, 'Governance', 'tab')).toEqual([
            ['votes', '0', 'page'],
            ['delegators', '0', null],
            ['delegations', '0', null],
        ])
    },
}

// an account with no day rows has no Charts tab
export const NoChartsTab: StoryObj = {
    ...story({transfers: accountTransfers(3)}),
    play: async ({canvasElement}) => expect(accountTabs(canvasElement).queryByRole('link', {name: /^Charts/})).toBeNull(),
}

// an unrecognised tab falls back to Transfers / Native
export const UnknownTabFallsBack: StoryObj = {
    ...story({account: mapped(), transfers: accountTransfers(3), tokenTransfers: tokenTransferRows(2)}, {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(openTab(canvasElement, 'Account')).toHaveAccessibleName(/^Transfers/)
        expect(openTab(canvasElement, 'Transfers')).toHaveAccessibleName(/^Native/)
    },
}

// legacy mtab=signatories is ignored when the account is only a signatory, not a multisig itself
export const MultisigSignatoryIgnoresSignatoriesMtab: StoryObj = {
    ...story({multisigOps: [multisigOp(0)], memberships: [membership(0)]}, {tab: 'multisig', mtab: 'signatories'}),
    play: async ({canvasElement}) =>
        expect(strip(canvasElement, 'Multisig', 'tab')).toEqual([
            ['multisig-signatory', '1', 'page'],
            ['multisig-memberships', '1', null],
        ]),
}

const ALL_GOVERNANCE = {
    account: voting(numn(3_000.5)),
    votes: [vote(0)],
    voteActions: voteActionRows(),
    delegatedVotesOut: [delegatedVoteOut(0, 'Approved'), delegatedVoteOut(1, 'Ongoing')],
    delegatedVoteActions: delegatedVoteActionRows(),
    delegationsIn: delegatedFrom(2),
    delegationActions: delegationActionRows(),
    proposed: EVERY_REFUND,
    payouts: EVERY_PAYOUT,
}

const legacyGovAlias = (rawTab: string, govSlug: string, viewNav: string, activeView: string): StoryObj => ({
    ...story(ALL_GOVERNANCE, {tab: rawTab}),
    play: async ({canvasElement}) => {
        expect(openTab(canvasElement, 'Account')).toHaveAccessibleName(/^Governance/)
        const openGov = strip(canvasElement, 'Governance', 'tab').find(([, , current]) => current === 'page')
        expect(openGov?.[0]).toBe(govSlug)
        const activeOpt = viewOptions(canvasElement, viewNav).find(([, , current]) => current === 'page')
        expect(activeOpt?.[0]).toBe(activeView)
    },
})

export const LegacyDirectVotesTab = legacyGovAlias('direct-votes', 'votes', 'Votes view', 'Direct')
export const LegacyDirectVoteHistoryTab = legacyGovAlias('direct-vote-history', 'votes', 'Votes view', 'Direct history')
export const LegacyDelegatedVotesTab = legacyGovAlias('delegated-votes', 'votes', 'Votes view', 'Delegated')
export const LegacyDelegatedVoteHistoryTab = legacyGovAlias('delegated-vote-history', 'votes', 'Votes view', 'Delegated history')
export const LegacyDelegatorTracksTab = legacyGovAlias('delegator-tracks', 'delegators', 'Delegators view', 'Tracks')
export const LegacyDelegatorHistoryTab = legacyGovAlias('delegator-history', 'delegators', 'Delegators view', 'History')
export const LegacyDelegationHistoryTab = legacyGovAlias('delegation-history', 'delegations', 'Delegations view', 'History')
