import data from '../data.js'
import {account, acct, at, block, chainInfo, GENESIS_HASH, HEAD, HEAD_TIME, hashOf, headUnder, hex, identity, numn, ownVotes, paged, pagedActions, PEOPLE, person, rows, squidId, subData, subOf, transfer, weigh} from '../fixtures.js'
import {mined, pick, timestampSet} from './blocks.js'
import {holding, matchTokenApproval, matchTokenApprovalEvent, matchTokenTransfer} from './evm.js'

// the account every account page story is about, and the H160 it maps from
export const SUBJECT = account(77)
export const SUBJECT_EVM = '0x7e57a11ce0000000000000000000000000c0ffee'
export const ME = {id: SUBJECT, identityDisplay: null}

export const TREASURY = {id: chainInfo.treasuryAccount, identityDisplay: null}
export const PRIME_KEY = acct(90, identity('Numen Prime Council', {judgements: ['KnownGood']}))

// the chain row the way chainProps() hands it to components
export const CHAIN = (({name, head, finalizedHead, ...rest}) => ({chain: name, genesis: GENESIS_HASH, ...rest}))(chainInfo)

export const MAX_U128 = ((1n << 128n) - 1n).toString()
export const PLANCK = '1'

const sum = amounts => amounts.reduce((n, a) => n + BigInt(a), 0n).toString()

const floor0 = v => (v > 0n ? v : 0n)

// free less whatever frozen asks beyond reserved, under a zero existential deposit
const transferable = (free, reserved, frozen) => floor0(BigInt(free) - floor0(BigInt(frozen) - BigInt(reserved))).toString()

// balance is free plus reserved, the way the indexer writes it
export const funds = (free, reserved = '0', frozen = '0') => ({free, reserved, frozen, transferable: transferable(free, reserved, frozen), balance: sum([free, reserved])})

export const reservedOf = (...amounts) => sum(amounts)

export const subject = (traits = {}) => ({
    id: SUBJECT,
    ...funds(numn(1250.5)),
    nonce: 37,
    firstSeenBlock: 412_345,
    firstSeenTimestamp: at(412_345),
    lastActiveBlock: HEAD - 1_200,
    identityDisplay: null,
    identityJson: null,
    identitySubName: null,
    identitySubData: null,
    identitySuper: null,
    evmAddress: null,
    vestingLocked: '0',
    vestingJson: null,
    locksJson: null,
    holdsJson: null,
    depositsJson: null,
    ...traits,
})

// a sub entry as the account page reads it, the super carries its id
export function subUnder(parent, name) {
    const sub = subOf(parent, name)
    return {...sub, identitySuper: {id: parent.id, ...sub.identitySuper}}
}

export const VERDICTS = ['KnownGood', 'Reasonable', 'OutOfDate', 'FeePaid', 'Unknown', 'LowQuality', 'Erroneous']

// every field the runtime IdentityInfo carries, the long ones near their byte caps
export const FULL_FIELDS = {
    judgements: ['KnownGood'],
    avatar: 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
    bio: 'Independent PoScan mining collective running scanners on three continents since genesis, with operators on call around the clock',
    web: 'aurora-labs.example/about/the-operators-behind-the-collective',
    email: 'operators@aurora-labs.example',
    github: 'aurora-labs',
    matrix: '@aurora:matrix.org',
    x: '@aurora_labs',
    telegram: '@auroralabs',
    discord: 'auroralabs',
}

const registrarRow = (index, acc, traits = {}) => ({
    id: String(index),
    index,
    fee: numn(10 + index),
    addedAt: index === 0 ? null : 200_000 + index * 1_000,
    retiredAt: null,
    requestCount: 120 - index * 7,
    givenCount: 110 - index * 7,
    lastJudgementBlock: HEAD - index * 900,
    lastJudgementAt: at(HEAD - index * 900),
    account: acc,
    ...traits,
})

// one seat per verdict an identity can carry, seat 3 retired
export const REGISTRARS = [
    registrarRow(0, PEOPLE[0]),
    registrarRow(1, PEOPLE[1]),
    registrarRow(2, PEOPLE[5]),
    registrarRow(3, null, {fee: null, retiredAt: 640_000, retiredTimestamp: at(640_000)}),
    registrarRow(4, PEOPLE[2]),
    registrarRow(5, PEOPLE[3]),
    registrarRow(6, PEOPLE[9]),
]

export const RETIRED = REGISTRARS.filter(r => r.retiredAt != null).map(r => ({index: r.index}))

export const TRACKS = data.tracks.map(({id, name}) => ({id, name}))
export const CONVICTIONS = ['None', 'Locked1x', 'Locked2x', 'Locked3x', 'Locked4x', 'Locked5x', 'Locked6x']

// transfers an ordinary list never reaches, starting at height and going back one block each
export const transferCases = (height = HEAD - 3) => [
    transfer(height, 0, {from: TREASURY, extrinsic: null, call: null, amount: numn(120_000)}),
    transfer(height - 1, 2, {call: {pallet: 'Ethereum', method: 'transact'}}),
    transfer(height - 2, 4, {call: {pallet: 'Vesting', method: 'vested_transfer'}, amount: numn(250_000)}),
    transfer(height - 3, 1, {call: {pallet: 'Balances', method: 'transfer_all'}, from: PEOPLE[7], to: PEOPLE[8]}),
    transfer(height - 4, 3, {amount: PLANCK}),
    transfer(height - 5, 5, {amount: MAX_U128}),
]

// the subject sends every third transfer and receives the rest, or takes the side asked for
export const accountTransfers = (count, side) => rows(count, (h, i) => transfer(h, i, {[side ?? (i % 3 === 0 ? 'from' : 'to')]: ME}))

export const accountTransferCases = height => transferCases(height).map((t, i) => ({...t, ...(i === 1 || i === 4 ? {from: ME} : {to: ME})}))

const accountExtrinsic = (h, i, traits = {}) => ({
    id: squidId(h, i),
    block: {height: h, timestamp: at(h)},
    indexInBlock: i,
    hash: hashOf('extrinsic', h, i),
    pallet: 'Balances',
    method: 'transfer_keep_alive',
    leafCalls: null,
    signer: ME,
    success: true,
    error: null,
    fee: numn(0.0105),
    tip: '0',
    minerFee: numn(0.0021),
    treasuryFee: numn(0.0084),
    ...traits,
})

const CALLS = [
    ['Balances', 'transfer_keep_alive'],
    ['ConvictionVoting', 'vote'],
    ['Utility', 'batch_all'],
    ['Identity', 'set_identity'],
    ['Proxy', 'proxy'],
    ['Ethereum', 'transact'],
    ['Multisig', 'as_multi'],
]

const FAILED = {__kind: 'Module', value: {index: 10, error: '0x02000000'}}

// what a wrapper ran, counted by name the way the indexer writes it for the list to print under the call
const LEAVES = {
    batch_all: [{pallet: 'Balances', method: 'transfer_keep_alive', count: 3}, {pallet: 'Identity', method: 'set_identity', count: 1}],
    proxy: [{pallet: 'ConvictionVoting', method: 'vote', count: 1}],
}

export const accountExtrinsics = count =>
    rows(count, (h, i) => {
        const [pallet, method] = CALLS[i % CALLS.length]
        return accountExtrinsic(h, i % 4, {pallet, method, leafCalls: LEAVES[method] ?? null, success: i % 5 !== 3, error: i % 5 === 3 ? FAILED : null})
    })

const weighed = d => ({...d, votes: String(weigh(d.balance, d.conviction))})
const withVotes = v => ({...v, votes: ownVotes(v)})

const delegation = (i, traits = {}) =>
    weighed({
        id: `delegation-${i}`,
        conviction: CONVICTIONS[i % CONVICTIONS.length],
        balance: numn(1_000 * (i + 1) + 0.25 * i),
        block: HEAD - 1_000 * (i + 1),
        track: TRACKS[i % TRACKS.length],
        ...traits,
    })

