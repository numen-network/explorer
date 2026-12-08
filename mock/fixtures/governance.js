import {at, chainInfo, GENESIS_HASH, hashOf, HEAD, issuance, numn, ownVotes, paged, pagedActions, PEOPLE, person, squidId, SUBMISSION_DEPOSIT, weigh} from '../fixtures.js'

const heightOf = id => Number(id.split('-')[0])
const indexOf = id => Number(id.split('-').at(-1))
const newestFirst = (a, b) => heightOf(b.id) - heightOf(a.id) || indexOf(b.id) - indexOf(a.id)
const descending = key => (a, b) => (key(b) > key(a) ? 1 : key(b) < key(a) ? -1 : 0)

export const CHAIN = (({name, head, finalizedHead, ...rest}) => ({chain: name, genesis: GENESIS_HASH, ...rest}))(chainInfo)

const KNOWN = new Map(PEOPLE.map(p => [p.id, p]))

// an account with no identity whose id never repeats another one, for lists longer than PEOPLE
export const anon = n => ({id: '0x' + ('b' + n.toString(16).padStart(7, '0')).repeat(8)})

// an account lookup by id answers with the identity a person carries, any other account comes back bare
export const accounts = ({where}) => (where?.id_in ?? []).map(id => KNOWN.get(id) ?? {id})

const jsonContains = (val, pat) =>
    pat !== null && typeof pat === 'object'
        ? val !== null && typeof val === 'object' && Object.entries(pat).every(([k, p]) => jsonContains(val[k], p))
        : val === pat

// the facets a governance list filters on, kind and status sit on the row and track on its referendum,
// a spend state also reads the spend's bounds
const FACETS = {
    id_in: (row, v) => v.includes(row.id),
    index_in: (row, v) => v.includes(row.index),
    pallet_eq: (row, v) => row.pallet === v,
    method_eq: (row, v) => row.method === v,
    method_in: (row, v) => v.includes(row.method),
    args_jsonContains: (row, v) => jsonContains(row.args, v),
    origin: (row, v) => row.origin?.id === v.id_eq,
    block: (row, v) =>
        (v.height_eq == null || row.block?.height === v.height_eq) &&
        (v.height_gte == null || row.block?.height >= v.height_gte) &&
        (v.height_lte == null || row.block?.height <= v.height_lte),
    blockHeight_eq: (row, v) => (row.blockHeight ?? row.block?.height) === v,
    blockHeight_gte: (row, v) => (row.blockHeight ?? row.block?.height) >= v,
    blockHeight_lte: (row, v) => (row.blockHeight ?? row.block?.height) <= v,
    kind_eq: (row, v) => row.kind === v,
    success_eq: (row, v) => row.success === v,
    status_eq: (row, v) => row.status === v,
    status_in: (row, v) => v.includes(row.status),
    callPallet_eq: (row, v) => row.callPallet === v,
    callPallet_in: (row, v) => v.includes(row.callPallet),
    result_jsonContains: (row, v) => jsonContains(row.result, v),
    hash_containsInsensitive: (row, v) => row.hash.toLowerCase().includes(v.toLowerCase()),
    confirmingSince_isNull: (row, v) => (row.confirmingSince == null) === v,
    decidingSince_isNull: (row, v) => (row.decidingSince == null) === v,
    inQueue_eq: (row, v) => row.inQueue === v,
    deposits_some: (row, v) => (row.deposits ?? []).some(d => d.kind === v.kind_eq),
    deposits_none: (row, v) => !(row.deposits ?? []).some(d => d.kind === v.kind_eq),
    enactmentStatus_isNull: (row, v) => (row.enactmentStatus == null) === v,
    enactmentStatus_eq: (row, v) => row.enactmentStatus === v,
    enactmentStatus_not_eq: (row, v) => row.enactmentStatus != null && row.enactmentStatus !== v,
    enactmentResult_jsonContains: (row, v) => row.enactmentResult?.__kind === v.__kind,
    proposalAmount_isNull: (row, v) => (row.proposalAmount == null) === v,
    proposalBountyIndex_isNull: (row, v) => (row.proposalBountyIndex == null) === v,
    track: (row, v) => row.track?.id === v.id_eq,
    validFrom_gt: (row, v) => row.validFrom != null && row.validFrom > v,
    validFrom_lte: (row, v) => row.validFrom != null && row.validFrom <= v,
    expireAt_gt: (row, v) => row.expireAt != null && row.expireAt > v,
    expireAt_lte: (row, v) => row.expireAt != null && row.expireAt <= v,
    paidAt_isNull: (row, v) => (row.paidAt == null) === v,
    submittedAt_lte: (row, v) => row.submittedAt <= v,
    endedAt_isNull: (row, v) => (row.endedAt == null) === v,
    endedAt_gte: (row, v) => row.endedAt != null && row.endedAt >= v,
    block_gte: (row, v) => row.block >= v,
    removed_eq: (row, v) => row.removed === v,
    voter: (row, v) => (v.id_in ? v.id_in.includes(row.voter?.id) : row.voter?.id === v.id_eq),
    target: (row, v) => (v.id_in ? v.id_in.includes(row.target?.id) : row.target?.id === v.id_eq),
    referendum: (row, v) => row.referendum?.track?.id === v.track.id_eq,
    AND: (row, v) => v.every(w => matches(row, w)),
}
const matches = (row, where = {}) => {
    const {OR, ...conj} = where
    const rest = Object.entries(conj)
    const andOk = rest.every(([field, v]) => FACETS[field]?.(row, v) ?? true)
    return OR ? (rest.length > 0 && andOk) || OR.some(w => matches(row, w)) : andOk
}

// a list field answering each query with the page of rows its filters pick
export const listed = rows => args => paged(rows.filter(row => matches(row, args.where)))(args)

// a connection field counting the rows each query's filters pick
export const counted = rows => ({where}) => ({totalCount: rows.filter(row => matches(row, where)).length})

const TOPICS = [
    'Audit the PoScan verifier and publish the report',
    'Port the wallet to iOS and Android',
    'Translate the docs into Spanish and Portuguese',
    'Run a public testnet faucet for a year',
    'Fuzz the spectral3d mesh parser',
    'Build a block explorer API with rate limits',
    'Write a hardware wallet integration',
]

// the Treasury event a spend raised last, Removed once Approvals drops a spend_local
const SPEND_KIND = {
    SpendApproved: 'spend_local',
    Awarded: 'spend_local',
    Removed: 'spend_local',
    AssetSpendApproved: 'spend',
    Paid: 'spend',
    AssetSpendVoided: 'spend',
    PaymentFailed: 'spend',
    SpendProcessed: 'spend',
}
export const SPEND_STATUSES = Object.keys(SPEND_KIND)
const SPENDER_TRACKS = ['30', '31', '32']

// the indexer keys a spend_local by its proposal index and a spend by its own index
export const spend = (n, status, traits = {}) => ({
    id: `${SPEND_KIND[status] === 'spend_local' ? 'local' : 'spend'}-${n}`,
    kind: SPEND_KIND[status],
    status,
    amount: numn(1000 + ((n * 7919) % 90_000)),
    block: HEAD - 600 - n * 1440,
    ...(SPEND_KIND[status] === 'spend' ? {validFrom: HEAD - 600 - n * 1440, expireAt: HEAD - 600 - n * 1440 + 30 * 8640} : {}),
    paidAt: status === 'Paid' || status === 'Awarded' ? HEAD - 300 - n * 1440 : null,
    beneficiary: person(n),
    referendum: {index: 100 + n, title: TOPICS[n % TOPICS.length], status: 'Approved', submitter: person(n + 1), track: {id: SPENDER_TRACKS[n % 3]}},
    ...traits,
})

export const spendEvent = (height, indexInBlock, method, args, opts = {}) => ({
    id: squidId(height, indexInBlock),
    indexInBlock,
    pallet: 'Treasury',
    method,
    args,
    block: {height, timestamp: opts.iso ?? at(height)},
    extrinsic: opts.extrinsic ?? null,
    call: opts.origin ? {origin: opts.origin} : null,
})