// a referendum the account put deposits on, as the Proposed tab reads it
export const proposal = (index, status, deposits, extra = {}) => ({
    index,
    title: `Referendum ${index} title`,
    status,
    decidingSince: null,
    confirmingSince: null,
    inQueue: status === 'Ongoing' ? false : null,
    timeline: [],
    submittedAt: HEAD - 50_000 + index * 1_000,
    track: {name: 'small_spender'},
    deposits,
    ...extra,
})

export const proposalDeposit = (kind, state = 'Held', endedAt = null) => ({kind, amount: kind === 'Submission' ? numn(5) : numn(1_000), state, endedAt})

// one row per way a deposit stands, newest referendum first
export const EVERY_REFUND = [
    proposal(9, 'Ongoing', [proposalDeposit('Submission'), proposalDeposit('Decision')], {decidingSince: HEAD - 4_000, confirmingSince: HEAD - 400}),
    proposal(8, 'Approved', [proposalDeposit('Submission'), proposalDeposit('Decision')]),
    proposal(7, 'Rejected', [proposalDeposit('Submission')], {title: null}),
    proposal(4, 'Killed', [proposalDeposit('Submission', 'Slashed', HEAD - 9_000), proposalDeposit('Decision', 'Slashed', HEAD - 9_000)], {track: {name: 'treasurer'}}),
    proposal(1, 'Approved', [proposalDeposit('Decision', 'Refunded', HEAD - 20_000)], {track: {name: 'big_spender'}}),
]

// a payment this account received, keyed by the event that moved it
export const payout = (i, source, role, units, link = {}) => ({
    id: `${String(HEAD - 1_000 * (i + 1)).padStart(10, '0')}-0a1b2-${String(i).padStart(6, '0')}`,
    source,
    role,
    amount: numn(units),
    block: HEAD - 1_000 * (i + 1),
    spend: null,
    bounty: null,
    childBounty: null,
    ...link,
})

const paidSpend = (id, index) => ({spend: {id, referendum: index == null ? null : {index, status: 'Approved'}}})
const paidBounty = (index, description) => ({bounty: {index, description, referendum: {index: 12, status: 'Approved'}}})

// one row per source and role, a spend_local nobody voted on and a bounty without a description among them
export const EVERY_PAYOUT = [
    payout(0, 'Spend', 'Beneficiary', 20_000, paidSpend('spend-4', 28)),
    payout(1, 'ChildBounty', 'Beneficiary', 500, {childBounty: {childIndex: 1, description: 'Audit report review', parent: {index: 3}}}),
    payout(2, 'Bounty', 'Beneficiary', 4_500, paidBounty(3, 'Wallet audit')),
    payout(3, 'Bounty', 'Curator', 380, paidBounty(3, 'Wallet audit')),
    payout(4, 'ChildBounty', 'Curator', 25, {childBounty: {childIndex: 2, description: null, parent: {index: 3}}}),
    payout(5, 'Bounty', 'Beneficiary', 1_200, paidBounty(2, null)),
    payout(6, 'Spend', 'Beneficiary', 2_000, paidSpend('local-1', null)),
]

export const payouts = count => Array.from({length: count}, (_, i) => payout(i, 'Spend', 'Beneficiary', 100 + i, paidSpend(`spend-${count - i}`, count - i)))

export const proposals = count => Array.from({length: count}, (_, i) => proposal(count - i, 'Ongoing', [proposalDeposit('Submission')]))

// the incoming list is ordered by balance, biggest first
export const delegatedFrom = (count, tracks = TRACKS) =>
    Array.from({length: count}, (_, i) => delegation(i + 100, {who: person(i + 1), track: tracks[i % tracks.length], balance: numn(500 * (count - i) + 0.5)}))

// one account delegating the same balance on each track given, which the incoming list keeps in track order
export const delegatedOnTracks = (who, tracks, balance) => tracks.map((track, i) => delegation(i + 200, {who, track, balance, conviction: 'Locked3x', block: HEAD - 2_000}))

// one delegator per conviction given, each putting 1,000 on Root
export const delegatedAt = convictions => convictions.map((conviction, i) => delegation(i + 300, {who: person(i + 1), track: TRACKS[0], balance: numn(1_000), conviction, block: HEAD - 3_000}))

const PROXY_TYPES = ['Any', 'Governance', 'NonTransfer']

const proxy = (i, traits = {}) => ({id: `proxy-${i}`, proxyType: PROXY_TYPES[i % PROXY_TYPES.length], delay: [0, 100, 14_400][Math.floor(i / 3) % 3], ...traits})

// accounts that may act for the subject, and accounts the subject may act for
export const proxyDelegates = count => Array.from({length: count}, (_, i) => proxy(i, {delegatee: person(i)}))
export const proxyFor = count => Array.from({length: count}, (_, i) => proxy(i + 50, {delegator: person(i + 3)}))

// one delegate of one type held several times over, apart only in the delay, shortest first
export const proxyDelays = (delegatee, proxyType, delays) => delays.map((delay, i) => proxy(i, {delegatee, proxyType, delay}))

const refOf = id => (id === SUBJECT ? ME : (PEOPLE.find(p => p.id === id) ?? {id, identityDisplay: null}))

// the events the approvals and the status leave behind, the first approver
// opening the operation and a cancel coming from that same depositor
function timelineOf(op) {
    const steps = op.approvals.map((who, k) => ({name: k === 0 ? 'Multisig.NewMultisig' : 'Multisig.MultisigApproval', account: who, block: op.createdBlock + k * 40}))
    if (op.status === 'MultisigExecuted') steps.at(-1).name = 'Multisig.MultisigExecuted'
    if (op.status === 'MultisigCancelled') steps.push({name: 'Multisig.MultisigCancelled', account: op.approvals[0], block: op.updatedBlock})
    return steps.map(s => ({...s, event: squidId(s.block, 3), timestamp: at(s.block), extrinsic: squidId(s.block, 1)}))
}

export const multisigOp = (i, traits = {}) => {
    const op = {
        id: `multisig-${i}`,
        callHash: hashOf('call', i),
        approvals: [account(1), account(2)],
        threshold: 2,
        signatories: [account(1), account(2), SUBJECT],
        status: 'MultisigExecuted',
        result: {__kind: 'Ok'},
        deposit: numn(20.088),
        createdBlock: HEAD - 4_000 - i * 700,
        updatedBlock: HEAD - 3_000 - i * 700,
        multisig: person(i + 2),
        call: null,
        ...traits,
    }
    return {depositor: refOf(op.approvals[0]), timeline: timelineOf(op), ...op}
}

// the call an operation runs and the tree under it, dispatched as the multisig
export function multisigCall(multisig, spec, height = HEAD - 120) {
    const {calls} = pick(mined(height, [timestampSet, spec]), 1)
    const [root] = calls
    return {
        call: {id: root.id, pallet: root.pallet, method: root.method, extrinsic: {id: root.id}},
        calls: calls.map(c => ({...c, origin: multisig})),
    }
}

// every way an operation can stand, the open ones first
export const MULTISIG_ENDS = [
    {status: 'NewMultisig', approvals: [SUBJECT], result: null},
    {status: 'MultisigApproval', approvals: [SUBJECT, account(1)], threshold: 3, result: null},
    {status: 'MultisigExecuted', result: {__kind: 'Ok'}},
    {status: 'MultisigExecuted', result: {__kind: 'Err', value: FAILED}},
    {status: 'MultisigCancelled', approvals: [account(1)], result: null},
    {status: 'NewMultisig', approvals: [account(3)], result: null},
]

export const multisigOps = () => MULTISIG_ENDS.map((end, i) => multisigOp(i, end))