export const spendRemovalCall = (height, indexInBlock, proposalId, opts = {}) => ({
    id: `${squidId(height, indexInBlock)}-0`,
    pallet: 'Treasury',
    method: 'remove_approval',
    success: opts.success ?? true,
    args: {proposalId},
    block: {height, timestamp: opts.iso ?? at(height)},
    extrinsic: {id: squidId(height, indexInBlock)},
    origin: opts.origin ?? person(1),
})

function defaultSpendTrail(s, isoOf) {
    const idx = Number(s.id.split('-')[1])
    if (s.kind === 'spend_local') {
        const evs = [spendEvent(s.block, 0, 'SpendApproved', {proposalIndex: idx, amount: s.amount, beneficiary: s.beneficiary.id}, {iso: isoOf(s.block)})]
        if (s.status === 'Awarded' && s.paidAt != null) {
            evs.push(spendEvent(s.paidAt, 1, 'Awarded', {proposalIndex: idx, award: s.amount, account: s.beneficiary.id}, {iso: isoOf(s.paidAt)}))
        }
        const cls = s.status === 'Removed' ? [spendRemovalCall(s.block + 150, 1, idx, {iso: isoOf(s.block + 150)})] : []
        return {events: evs, calls: cls}
    }
    const evs = [
        spendEvent(s.block, 0, 'AssetSpendApproved', {index: idx, amount: s.amount, beneficiary: s.beneficiary.id, validFrom: s.validFrom, expireAt: s.expireAt}, {iso: isoOf(s.block)}),
    ]
    const signedAt = h => ({extrinsic: {id: squidId(h, 1)}, origin: person(idx + 2), iso: isoOf(h)})
    if ((s.status === 'Paid' || s.status === 'SpendProcessed') && s.paidAt != null) {
        evs.push(spendEvent(s.paidAt, 3, 'Paid', {index: idx}, signedAt(s.paidAt)))
    }
    if (s.status === 'PaymentFailed') {
        evs.push(spendEvent(s.block + 200, 2, 'PaymentFailed', {index: idx}, signedAt(s.block + 200)))
    }
    if (s.status === 'SpendProcessed') {
        const processedAt = (s.paidAt ?? s.expireAt ?? s.block) + 100
        evs.push(spendEvent(processedAt, 2, 'SpendProcessed', {index: idx}, signedAt(processedAt)))
    }
    if (s.status === 'AssetSpendVoided') {
        const voidedAt = s.block + 150
        evs.push(spendEvent(voidedAt, 2, 'AssetSpendVoided', {index: idx}, {extrinsic: {id: squidId(voidedAt, 1)}, origin: person(1), iso: isoOf(voidedAt)}))
    }
    return {events: evs, calls: []}
}

// events, removal calls, and block timestamps behind a list of treasury spends
export function spendDetailsData(rows, opts = {}) {
    const isoOf = opts.isoOf ?? at
    const height = opts.height ?? HEAD
    const built = rows.map(s => defaultSpendTrail(s, isoOf))
    const allEvents = (opts.events ?? built.flatMap(b => b.events)).slice().sort((a, b) => b.block.height - a.block.height || b.indexInBlock - a.indexInBlock)
    const allCalls = (opts.calls ?? built.flatMap(b => b.calls)).slice().sort((a, b) => b.block.height - a.block.height || (a.id < b.id ? 1 : -1))
    return {
        events: listed(allEvents),
        calls: listed(allCalls),
        blocks: ({where} = {}) => {
            if (where?.timestamp_in != null) return []
            if (where?.height_in != null) return where.height_in.map(h => ({height: h, timestamp: isoOf(h)}))
            return where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height, timestamp: new Date().toISOString(), specVersion: 10000}]
        },
    }
}

// one spend in each state the explorer reads at HEAD, in the order it lists them
export const spendsInEveryState = () => [
    spend(0, 'SpendApproved'),
    spend(1, 'AssetSpendApproved', {validFrom: HEAD + 1_000}),
    spend(2, 'AssetSpendApproved'),
    spend(3, 'AssetSpendApproved', {expireAt: HEAD}),
    spend(4, 'Paid'),
    spend(5, 'PaymentFailed'),
    spend(6, 'AssetSpendVoided'),
]

// [index, status] pairs approved in one block, newest approval first like the whole list, each amount its place among the block's approvals so the order shows on screen
export const spendsInOneBlock = (height, approvals) => approvals.map(([n, status], i) => spend(n, status, {block: height, amount: numn(approvals.length - i)}))

export const linear = (length, floor, ceil) => ({__kind: 'LinearDecreasing', length, floor, ceil})
export const reciprocal = (factor, xOffset, yOffset) => ({__kind: 'Reciprocal', factor, xOffset, yOffset})
export const stepped = (begin, end, step, period) => ({__kind: 'SteppedDecreasing', begin, end, step, period})

export const track = (id, name, traits = {}) => ({
    id,
    name,
    maxDeciding: 10,
    maxSpend: null,
    decisionDeposit: numn(1000),
    preparePeriod: 720,
    decisionPeriod: 241_920,
    confirmPeriod: 8640,
    minEnactmentPeriod: 60,
    minApproval: linear(1e9, 5e8, 1e9),
    minSupport: linear(1e9, 0, 5e8),
    ...traits,
})

const DAY = 8640

const OPENED = ['BountyProposed', 'BountyApproved', 'BountyBecameActive']
const HIRED = [...OPENED, 'CuratorProposed', 'CuratorAccepted']

// the events that walk a bounty to each status, approve_bounty_with_curator
// raises the approval and the curator proposal in one go
const BOUNTY_STEPS = {
    Proposed: ['BountyProposed'],
    Approved: ['BountyProposed', 'BountyApproved'],
    ApprovedWithCurator: ['BountyProposed', 'BountyApproved', 'CuratorProposed'],
    Funded: OPENED,
    CuratorProposed: [...OPENED, 'CuratorProposed'],
    Active: [...HIRED, 'BountyExtended'],
    PendingPayout: [...HIRED, 'BountyAwarded'],
    BountyClaimed: [...HIRED, 'BountyAwarded', 'BountyClaimed'],
    BountyRejected: ['BountyProposed', 'BountyRejected'],
    BountyCanceled: [...HIRED, 'CuratorUnassigned', 'BountyCanceled'],
}
export const BOUNTY_STATUSES = Object.keys(BOUNTY_STEPS)

const CURATED = new Set(['ApprovedWithCurator', 'CuratorProposed', 'Active', 'PendingPayout', 'BountyClaimed'])
const AWARDED = new Set(['PendingPayout', 'BountyClaimed'])
// the bounty events an account signs for, the rest come from a referendum or the spend period
const SIGNED_BOUNTY = new Set(['BountyProposed', 'CuratorAccepted', 'BountyAwarded', 'BountyClaimed', 'BountyExtended', 'CuratorUnassigned'])
const VOTED_ON = {Proposed: 'Ongoing', BountyRejected: 'Rejected'}

export function bounty(index, status, traits = {}) {
    const created = HEAD - 120_000 - index * 2_000
    const names = BOUNTY_STEPS[status]
    const timeline = names.map((name, k) => {
        const block = created + (name === 'CuratorProposed' && names[k - 1] === 'BountyApproved' ? k - 1 : k) * 1.5 * DAY
        return {event: squidId(block, 2 + k), name: `Bounties.${name}`, block, timestamp: at(block)}
    })
    const value = numn(20_000 + index * 2_500)
    const fee = CURATED.has(status) ? numn(400 + index * 50) : '0'
    return {
        id: String(index),
        index,
        value,
        fee,
        description: TOPICS[index % TOPICS.length],
        status,
        unlockAt: status === 'PendingPayout' ? HEAD + 3 * DAY : null,
        updateDue: status === 'Active' ? HEAD + 30 * DAY : null,
        payout: status === 'BountyClaimed' ? (BigInt(value) - BigInt(fee)).toString() : null,
        createdAt: created,
        updatedAt: timeline.at(-1).block,
        timeline,
        proposer: person(index),
        curator: CURATED.has(status) ? person(index + 3) : null,
        beneficiary: AWARDED.has(status) ? person(index + 5) : null,
        referendum: {index: 200 + index, status: VOTED_ON[status] ?? 'Approved', track: {id: SPENDER_TRACKS[index % 3]}},
        ...traits,
    }
}