export const SIGNATORIES = [account(1), account(2), account(4), account(5), account(6)]

// a multisig the subject signs for, each with an account of its own
export const membership = (i, traits = {}) => ({
    id: account(300 + i),
    threshold: 2,
    signatories: [account(1), account(2), SUBJECT],
    pending: 1,
    operations: 7,
    lastActiveBlock: HEAD - 3_000 - i * 700,
    account: {...person(i), id: account(300 + i)},
    ...traits,
})

export const memberships = count => Array.from({length: count}, (_, i) => membership(i, {threshold: 2 + (i % 2), pending: i % 3, operations: 1 + i * 3}))

export const vote = (i, traits = {}) =>
    withVotes({
        id: `vote-${i}`,
        kind: 'Standard',
        aye: true,
        conviction: 'Locked1x',
        balance: numn(1_000 + i * 250),
        ayeAmount: null,
        nayAmount: null,
        abstainAmount: null,
        block: HEAD - 500 * (i + 1),
        removed: false,
        lockedUntil: null,
        unlockedAt: null,
        referendum: poll(6, 'Ongoing', null),
        ...traits,
    })

export function poll(index, status, endedAt, traits = {}) {
    return {index, title: `Referendum ${index} title`, status, decidingSince: status === 'Ongoing' ? HEAD - 20_000 : null, confirmingSince: null, inQueue: status === 'Ongoing' ? false : null, timeline: [], endedAt, ...traits}
}

// one row per way a vote list files a vote and frees its balance, the won 3x
// and 6x votes still locked past their end, the removed one freed by an unlock
const VOTE_CASES = [
    {aye: true, conviction: 'Locked1x', referendum: poll(6, 'Ongoing', null, {title: 'Fund the Q4 explorer roadmap'})},
    {kind: 'Split', aye: null, conviction: null, balance: null, ayeAmount: numn(4_000), nayAmount: numn(1_500), referendum: poll(9, 'Ongoing', null, {confirmingSince: HEAD - 2_000})},
    {aye: true, conviction: 'Locked3x', lockedUntil: 940_560, referendum: poll(10, 'Approved', 698_640)},
    {aye: false, conviction: 'Locked6x', balance: numn(250_000), lockedUntil: 2_478_720, referendum: poll(1, 'Rejected', 543_360, {title: 'Treasury spend for community events across Asia, Europe and the Americas'})},
    {aye: false, conviction: 'None', lockedUntil: 588_640, referendum: poll(0, 'Approved', 588_640)},
    {kind: 'SplitAbstain', aye: null, conviction: null, balance: null, ayeAmount: numn(100), nayAmount: numn(100), abstainAmount: numn(9_800), lockedUntil: 520_960, referendum: poll(11, 'TimedOut', 520_960)},
    {aye: false, conviction: 'Locked2x', lockedUntil: 652_000, referendum: poll(2, 'Cancelled', 652_000, {title: null})},
    {aye: true, conviction: 'Locked4x', lockedUntil: 820_960, referendum: poll(3, 'TimedOut', 820_960)},
    {aye: false, conviction: 'Locked5x', lockedUntil: 790_000, referendum: poll(4, 'Killed', 790_000)},
    {aye: true, conviction: 'Locked1x', removed: true, lockedUntil: HEAD - 5_000, unlockedAt: HEAD - 4_000, referendum: poll(8, 'Ongoing', null, {decidingSince: null})},
]

export const voteRows = () => VOTE_CASES.map((c, i) => vote(i, c))

// a delegation a referendum counts through the account's standard vote there
export const delegatedVote = (index, conviction, units, from = person(1)) => weighed({conviction, balance: numn(units), voter: {id: SUBJECT}, delegator: {id: from.id}, referendum: {index}})

// a vote the account's delegation rode, the target's standard vote carrying it
export const delegatedVoteOut = (i, status, traits = {}) =>
    weighed({id: `delegated-${i}`, aye: true, conviction: 'Locked3x', balance: numn(5_000), removed: false, block: HEAD - 500 * (i + 1), voter: person(2), delegator: {id: SUBJECT}, referendum: poll(i, status, status === 'Ongoing' ? null : HEAD - 1_000, {track: TRACKS[i % TRACKS.length]}), ...traits})

// a change to one of the account's delegated votes, newest first
export const delegatedVoteAction = (i, traits = {}) => {
    const h = HEAD - 500 * (i + 1)
    return weighed({id: `${i}-${squidId(h, 4)}-${SUBJECT}`, method: 'Voted', aye: true, conviction: 'Locked3x', balance: numn(5_000), removed: false, block: h, indexInBlock: 4, timestamp: at(h), voter: person(2), delegator: {id: SUBJECT}, referendum: {index: i, title: `Referendum ${i} title`}, ...traits})
}

const DELEGATED_VOTE_ACTION_CASES = [
    {method: 'Voted'},
    {method: 'Voted', aye: false},
    {method: 'Voted', removed: true},
    {method: 'VoteRemoved', removed: true},
    {method: 'Delegated', conviction: 'None'},
    {method: 'Undelegated', removed: true},
]

export const delegatedVoteActionRows = () => DELEGATED_VOTE_ACTION_CASES.map((c, i) => delegatedVoteAction(i, c))

// a vote the account cast or took off, newest first. delegatedVotes is what its
// casting record held as the block ended
export const voteAction = (i, traits = {}) => {
    const h = HEAD - 300 * (i + 1)
    return withVotes({
        id: `6-${squidId(h, 3)}`,
        method: 'Voted',
        voter: ME,
        kind: 'Standard',
        aye: true,
        conviction: 'Locked1x',
        balance: numn(1_000 + i * 250),
        ayeAmount: null,
        nayAmount: null,
        abstainAmount: null,
        delegatedVotes: '0',
        block: h,
        indexInBlock: 3,
        timestamp: at(h),
        referendum: {index: 6},
        ...traits,
    })
}

// one row per decision, each conviction label, a removal and a vote carrying delegations
const VOTE_ACTION_CASES = [
    {conviction: 'Locked1x', delegatedVotes: numn(4_500)},
    {method: 'VoteRemoved', aye: false, conviction: 'Locked3x', referendum: {index: 9}},
    {aye: false, conviction: 'Locked3x', referendum: {index: 9}},
    {kind: 'Split', aye: null, conviction: null, balance: null, ayeAmount: numn(4_000), nayAmount: numn(1_500), referendum: {index: 10}},
    {kind: 'SplitAbstain', aye: null, conviction: null, balance: null, ayeAmount: numn(100), nayAmount: numn(100), abstainAmount: numn(9_800), referendum: {index: 11}},
    {conviction: 'None', referendum: {index: 0}},
    {conviction: 'Locked2x', referendum: {index: 2}},
    {aye: false, conviction: 'Locked4x', referendum: {index: 3}},
    {conviction: 'Locked5x', referendum: {index: 4}},
    {conviction: 'Locked6x', balance: numn(250_000), referendum: {index: 1}},
]

export const voteActionRows = () => VOTE_ACTION_CASES.map((c, i) => voteAction(i, c))

// a delegation the account set up or ended, or one somebody else pointed at it
export const delegationAction = (i, traits = {}) => {
    const h = HEAD - 400 * (i + 1)
    return {
        id: squidId(h, 2),
        method: 'Delegated',
        conviction: CONVICTIONS[i % CONVICTIONS.length],
        balance: numn(1_000 * (i + 1) + 0.25 * i),
        block: h,
        indexInBlock: 2,
        timestamp: at(h),
        track: TRACKS[i % TRACKS.length],
        who: ME,
        target: person(i),
        ...traits,
    }
}

// both directions and both methods, plus on each side a delegation its own block undid, which leaves no amount
const DELEGATION_ACTION_CASES = [
    {who: person(3), target: ME},
    {method: 'Undelegated', target: person(5), track: TRACKS[3]},
    {method: 'Undelegated', who: person(4), target: ME},
    {target: person(5)},
    {who: person(4), target: ME, conviction: null, balance: null},
    {target: person(6), conviction: null, balance: null},
]

export const delegationActionRows = () => DELEGATION_ACTION_CASES.map((c, i) => delegationAction(i, c))

// one of the account's own delegation steps, Delegated unless traits say otherwise
export const delegationStep = (block, target, track, traits = {}) => delegationAction(0, {id: squidId(block, 2), block, timestamp: at(block), target, track, ...traits})

export const delegationActionsOf = (count, side) =>
    Array.from({length: count}, (_, i) => delegationAction(i, side === 'out' ? {target: person(i)} : {who: person(i), target: ME}))

// the last name fills all 32 bytes a Raw sub name can hold
const SUB_NAMES = ['payouts', 'treasury-ops', 'cold-storage', 'validator-payouts-europe-west-01']

// names in the order the query sorts them, the sub filed under a hash has no name and comes last
export const subRows = count => {
    const named = Array.from({length: Math.max(1, count - 1)}, (_, i) => SUB_NAMES[i] ?? `node-${String(i).padStart(2, '0')}`).sort()
    return [...named, null].slice(0, count).map((name, i) => ({id: account(300 + i), identitySubName: name, identitySubData: name == null ? {__kind: 'BlakeTwo256', value: hashOf('sub', 1)} : subData(name)}))
}

const identityInfo = fields => Object.fromEntries(['display', 'avatar', 'bio', 'web', 'email', 'github', 'matrix', 'x', 'telegram', 'discord'].map(k => [k, hex(fields[k] ?? '')]))

const step = (h, index, method, args, call = null, signed = true) => ({
    id: squidId(h, index),
    indexInBlock: index,
    method,
    args,
    block: {height: h, timestamp: at(h)},
    call,
    extrinsic: signed ? {id: squidId(h, 1)} : null,
})

export const identitySet = h =>
    step(h, 3, 'IdentitySet', {who: SUBJECT}, {method: 'set_identity', args: {info: identityInfo({display: 'Aurora Labs', web: 'aurora.example', x: '@aurora_labs', discord: 'auroralabs'})}})

const subId = n => ({__kind: 'Id', value: account(n)})

// every event the identity pallet raises about an account, newest first
export const identityTimeline = () => [
    step(HEAD - 100, 4, 'JudgementGiven', {target: SUBJECT, registrarIndex: 0}, {method: 'provide_judgement', args: {regIndex: 0, judgement: {__kind: 'Reasonable'}}}),
    step(HEAD - 400, 2, 'JudgementRequested', {who: SUBJECT, registrarIndex: 0}, {method: 'request_judgement', args: {regIndex: 0, maxFee: numn(10)}}),
    step(HEAD - 900, 6, 'SubIdentitiesSet', {main: SUBJECT, numberOfSubs: 2, newDeposit: numn(4.02)}, {
        method: 'set_subs',
        args: {subs: [[account(300), {__kind: 'Raw7', value: hex('payouts')}], [account(301), {__kind: 'BlakeTwo256', value: hashOf('sub', 1)}]]},
    }),
    step(HEAD - 1_500, 2, 'SubIdentityRenamed', {sub: account(300), main: SUBJECT}, {method: 'rename_sub', args: {sub: subId(300), data: {__kind: 'Raw7', value: hex('payouts')}}}),
    step(HEAD - 2_000, 5, 'SubIdentityAdded', {sub: account(300), main: SUBJECT, deposit: numn(2.01)}, {method: 'add_sub', args: {sub: subId(300), data: {__kind: 'Raw6', value: hex('payout')}}}),
    step(HEAD - 2_600, 1, 'SubIdentityRemoved', {sub: account(302), main: SUBJECT, deposit: numn(2.01)}, {method: 'remove_sub', args: {sub: subId(302)}}),
    step(HEAD - 3_100, 3, 'SubIdentityRevoked', {sub: SUBJECT, main: account(1), deposit: numn(2.01)}, {method: 'quit_sub', args: {}}),
    step(HEAD - 3_500, 2, 'PrimaryUsernameSet', {who: SUBJECT, username: hex('aurora.numen')}, {method: 'set_primary_username', args: {username: hex('aurora.numen')}}),
    step(HEAD - 3_600, 4, 'UsernameSet', {who: SUBJECT, username: hex('aurora.numen')}, null, false),
    step(HEAD - 3_800, 3, 'UsernameQueued', {who: SUBJECT, username: hex('aurora.numen'), expiration: HEAD + 100_000}, {method: 'set_username_for', args: {who: {__kind: 'Id', value: SUBJECT}, username: hex('aurora.numen'), signature: null, useAllocation: true}}),
    step(HEAD - 4_000, 7, 'DanglingUsernameRemoved', {who: SUBJECT, username: hex('old-aurora.numen')}, {method: 'remove_dangling_username', args: {username: hex('old-aurora.numen')}}),
    step(HEAD - 5_000, 2, 'JudgementGiven', {target: SUBJECT, registrarIndex: 5}, {method: 'provide_judgement', args: {regIndex: 5, judgement: {__kind: 'Erroneous'}}}),
    step(HEAD - 5_400, 2, 'JudgementGiven', {target: SUBJECT, registrarIndex: 1}, {method: 'provide_judgement', args: {regIndex: 1, judgement: {__kind: 'KnownGood'}}}),
    step(HEAD - 6_000, 3, 'JudgementUnrequested', {who: SUBJECT, registrarIndex: 3}, {method: 'cancel_request', args: {regIndex: 3}}),
    step(HEAD - 7_000, 2, 'JudgementRequested', {who: SUBJECT, registrarIndex: 3}, {method: 'request_judgement', args: {regIndex: 3, maxFee: numn(5)}}),
    step(HEAD - 8_000, 2, 'IdentityKilled', {who: SUBJECT, deposit: numn(5.41)}, null, false),
    step(HEAD - 9_000, 3, 'IdentityCleared', {who: SUBJECT, deposit: numn(5.41)}, {method: 'clear_identity', args: {}}),
    identitySet(HEAD - 10_000),
]

// the verdicts behind the JudgementGiven rows above, the second lost to a clear in its own block
export const timelineVerdicts = () => [
    {id: squidId(HEAD - 100, 4), kind: 'Reasonable', fee: null},
    {id: squidId(HEAD - 5_000, 2), kind: null, fee: null},
    {id: squidId(HEAD - 5_400, 2), kind: 'KnownGood', fee: numn(12.5)},
]

// the requests and judgements seat 2 dealt with, newest first, the seat judging its own holder among them
export const seatTimeline = () => [
    step(HEAD - 60, 3, 'JudgementRequested', {who: PEOPLE[4].id, registrarIndex: 2}),
    step(HEAD - 200, 4, 'JudgementGiven', {target: PEOPLE[4].id, registrarIndex: 2}),
    step(HEAD - 900, 2, 'JudgementGiven', {target: SUBJECT, registrarIndex: 2}, null, false),
    step(HEAD - 1_400, 2, 'JudgementUnrequested', {who: PEOPLE[3].id, registrarIndex: 2}),
    step(HEAD - 2_000, 5, 'JudgementGiven', {target: PEOPLE[1].id, registrarIndex: 2}),
    step(HEAD - 2_100, 2, 'JudgementRequested', {who: PEOPLE[1].id, registrarIndex: 2}),
    step(HEAD - 3_000, 3, 'JudgementGiven', {target: PEOPLE[0].id, registrarIndex: 2}),
]