// the events a bounty timeline names, a signed step carries its extrinsic
export const bountyEvents = b =>
    b.timeline.map((s, k) => ({
        id: s.event,
        indexInBlock: indexOf(s.event),
        args: null,
        extrinsic: SIGNED_BOUNTY.has(s.name.split('.')[1]) ? {id: squidId(s.block, 1 + k)} : null,
    }))

export const CHILD_STATUSES = ['Added', 'CuratorProposed', 'Active', 'PendingPayout', 'Claimed', 'Canceled']
const CHILD_CURATED = new Set(['CuratorProposed', 'Active', 'PendingPayout', 'Claimed'])

export function childBounty(parent, childIndex, status, traits = {}) {
    const value = numn(1_000 + childIndex * 750)
    const fee = CHILD_CURATED.has(status) ? numn(50 + childIndex * 5) : '0'
    return {
        id: `${parent}-${childIndex}`,
        childIndex,
        value,
        fee,
        description: `Milestone ${childIndex + 1} of the parent bounty`,
        status,
        payout: status === 'Claimed' ? (BigInt(value) - BigInt(fee)).toString() : null,
        updatedAt: HEAD - 5_000 - childIndex * 700,
        curator: CHILD_CURATED.has(status) ? person(childIndex + 2) : null,
        beneficiary: status === 'PendingPayout' || status === 'Claimed' ? person(childIndex + 6) : null,
        ...traits,
    }
}

// the same shape mock/data.js gives a referendum step
export const step = (name, block, index) => ({name, block, event: `${String(block).padStart(10, '0')}-00000-${String(index).padStart(6, '0')}`, timestamp: at(block)})

// tally rows are [block, ayes, nays, support] in whole NUMN, the way mock/data.js writes a history
export const snapshots = history =>
    history.map(([block, ayes, nays, support]) => ({
        block,
        ayes: numn(ayes),
        nays: numn(nays),
        support: numn(support),
        totalIssuance: issuance.issuanceTotal,
        inactiveIssuance: issuance.issuanceInactive,
    }))

const SIGNED_STEP = new Set(['Submitted', 'DecisionDepositPlaced', 'SubmissionDepositRefunded', 'DecisionDepositRefunded', 'Killed'])
const TALLIED = new Set(['Confirmed', 'Rejected', 'TimedOut', 'Cancelled', 'Killed'])

const tallyAt = (r, block) => {
    const s = r.snapshots.filter(x => x.block <= block).at(-1)
    return {ayes: s?.ayes ?? '0', nays: s?.nays ?? '0', support: s?.support ?? '0'}
}

// a kill slashes the submission deposit first and the decision deposit after it
function stepArgs(r, method, s, slash) {
    const index = r.index
    const proposal = {__kind: 'Lookup', hash: r.proposalHash, len: 41}
    const decider = r.deposits?.find(d => d.kind === 'Decision')?.who.id ?? person(index + 1).id
    switch (method) {
        case 'Submitted':
            return {index, track: Number(r.track.id), proposal}
        case 'DecisionStarted':
            return {index, track: Number(r.track.id), proposal, tally: tallyAt(r, s.block)}
        case 'DecisionDepositPlaced':
        case 'DecisionDepositRefunded':
            return {index, who: decider, amount: r.trackParams.decisionDeposit}
        case 'SubmissionDepositRefunded':
            return {index, who: r.submitter.id, amount: SUBMISSION_DEPOSIT}
        case 'DepositSlashed':
            return slash === 0 ? {who: r.submitter.id, amount: SUBMISSION_DEPOSIT} : {who: decider, amount: r.trackParams.decisionDeposit}
        case 'Dispatched':
            return {task: [s.block, 0], id: hashOf('task', index), result: {__kind: 'Ok'}}
        default:
            return TALLIED.has(method) ? {index, tally: tallyAt(r, s.block)} : {index}
    }
}