// the verdicts behind the JudgementGiven rows above, the one at HEAD - 2_000 lost to a clear in its own block
export const seatVerdicts = () => [
    {id: squidId(HEAD - 200, 4), kind: 'Erroneous', fee: null},
    {id: squidId(HEAD - 900, 2), kind: 'KnownGood', fee: null},
    {id: squidId(HEAD - 2_000, 5), kind: null, fee: null},
    {id: squidId(HEAD - 3_000, 3), kind: 'FeePaid', fee: numn(12)},
]

// a judgement entry as the index keeps it now, FeePaid with the fee it holds
export const judgementEntry = (who, index, h, kind = 'FeePaid', signed = true) => ({
    id: `${who.id}-${index}`,
    kind,
    fee: kind === 'FeePaid' ? numn(10 + index) : null,
    timestamp: at(h),
    account: who,
    registrar: {index, account: REGISTRARS.find(r => r.index === index).account},
    event: {extrinsic: signed ? {id: squidId(h, 1)} : null},
})

// what seat 2 holds now, newest first, the seat's own holder judged by a dispatch with no extrinsic
export const seatEntries = () => [
    judgementEntry(PEOPLE[4], 2, HEAD - 60),
    judgementEntry({id: SUBJECT}, 2, HEAD - 900, 'KnownGood', false),
    judgementEntry(PEOPLE[1], 2, HEAD - 2_100, 'Reasonable'),
    judgementEntry(PEOPLE[0], 2, HEAD - 3_000, 'Erroneous'),
]

export const validatorRow = (traits = {}) => ({
    id: SUBJECT,
    active: true,
    status: 'Active',
    lockedAmount: numn(100_000_000),
    bondedAmount: null,
    unlockBlock: null,
    offlineSessionCount: null,
    votingWeight: null,
    paidWeight: null,
    rewards: '0',
    lockExpiry: HEAD + 120_960,
    kicked: null,
    rejoinCooldown: null,
    firstSeenBlock: 12_000,
    lastActiveSession: 16_666,
    account: ME,
    ...traits,
})

const JJFU = '0x0c75ace277b402399cf8fb811b871169e5d675f9f7c5c9a72a72c4bb8044d917'
const offence = (eventId, kind, block, timestamp, event, who = '') => ({id: who ? `${eventId}-${who}` : eventId, kind, block, timestamp, event})

// the heartbeats jJFU missed on mainnet, newest first. SomeOffline comes from
// the runtime, so no extrinsic raised it
export const JJFU_OFFLINE = [
    offence('0000292620-ffde7-000000', 'Offline', 292_620, '2026-10-17T18:11:11.000Z', {indexInBlock: 0, extrinsic: null}, JJFU),
    offence('0000292560-1f5ec-000000', 'Offline', 292_560, '2026-10-17T18:01:32.000Z', {indexInBlock: 0, extrinsic: null}, JJFU),
]

// mainnet has never reported an equivocation, so this one is made up
export const MADE_UP_EQUIVOCATION = offence('0000293100-00000-000004', 'Equivocation', 293_100, '2026-10-17T19:39:11.000Z', {indexInBlock: 4, extrinsic: {id: '0000293100-00000-000002'}})

// a Validator event the way a step reads it, runtime hooks raise theirs at
// initialization with no extrinsic
const validatorEvent = (h, index, method, args, signed = true) => ({
    id: squidId(h, index),
    indexInBlock: index,
    method,
    phase: signed ? 'ApplyExtrinsic' : 'Initialization',
    args,
    extrinsic: signed ? {id: squidId(h, 1)} : null,
    block: {height: h, timestamp: at(h)},
})
const validatorStep = (event, renewals = 0, lastEvent = event) => ({id: event.id, renewals, event, lastEvent, genesisLock: null, genesisExempt: null})
const genesisStep = (who, genesisLock, genesisExempt) => ({id: `0000000000-${who}`, renewals: 0, event: null, lastEvent: null, genesisLock, genesisExempt})

const DAY = 8_640
const LOCK_DAYS = 180
const renewal = (h, who = SUBJECT) => validatorEvent(h, 0, 'ValidatorLocked', {who, amount: numn(100_000_000), expiryBlock: h + LOCK_DAYS * DAY}, false)

// steps newest first, the way the tab orders them
export const validatorLifecycle = () => {
    const locked = HEAD - 40 * DAY
    return [
        validatorStep(validatorEvent(locked + 31 * DAY, 3, 'StakeExemptSet', {who: SUBJECT, exempt: false})),
        validatorStep(validatorEvent(locked + 30 * DAY + 2, 1, 'ValidatorKicked', {who: SUBJECT, reason: {__kind: 'Offline'}}, false)),
        validatorStep(renewal(locked + DAY), 29, renewal(locked + 29 * DAY)),
        validatorStep(validatorEvent(locked, 4, 'ValidatorLocked', {who: SUBJECT, amount: numn(100_000_000), expiryBlock: locked + LOCK_DAYS * DAY})),
        validatorStep(validatorEvent(locked - 500, 3, 'StakeExemptSet', {who: SUBJECT, exempt: true})),
    ]
}

// jJFU on mainnet, its daily renewals from the first to the latest, then the
// lock and exemption genesis wrote
export const JJFU_STEPS = [
    validatorStep(renewal(8_640, JJFU), 29, renewal(250_560, JJFU)),
    genesisStep(JJFU, {amount: '0', lockBlock: 0, expiryBlock: 1_555_200, status: {__kind: 'Active'}}, true),
]

// a genesis validator with neither a lock nor an exemption, which the
// runtime's genesis never writes but the schema allows
export const GENESIS_BARE = [genesisStep(SUBJECT, null, false)]

// one validator's whole history newest first, every step genesis and the
// runtime's Validator events leave. exempt at genesis, the exemption revoked
// for a stake renewed until an equivocation kicked it and freed the lock, a
// second lock dropped before promotion, the exemption back and a request to leave
export const validatorEveryStep = () => {
    const daysAgo = days => HEAD - days * DAY
    const locked = (h, index) => validatorEvent(h, index, 'ValidatorLocked', {who: SUBJECT, amount: numn(100_000_000), expiryBlock: h + LOCK_DAYS * DAY})
    return [
        validatorStep(validatorEvent(daysAgo(30), 2, 'ValidatorExitRequested', {who: SUBJECT})),
        validatorStep(validatorEvent(daysAgo(40), 3, 'StakeExemptSet', {who: SUBJECT, exempt: true})),
        validatorStep(validatorEvent(daysAgo(60) + 360, 0, 'PendingValidatorDropped', {who: SUBJECT}, false)),
        validatorStep(locked(daysAgo(60), 2)),
        validatorStep(validatorEvent(daysAgo(70), 0, 'LockReleased', {who: SUBJECT, amount: numn(100_000_000)}, false)),
        validatorStep(validatorEvent(daysAgo(78) + 41, 1, 'ValidatorKicked', {who: SUBJECT, reason: {__kind: 'Equivocation'}}, false)),
        validatorStep(validatorEvent(daysAgo(78) + 40, 5, 'EquivocationReported', {who: SUBJECT}, false)),
        validatorStep(renewal(daysAgo(98)), 20, renewal(daysAgo(79))),
        validatorStep(locked(daysAgo(99), 4)),
        validatorStep(validatorEvent(daysAgo(100), 3, 'StakeExemptSet', {who: SUBJECT, exempt: false})),
        genesisStep(SUBJECT, {amount: '0', lockBlock: 0, expiryBlock: LOCK_DAYS * DAY, status: {__kind: 'Active'}}, true),
    ]
}

// round after round of lock, ask to leave and get the stake back, then a
// fresh lock, newest first
export const validatorRounds = rounds =>
    Array.from({length: rounds * 3 + 1}, (_, i) => {
        const h = HEAD - (i + 1) * 2 * DAY
        const [method, args, signed] = [
            ['ValidatorLocked', {who: SUBJECT, amount: numn(100_000_000), expiryBlock: h + LOCK_DAYS * DAY}, true],
            ['LockReleased', {who: SUBJECT, amount: numn(100_000_000)}, false],
            ['ValidatorExitRequested', {who: SUBJECT}, true],
        ][i % 3]
        return validatorStep(validatorEvent(h, 2, method, args, signed))
    })

// days newest first, the way the summary orders them, at the mint of 150 a
// block with fees on every other day
export const minedDays = count =>
    Array.from({length: count}, (_, i) => {
        const blocks = 12 + ((i * 37) % 90)
        return {day: new Date(HEAD_TIME - i * 86_400_000).toISOString().slice(0, 10), blocks, rewards: numn(blocks * 150), fees: numn(i % 2 ? 0.0021 : 0)}
    })

// the 30-day window over every miner, the subject's day rows among them
export const minerWindow = (subject, others) => [...subject.map(d => ({...d, account: ME})), ...others.map((blocks, i) => ({day: dayBefore(0), blocks, rewards: numn(blocks * 150), fees: '0', account: person(i)}))]

const dayBefore = days => new Date(HEAD_TIME - days * 86_400_000).toISOString().slice(0, 10)

// the subject's day rows oldest first, the head day last. every fourth day is
// quiet and writes no row, so the charts carry the close across it
export const accountDayRows = (count, {quiet = true} = {}) =>
    Array.from({length: count}, (_, i) => count - 1 - i)
        .filter(back => !quiet || back === 0 || back % 4 !== 3)
        .map(back => {
            const k = count - back
            const free = numn(1_000 + ((k * 137) % 900) + k * 11.5)
            const reserved = numn(k > count / 2 ? 250 : 0)
            const frozen = numn(k > count / 3 ? 400 : 0)
            const feeTreasury = numn(0.4 * ((k % 5) + 1))
            const feeMiner = numn(0.1 * ((k % 5) + 1))
            const tip = numn(k % 3 === 0 ? 0.05 : 0)
            const transfersIn = (k * 3) % 4
            const transfersOut = (k * 5) % 6
            return {
                day: dayBefore(back),
                free,
                reserved,
                frozen,
                transferable: transferable(free, reserved, frozen),
                extrinsics: (k * 7) % 5,
                transfersIn,
                transfersOut,
                transferInVolume: numn(transfersIn * (120 + k * 5)),
                transferOutVolume: numn(transfersOut * (95 + k * 4)),
                fees: sum([feeTreasury, feeMiner, tip]),
                feeTreasury,
                feeMiner,
                tip,
            }
        })

// blocks the subject mined, newest first, some carrying fees on top of the mint
export const minedBlockRows = count => rows(count, (h, i) => block(h, {author: ME, minerFees: i % 2 ? numn(0.0021) : '0'}))

const WTMR = '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9'

const contract = n => '0x' + ('e' + n.toString(16)).repeat(20).slice(0, 40)

const tokenRow = (address, traits = {}) => ({
    id: address,
    name: 'Wrapped Tumor',
    symbol: 'WTMR',
    decimals: 18,
    totalSupply: numn(21_000_000),
    holderCount: 1_204,
    transferCount: 48_211,
    deployTx: {id: hashOf('evm-tx', 300_000, 0), from: contract(0), timestamp: at(300_000), block: {height: 300_000}},
    firstBlock: 300_010,
    token0: null,
    token1: null,
    token0Symbol: null,
    token1Symbol: null,
    proxyType: null,
    implementations: null,
    ...traits,
})

// a token with an icon, one with six decimals, one that answers nothing and one with a long name
const TOKENS = [
    tokenRow(WTMR),
    tokenRow(contract(1), {name: 'Orbit Credits', symbol: 'ORB', decimals: 6, totalSupply: '1000000000000000'}),
    tokenRow(contract(2), {name: null, symbol: null, decimals: null, totalSupply: null, deployTx: null}),
    tokenRow(contract(3), {name: 'A token name long enough to crowd its balance off the row', symbol: 'LONGNAME'}),
]

export const HOLDING = holding(TOKENS[0], numn(1_532.75), {transferInVolume: numn(1_600), transferOutVolume: numn(67.25), transferInCount: 12, transferOutCount: 3})

// by token name with the nameless token last, the way the query orders them
export const holdingRows = count => {
    const plain = Array.from({length: count - TOKENS.length}, (_, i) => holding(tokenRow(contract(10 + i), {name: `Token ${String(i + 1).padStart(2, '0')}`, symbol: `TK${i + 1}`}), numn(1_000 / (i + 1))))
    return [holding(TOKENS[3], MAX_U128), holding(TOKENS[1], '1234567890'), ...plain, HOLDING, holding(TOKENS[2], '42', {firstInBlock: null})]
}

// rows the index keeps for tokens the account doesn't hold, a zero balance or no answer to balanceOf
export const NOT_HELD = [holding(TOKENS[1], '0', {transferOutVolume: '1000000', transferOutCount: 1}), holding(TOKENS[2], null)]

const tokenTransfer = (h, i, traits = {}) => {
    const token = TOKENS[i % 2]
    const tx = hashOf('evm', h, i)
    return {
        id: `${tx}-${i}`,
        from: i % 2 === 0 ? SUBJECT_EVM : contract(10 + (i % 5)),
        to: i % 2 === 0 ? contract(20 + (i % 4)) : SUBJECT_EVM,
        amount: token.decimals === 6 ? String(1_000_000 + ((h * 13 + i) % 9_000_000)) : numn(10 + ((h * 13 + i) % 900) / 7),
        thirdParty: false,
        timestamp: at(h),
        token: {id: token.id, symbol: token.symbol, decimals: token.decimals},
        transaction: {id: tx},
        extrinsic: {id: squidId(h, i + 1)},
        block: {height: h},
        ...traits,
    }
}

export const tokenTransferRows = (count, side) =>
    rows(count, (h, i) =>
        tokenTransfer(h, i, side === 'from' ? {from: SUBJECT_EVM, to: contract(20 + (i % 4))} : side === 'to' ? {from: contract(10 + (i % 5)), to: SUBJECT_EVM} : {})
    )

// one tx's transfers to and from the account at the given log numbers, each amount equal to its log number so the order shows on screen
export const tokenTransfersInOneTx = (h, logIndexes) => {
    const tx = hashOf('evm', h, 0)
    const {id, symbol, decimals} = TOKENS[1]
    return logIndexes.map((logIndex, i) => tokenTransfer(h, i, {id: `${tx}-${logIndex}`, transaction: {id: tx}, token: {id, symbol, decimals}, amount: String(BigInt(logIndex) * 10n ** BigInt(decimals))}))
}

// a token that answers no symbol or decimals, and an amount at the u128 ceiling
export const tokenTransferCases = (height = HEAD - 3) => [
    tokenTransfer(height, 0, {token: {id: TOKENS[2].id, symbol: null, decimals: null}, amount: '42'}),
    tokenTransfer(height - 1, 1, {token: {id: TOKENS[3].id, symbol: TOKENS[3].symbol, decimals: 18}, amount: MAX_U128}),
]

// an SS58 account's Revive.call makes a transfer no Ethereum transaction carries,
// and a contract call an enactment dispatched comes with no extrinsic either
export const tokenTransferSources = (height = HEAD - 3) => [tokenTransfer(height, 0), tokenTransfer(height - 1, 2, {transaction: null}), tokenTransfer(height - 2, 4, {transaction: null, extrinsic: null})]

// a zero transfer is poisoning only when neither side sent it, a third party
// moving tokens or a side sending nothing stays plain
export const tokenTransferPoisoning = (height = HEAD - 3) => [
    tokenTransfer(height, 0),
    tokenTransfer(height - 1, 2, {amount: '0', thirdParty: true}),
    tokenTransfer(height - 2, 1, {amount: '0', thirdParty: true}),
    tokenTransfer(height - 3, 4, {amount: '0'}),
    tokenTransfer(height - 4, 3, {thirdParty: true}),
]