// the prime signs kills and depositors sign the calls that move their deposits
const PRIME = person(1).id
const originOf = (r, s) => {
    const method = s.name.split('.')[1]
    const id = method === 'Killed' ? PRIME : method === 'Submitted' ? r.submitter?.id : stepArgs(r, method, s, 0).who
    return id ? {id} : null
}

// the events a referendum timeline names, with what each carried. a decision
// that starts inside place_decision_deposit shares that extrinsic, and so do
// the slashes of the kill a prime signs
export function stepEvents(r) {
    const placed = new Map(r.timeline.filter(s => s.name === 'Referenda.DecisionDepositPlaced').map(s => [s.block, s]))
    const killed = new Map(r.timeline.filter(s => s.name === 'Referenda.Killed').map(s => [s.block, s]))
    let slashes = 0
    return r.timeline.map(s => {
        const method = s.name.split('.')[1]
        const host = method === 'DecisionStarted' ? placed.get(s.block) : method === 'DepositSlashed' ? killed.get(s.block) : SIGNED_STEP.has(method) ? s : undefined
        return {
            id: s.event,
            indexInBlock: indexOf(s.event),
            args: stepArgs(r, method, s, method === 'DepositSlashed' ? slashes++ : 0),
            extrinsic: host ? {id: squidId(host.block, 1 + r.timeline.indexOf(host))} : null,
            call: host ? {origin: originOf(r, host)} : null,
        }
    })
}

// a cleared row carries no text, a set row whose preimage is missing carries none either
export const metadataAction = (block, index, method, text = {}) => ({
    id: squidId(block, index),
    method,
    hash: text.hash ?? hashOf('preimage', block),
    title: text.title ?? null,
    description: text.description ?? null,
    block,
    timestamp: at(block),
})

export const metadataEvents = actions => actions.map(a => ({id: a.id, indexInBlock: indexOf(a.id), args: {hash: a.hash}, extrinsic: {id: squidId(a.block, 1)}}))

// events looked up by id come back newest first, the way the query orders them
export const eventsById = (...lists) => {
    const byId = new Map(lists.flat().map(e => [e.id, e]))
    return ({where}) => (where?.id_in ?? []).flatMap(id => byId.get(id) ?? []).sort(newestFirst)
}

const BATCHES = new Set(['Utility.batch', 'Utility.batch_all', 'Utility.force_batch'])

// a call laid out the way the indexer walks it, preorder with an address per
// node, spends carrying what they pay and approvals the bounty they name
function walk({__kind: pallet, value: {__kind: method, ...args}}, address, nodes) {
    const node = {pallet, method, address, args}
    if (pallet === 'Treasury' && method === 'spend') Object.assign(node, {amount: args.amount, beneficiary: args.beneficiary, validFrom: args.validFrom ?? null})
    if (pallet === 'Treasury' && method === 'spend_local') Object.assign(node, {amount: args.amount, beneficiary: args.beneficiary.value, validFrom: null})
    if (pallet === 'Bounties' && method.startsWith('approve_bounty')) node.bounty = args.bountyId
    nodes.push(node)
    if (BATCHES.has(`${pallet}.${method}`)) args.calls.forEach((c, i) => walk(c, [...address, i], nodes))
    return nodes
}

// what the indexer derives from a proposal call, the total over its spends and
// the payee when every spend pays the same one
export function proposal(call) {
    const nodes = walk(call, [], [])
    const spends = nodes.filter(n => n.amount != null)
    const payees = new Set(spends.map(n => n.beneficiary))
    return {
        proposalPallet: nodes[0].pallet,
        proposalMethod: nodes[0].method,
        proposalCalls: nodes,
        proposalPayouts: spends.length,
        proposalAmount: spends.length > 0 ? spends.reduce((sum, n) => sum + BigInt(n.amount), 0n).toString() : null,
        proposalBeneficiary: payees.size === 1 ? spends[0].beneficiary : null,
        proposalBountyIndex: nodes.find(n => n.bounty != null)?.bounty ?? null,
    }
}