// what the subject moved with one counterparty, an account for the native
// token or an EVM address for a contract token
export const counterpartyRow = (counterparty, traits = {}) => ({
    id: `${typeof counterparty === 'string' ? counterparty : counterparty.id}-pair`,
    amountIn: '0',
    countIn: 0,
    amountOut: '0',
    countOut: 0,
    firstBlock: HEAD - 9_000,
    lastBlock: HEAD - 40,
    counterparty,
    ...traits,
})

// the list as given, the rings' rows biggest first each way, and the totals
// the subject's own row sums them to
export const counterpartyPage = list => {
    const big = key => (a, b) => (BigInt(b[key]) > BigInt(a[key]) ? 1 : BigInt(b[key]) < BigInt(a[key]) ? -1 : 0)
    return {
        rows: list,
        ins: list.filter(r => r.countIn > 0).sort(big('amountIn')),
        outs: list.filter(r => r.countOut > 0).sort(big('amountOut')),
        volumeIn: sum(list.map(r => r.amountIn)),
        volumeOut: sum(list.map(r => r.amountOut)),
    }
}

// the PureCreated event that spawned the subject, its args the way the index keeps them
export const pureCreatedBy = (who, height) => ({args: {pure: SUBJECT, who: who.id, proxyType: 'Any', disambiguationIndex: 0}, block: {height}})

const OPEN = ['NewMultisig', 'MultisigApproval']

const count = n => ({totalCount: n})

// what the index keeps for an account delegations point to, each delegator counted once at its largest balance
const delegate = delegations => {
    const most = new Map()
    for (const d of delegations) most.set(d.who.id, BigInt(d.balance) > BigInt(most.get(d.who.id) ?? 0) ? d.balance : most.get(d.who.id))
    const trackTotals = [...new Map(delegations.map(d => [d.track.id, d.track]))]
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([, track]) => {
            const on = delegations.filter(d => d.track.id === track.id)
            return {delegators: on.length, capital: sum(on.map(d => d.balance)), votes: sum(on.map(d => d.votes)), track}
        })
    const maxTrackVotes = String(trackTotals.reduce((m, t) => (BigInt(t.votes) > m ? BigInt(t.votes) : m), 0n))
    return {delegators: most.size, tracks: trackTotals.length, delegated: sum([...most.values()]), maxTrackVotes, trackTotals}
}

/**
 * Every root field the account page and its tabs read, answered for the
 * account given. Lists are what the open tab shows, counts default to their
 * length and counts.* raises them past one page. Aliased queries on one root
 * field are told apart by their where clause.
 */