const NO_VOTE = {aye: null, conviction: null, balance: null, ayeAmount: null, nayAmount: null, abstainAmount: null}

const withVotes = v => ({...v, votes: ownVotes(v)})

export const standard = (voter, aye, conviction, balance) => withVotes({...NO_VOTE, kind: 'Standard', aye, conviction, balance, voter})
export const split = (voter, ayeAmount, nayAmount) => withVotes({...NO_VOTE, kind: 'Split', ayeAmount, nayAmount, voter})
export const splitAbstain = (voter, ayeAmount, nayAmount, abstainAmount) => withVotes({...NO_VOTE, kind: 'SplitAbstain', ayeAmount, nayAmount, abstainAmount, voter})

// a vote list asks for one kind of vote and, for a standard one, one side
const inList = where => v => (where?.kind_eq == null || v.kind === where.kind_eq) && (where?.aye_eq == null || v.aye === where.aye_eq)

// the amounts each kind's list is ordered by, biggest first, ties by id
const LEAD = {Standard: ['balance'], Split: ['ayeAmount', 'nayAmount'], SplitAbstain: ['abstainAmount', 'ayeAmount', 'nayAmount']}
const byLead = kind => (a, b) => {
    for (const f of LEAD[kind]) if (a[f] !== b[f]) return BigInt(b[f]) > BigInt(a[f]) ? 1 : -1
    return a.id < b.id ? -1 : 1
}

// the standing votes on a referendum, each list a page at a time in its own
// order, with the counts the tally card and the vote chips read
export function voteData(index, cast) {
    const votes = cast.map(v => ({id: `${index}-${v.voter.id}`, referendum: {index}, block: HEAD - 100, removed: false, ...v}))
    // the statistics read every list at once, in no order of their own
    const listOf = where => (where.kind_eq == null ? votes : votes.filter(inList(where)).sort(byLead(where.kind_eq)))
    return {
        votes: ({where, ...page}) => paged(listOf(where))(page),
        votesConnection: ({where}) => ({totalCount: votes.filter(inList(where)).length}),
    }
}

// one row per vote cast or removed on a referendum and per delegation change
// that moved its tally, a delegation row carrying the standing vote of its
// target. delegatedVotes is what the voter's casting record held as the block ended
export const votingAction = (referendum, block, index, method, vote, {delegator = null, delegatedVotes = '0'} = {}) => ({
    id: `${referendum}-${squidId(block, index)}`,
    method,
    ...vote,
    delegator,
    delegatedVotes,
    approvalPart: null,
    approvalWhole: null,
    supportPart: null,
    supportWhole: null,
    block,
    indexInBlock: index,
    timestamp: at(block),
})

const latestFirst = (a, b) => b.block - a.block || b.indexInBlock - a.indexInBlock

const approvalOf = s => {
    const ayes = BigInt(s?.ayes ?? 0)
    const cast = ayes + BigInt(s?.nays ?? 0)
    return cast > 0n ? [ayes, cast] : [0n, 1n]
}

// each row carries how far its own event moved the tally, the way the
// indexer writes it
export function withImpact(steps) {
    let before
    return steps
        .map(({row, after}) => {
            const [a1, n1] = approvalOf(after)
            const [a0, n0] = approvalOf(before)
            const moved = {
                ...row,
                approvalPart: String(a1 * n0 - a0 * n1),
                approvalWhole: String(n1 * n0),
                supportPart: String(BigInt(after.support) - BigInt(before?.support ?? 0)),
                supportWhole: String(BigInt(issuance.issuanceTotal) - BigInt(issuance.issuanceInactive)),
            }
            before = after
            return moved
        })
        .sort(latestFirst)
}

// the action list a page at a time, with the count it pages through
export const actionLog = rows => ({votingActions: pagedActions(rows), votingActionsConnection: {totalCount: rows.length}})

function voteLog(index, cast, delegated = []) {
    let t = {ayes: 0n, nays: 0n, support: 0n}
    const steps = cast
        .map((v, k) => ({v, row: votingAction(index, v.block, 20 + k, 'Voted', v)}))
        .sort((a, b) => a.row.block - b.row.block || a.row.indexInBlock - b.row.indexInBlock)
        .map(({v, row}) => ({row, after: (t = count(t, v, delegated))}))
    return {...voteData(index, cast), ...actionLog(withImpact(steps))}
}

// one Locked1x vote per tally move, so the vote lists, the action log and the
// curve steps all read back the history mock/data.js wrote
export function castFromSnapshots(r) {
    const cast = []
    let ayes = 0n
    let nays = 0n
    for (const s of r.snapshots) {
        for (const [aye, moved] of [[true, BigInt(s.ayes) - ayes], [false, BigInt(s.nays) - nays]]) {
            if (moved > 0n) cast.push({...standard(person(r.index + cast.length), aye, 'Locked1x', moved.toString()), block: s.block})
        }
        ayes = BigInt(s.ayes)
        nays = BigInt(s.nays)
    }
    return voteLog(r.index, cast)
}

// a split counts every part at a tenth, delegations only ride along a
// standard vote at their own conviction and an aye adds its capital to support
function count(t, v, delegated) {
    if (v.kind !== 'Standard') {
        const support = t.support + BigInt(v.ayeAmount) + BigInt(v.abstainAmount ?? 0)
        return {ayes: t.ayes + BigInt(v.ayeAmount) / 10n, nays: t.nays + BigInt(v.nayAmount) / 10n, support}
    }
    const mine = delegated.filter(d => d.target.id === v.voter.id)
    const votes = mine.reduce((n, d) => n + weigh(d.balance, d.conviction), weigh(v.balance, v.conviction))
    const capital = mine.reduce((n, d) => n + BigInt(d.balance), BigInt(v.balance))
    return v.aye ? {...t, ayes: t.ayes + votes, support: t.support + capital} : {...t, nays: t.nays + votes}
}

// a referendum whose tally and snapshots add up the votes cast on it and the
// delegations behind them block by block, next to the vote rows, counts and
// log those votes leave
export function castVotes(r, cast, delegated = []) {
    let t = {ayes: 0n, nays: 0n, support: 0n}
    const history = [...new Set(cast.map(v => v.block))]
        .sort((a, b) => a - b)
        .map(block => {
            for (const v of cast) if (v.block === block) t = count(t, v, delegated)
            return {block, ayes: String(t.ayes), nays: String(t.nays), support: String(t.support), totalIssuance: issuance.issuanceTotal, inactiveIssuance: issuance.issuanceInactive}
        })
    return {referendum: {...r, ayes: String(t.ayes), nays: String(t.nays), support: String(t.support), snapshots: history}, ...voteLog(r.index, cast, delegated), ...delegatedVoteData(r.index, cast, delegated)}
}

// the delegations a referendum counts, the ones whose target holds a standard vote on it
export const delegatedVoteData = (index, cast, delegated) => ({
    delegatedVotes: paged(
        delegated
            .filter(d => cast.some(v => v.kind === 'Standard' && v.voter.id === d.target.id))
            .map(d => ({id: `${index}-${d.who.id}`, referendum: {index}, voter: d.target, delegator: d.who, conviction: d.conviction, balance: d.balance, votes: String(weigh(d.balance, d.conviction)), removed: false, block: d.block}))
    ),
})

export const delegation = (who, target, conviction, balance, track) => ({id: `${who.id}-${track}`, conviction, balance, block: HEAD - 50_000, who, target})

// the delegations to a page's voters on one track, biggest first, total counts what one page could not hold
export const delegationData = (list, total = list.length) => ({
    delegations: [...list].sort(descending(d => BigInt(d.balance))),
    delegationsConnection: {totalCount: total},
})