export function accountPage({
    account = subject(),
    // the runtime of the newest indexed block, a revive one from 10200 on
    specVersion = block(HEAD).specVersion,
    // the first block of the participation window
    windowBlock = 0,
    validator = null,
    offences = [],
    steps = [],
    registrar = null,
    prime = false,
    minerDays = [],
    minerWindow = [],
    mined = [],
    accountDays = [],
    priorDay = null,
    curated = 0,
    childCurated = 0,
    transfers = [],
    extrinsics = [],
    timeline = [],
    seatEvents = [],
    verdicts = [],
    entries = [],
    subs = [],
    delegationsIn = [],
    proxiesOut = [],
    proxiesIn = [],
    multisigOps = [],
    multisigCalls = [],
    memberships = [],
    votes = [],
    voteActions = [],
    delegatedVotes = [],
    delegatedVotesOut = [],
    delegatedVoteActions = [],
    referenda = null,
    delegationActions = [],
    govDeposits = [],
    proposed = [],
    payouts = [],
    bountyDeposits = [],
    childBountyDeposits = [],
    deploys = 0,
    tokens = 0,
    tokenTransfers = [],
    holdings = [],
    notHeld = [],
    approvals = [],
    approvalEvents = [],
    labelTokens = [],
    labelNfts = [],
    contracts = [],
    pure = null,
    refs = [],
    counterparties = counterpartyPage([]),
    counts = {},
}) {
    const self = account.id
    const side = where => (where.from ? 'from' : 'to')
    const sent = where => transfers.filter(t => t[side(where)].id === self)
    const onTrack = id => delegationsIn.filter(d => d.track.id === id)
    const perTrack = id => counts.tracks?.[id] ?? onTrack(id).length
    const allIn = counts.tracks ? Object.values(counts.tracks).reduce((a, b) => a + b, 0) : delegationsIn.length
    // the index keeps rows for tokens the account doesn't hold, only a query asking for a balance above zero leaves them out
    const delegationsSide = where => delegationActions.filter(a => (where.who ? a.who : a.target).id === self)
    const standing = votes.filter(v => !v.removed)
    // a type filter names the kind, and a standard vote's side too
    const ofType = where => votes.filter(v => v.kind === where.kind_eq && (where.aye_eq == null || v.aye === where.aye_eq))
    // an operation stands on the multisig side or the signatory side of the subject,
    // and a signatory's counts narrow the multisig side to its approvals or openings
    const msigSide = where =>
        multisigOps.filter(
            o =>
                (where.multisig ? o.multisig.id === self : o.signatories.includes(self)) &&
                (where.approvals_containsAny == null || o.approvals.includes(where.approvals_containsAny[0])) &&
                (where.depositor == null || o.depositor.id === where.depositor.id_eq)
        )
    const asMultisig = multisigOps.filter(o => o.multisig.id === self)
    const holderRows = where => (where.balance_gt === 0 ? holdings : [...holdings, ...notHeld])
    const matchingTokenTransfers = where => tokenTransfers.filter(t => matchTokenTransfer(t, where))
    // the page, the rings and their counts differ only in which way the where clause looks
    const pairWay = where => (where.countIn_gt != null ? 'ins' : where.countOut_gt != null ? 'outs' : 'rows')
    const pairCount = {rows: 'pairs', ins: 'pairsIn', outs: 'pairsOut'}
    const pairs = ({where}) => counterparties[pairWay(where)]
    const pairsConnection = ({where}) => count(counts[pairCount[pairWay(where)]] ?? counterparties[pairWay(where)].length)
    const voteTotals = {
        ownVotes: sum(standing.map(v => v.votes)),
        receivedVotes: sum(delegatedVotes.map(d => d.votes)),
        delegatedVotes: sum(delegatedVotesOut.filter(d => !d.removed).map(d => d.votes)),
        directReferenda: standing.length,
        delegatedReferenda: delegatedVotesOut.filter(d => !d.removed).length,
    }
    const volumes = {transferInVolume: counterparties.volumeIn, transferOutVolume: counterparties.volumeOut}
    const mining = {
        minedBlocks: counts.mined ?? minerDays.reduce((n, d) => n + d.blocks, 0),
        minedRewards: sum(minerDays.map(d => d.rewards)),
        minedFees: sum(minerDays.map(d => d.fees ?? '0')),
    }
    const paid = pick => sum(payouts.filter(pick).map(p => p.amount))
    const received = {
        spendsReceived: paid(p => p.source === 'Spend'),
        bountiesReceived: paid(p => p.source === 'Bounty' && p.role === 'Beneficiary'),
        childBountiesReceived: paid(p => p.source === 'ChildBounty' && p.role === 'Beneficiary'),
        curatorFeesReceived: paid(p => p.role === 'Curator'),
    }
    return {
        accountById: {...volumes, ...mining, ...received, ...voteTotals, ...account},
        validators: validator ? [validator] : [],
        validatorOffences: paged(offences),
        // the two windowed counts take counts.Offline and counts.Equivocation when set
        validatorOffencesConnection: ({where}) => count(where.kind_eq ? (counts[where.kind_eq] ?? offences.filter(o => o.kind === where.kind_eq).length) : offences.length),
        validatorSteps: paged(steps),
        validatorStepsConnection: count(counts.validatorSteps ?? steps.length),
        registrars: ({where}) =>
            where?.account ? REGISTRARS.filter(r => r.index === registrar) : where?.retiredAt_isNull === false ? REGISTRARS.filter(r => r.retiredAt != null) : REGISTRARS,
        primeStates: prime ? [{id: 'prime'}] : [],
        // the subject's own day rows, or the window over every miner that ranks it
        minerDayStats: ({where}) => (where.account ? minerDays : minerWindow),
        // the window query and the close before it differ only in day_lt
        accountDays: ({where}) => (where.day_lt != null ? (priorDay ? [priorDay] : []) : accountDays),
        accountDaysConnection: count(counts.accountDays ?? accountDays.length + (priorDay ? 1 : 0)),
        blocks: args => (args.where?.author ? mined : args.where?.height_eq != null ? [{height: account.lastActiveBlock, timestamp: at(account.lastActiveBlock)}] : args.where?.timestamp_gte != null ? [{height: windowBlock}] : headUnder(specVersion).blocks(args)),
        bountiesConnection: count(curated),
        childBountiesConnection: count(childCurated),
        transfersConnection: ({where}) => count(where.OR ? (counts.transfers ?? transfers.length) : (counts[side(where)] ?? sent(where).length)),
        transfers: ({where}) => (where.OR ? transfers : sent(where)),
        extrinsicsConnection: count(counts.extrinsics ?? extrinsics.length),
        extrinsics,
        // the seat query filters on event kinds, the identity timeline on its subject
        eventsConnection: ({where}) => count(where.method_in ? (counts.seat ?? seatEvents.length) : (counts.timeline ?? timeline.length)),
        events: ({where}) => (where.method_eq === 'PureCreated' ? (pure ? [pure] : []) : where.method_in ? seatEvents : timeline),
        judgements: verdicts,
        eventById: ({id}) => ({extrinsic: seatEvents.find(e => e.id === id)?.extrinsic ?? null}),
        // the pending count narrows the seat's entries to FeePaid
        identityJudgementsConnection: ({where}) => count(where.AND ? (counts.pending ?? entries.filter(e => e.kind === 'FeePaid').length) : (counts.current ?? entries.length)),
        identityJudgements: paged(entries),
        accountsConnection: count(counts.subs ?? subs.length),
        accounts: ({where}) => (where?.id_in ? refs : subs),
        delegationsConnection: ({where}) => count(where.track ? perTrack(where.track.id_eq) : allIn),
        delegations: ({where}) => (where.track ? onTrack(where.track.id_eq) : delegationsIn),
        tracks: TRACKS,
        proxyRelationsConnection: ({where}) => count((where.delegator ? proxiesOut : proxiesIn).length),
        proxyRelations: args => (args.where.delegator ? proxiesOut : paged(proxiesIn)(args)),
        multisigOpsConnection: ({where}) => count(msigSide(where).length),
        multisigOps: args => (args.where.status_in ? multisigOps.filter(o => o.depositor.id === self && OPEN.includes(o.status)) : paged(msigSide(args.where))(args)),
        multisigById: asMultisig[0]
            ? {threshold: asMultisig[0].threshold, signatories: asMultisig[0].signatories, pending: asMultisig.filter(o => OPEN.includes(o.status)).length, operations: asMultisig.length}
            : null,
        calls: ({where}) => multisigCalls.filter(c => c.id.startsWith(where.id_startsWith)),
        callsConnection: ({where}) => count(multisigCalls.filter(c => c.id.startsWith(where.id_startsWith)).length),
        multisigsConnection: count(counts.memberships ?? memberships.length),
        multisigs: paged(memberships),
        // the vote record lists every referendum, one through the highest the account voted on unless set.
        // rows default to Ongoing, on a track picked by index
        referendums: ({where}) =>
            where?.deposits_some
                ? proposed
                : (referenda ?? Array.from({length: Math.max(-1, ...votes.map(v => v.referendum.index)) + 1}, (_, index) => ({index}))).map(r => ({...poll(r.index, 'Ongoing', null), track: TRACKS[r.index % TRACKS.length], ...r})),
        referendumDeposits: govDeposits,
        treasuryPayoutsConnection: ({where}) => count(payouts.filter(p => (where.source_eq ?? p.source) === p.source && (where.role_eq ?? p.role) === p.role).length),
        treasuryPayouts: args => paged(payouts.filter(p => (args.where.source_eq ?? p.source) === p.source))(args),
        bounties: bountyDeposits,
        childBounties: childBountyDeposits,
        votesConnection: ({where}) => count(where.removed_eq === false ? standing.filter(v => v.block >= (where.block_gte ?? 0)).length : where.kind_eq ? ofType(where).length : votes.length),
        delegatedVotes: ({where}) => (where.delegator ? delegatedVotesOut : delegatedVotes),
        delegatedVotesConnection: ({where}) => {
            const side = where.aye_eq == null ? delegatedVotesOut : delegatedVotesOut.filter(d => d.aye === where.aye_eq)
            return count((where.removed_eq === false ? side.filter(d => !d.removed && d.block >= (where.block_gte ?? 0)) : side).length)
        },
        // the referenda open on a track while a delegation lasted come from counts.open(where)
        referendumsConnection: ({where}) =>
            count(where?.deposits_some ? proposed.length : where?.track ? (counts.open?.(where) ?? 0) : (counts.referenda ?? new Set(votes.map(v => v.referendum.index)).size)),
        delegateById: delegationsIn.length > 0 ? delegate(delegationsIn) : null,
        votes: args => (args.where?.removed_eq === false ? standing : paged(votes)(args)),
        delegatedVoteActionsConnection: count(delegatedVoteActions.length),
        delegatedVoteActions: paged(delegatedVoteActions),
        votingActionsConnection: count(counts.voteActions ?? voteActions.length),
        votingActions: pagedActions(voteActions),
        delegationActionsConnection: ({where}) => count(delegationsSide(where).length),
        delegationActions: args => pagedActions(delegationsSide(args.where))(args),
        evmTransactionsConnection: count(deploys),
        tokensConnection: count(tokens),
        tokenTransfersConnection: ({where}) => count(where?.OR ? (counts.tokenTransfers ?? matchingTokenTransfers(where).length) : matchingTokenTransfers(where).length),
        tokenTransfers: args => paged(matchingTokenTransfers(args.where))(args),
        tokenHoldersConnection: ({where}) => count(counts.holdings ?? holderRows(where).length),
        tokenHolders: ({where}) => holderRows(where),
        tokenApprovals: args => paged(approvals.filter(r => matchTokenApproval(r, args.where)))(args),
        tokenApprovalsConnection: ({where}) => count(approvals.filter(r => matchTokenApproval(r, where)).length),
        tokenApprovalEvents: args => paged(approvalEvents.filter(r => matchTokenApprovalEvent(r, args.where)))(args),
        tokenApprovalEventsConnection: ({where}) => count(approvalEvents.filter(r => matchTokenApprovalEvent(r, where)).length),
        tokens: ({where}) => (where?.id_in ? labelTokens.filter(t => where.id_in.includes(t.id.toLowerCase())) : []),
        nftCollections: ({where}) => (where?.id_in ? labelNfts.filter(n => where.id_in.includes(n.id.toLowerCase())) : []),
        evmAddresses: ({where}) =>
            where?.isContract_eq
                ? (where.id_in ?? []).filter(id => contracts.map(c => c.toLowerCase()).includes(id.toLowerCase())).map(id => ({id}))
                : [],
        transferPairs: pairs,
        transferPairsConnection: pairsConnection,
        tokenTransferPairs: pairs,
        tokenTransferPairsConnection: pairsConnection,
        tokenHolderById: volumes,
    }
}
