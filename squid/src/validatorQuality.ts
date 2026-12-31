import {toJSON} from '@subsquid/util-internal-json'
import type {Event as ChainEvent} from '@subsquid/substrate-processor'
import {In, IsNull, Not} from 'typeorm'
import type {BatchData} from './batch'
import {Event, Session, StallPrevote, Validator, ValidatorDay, ValidatorDuty} from './model'
import type {Ctx, Fields} from './processor'
import {storage} from './types'
import type {Block} from './types/support'
import type {GrandpaSetRecord, SessionSnapshot} from './types/v10400'

const v = storage.validator
const g = storage.grandpa

// A pending forced change can reuse the outgoing set's ID before taking over.
async function enactedSet(at: Block) {
    const [id, change] = await Promise.all([g.currentSetId.v100.get(at), g.pendingChange.v100.get(at)])
    const current = id ?? g.currentSetId.v100.getDefault(at)
    const pending = change != null
    const setId = pending && current > 0n ? current - 1n : current
    const window = pending ? await v.unsettledForcedSet.v10400.get(at) : undefined
    const record = window?.firstForcedSetId === current && window.supersededCount > 0
        ? (await v.supersededGrandpaSets.v10400.get(at, window.supersededCount - 1))?.record
        : await v.grandpaAuthoritySets.v10400.get(at, setId)
    if (!record) throw new Error(`missing enacted GRANDPA set ${setId} at block ${at.height}`)
    return {setId, pending, record}
}

function voteWeights(set: GrandpaSetRecord) {
    const weights = new Map<string, bigint>()
    for (const {owner, weight} of set.members) {
        if (owner != null) weights.set(owner, (weights.get(owner) ?? 0n) + weight)
    }
    return weights
}

async function sessionState(at: Block, session: Session, snapshot: SessionSnapshot) {
    const [set, enacted, desired, anchor, stalls] = await Promise.all([
        enactedSet(at),
        v.activeSetEnactedBlock.v10400.get(at),
        v.desiredValidators.v100.get(at),
        v.anchoredFinality.v10400.get(at),
        v.stalledSessions.v10400.get(at),
    ])
    const finality = anchor ?? v.anchoredFinality.v10400.getDefault(at)
    session.anchorBlock = finality.blockNumber
    session.anchorHash = finality.blockHash
    session.anchorSetId = finality.setId
    session.anchorRound = finality.round
    session.stalledSessions = stalls ?? v.stalledSessions.v10400.getDefault(at)
    session.grandpaSetId = set.setId
    session.totalVotingWeight = set.record.totalWeight
    session.totalPaidWeight = snapshot.totalPaidWeight
    session.totalEffectiveWeight = snapshot.totalEffectiveWeight
    session.snapshotStart = snapshot.startBlock
    session.isMigrationGrace = snapshot.isMigrationGrace
    session.finalityAdvanced = snapshot.finalityAdvanced
    session.anchorCount = snapshot.anchorCount
    const activated = enacted ?? v.activeSetEnactedBlock.v10400.getDefault(at)
    return {
        weights: voteWeights(set.record),
        exempt: set.pending || activated > snapshot.startBlock,
        desired: new Set(desired ?? v.desiredValidators.v100.getDefault(at)),
    }
}

async function readDuties(batch: BatchData, at: Block, session: Session, settledAt: Date | null) {
    const snapshot = await v.currentSessionSnapshot.v10400.get(at)
    if (snapshot == null || snapshot.sessionIndex !== session.index) throw new Error(`missing session ${session.index} snapshot at block ${at.height}`)
    const ids = session.validators
    const proofs = (slot: number) => v.stateProofs.v10400.getMany(at, ids.map(who => [session.index, [slot, who]]))
    const [state, seats, bonds, votes, first, second] = await Promise.all([
        sessionState(at, session, snapshot),
        v.sessionValidators.v10400.getMany(at, ids),
        v.validatorBonds.v10400.getMany(at, ids),
        v.votedThisSession.v10400.getMany(at, ids),
        proofs(0),
        proofs(1),
    ])
    let assessed = 0
    let passed = 0
    const paidWeights = new Map<string, bigint>()
    for (const [i, who] of ids.entries()) {
        const seat = seats[i]
        if (seat) paidWeights.set(who, seat.paidWeight)
        const active = seat != null && state.desired.has(who) && bonds[i]?.status.__kind === 'Active'
        const voteExempt = state.exempt || !state.weights.has(who)
        // VotedThisSession stores the unit value, decoded as null. Only undefined is absent.
        const voted = votes[i] !== undefined
        const ok = (voteExempt || voted) && first[i]?.challenged === false && second[i]?.challenged === false
        const qualified = settledAt && active && !snapshot.isMigrationGrace ? ok : null
        if (qualified != null) assessed++
        if (qualified) passed++
        batch.validatorDuties.push(new ValidatorDuty({
            id: `${session.index}-${who}`,
            session,
            validator: new Validator({id: who}),
            grandpaId: seat?.grandpaId ?? null,
            votingWeight: state.weights.get(who) ?? null,
            effectiveWeight: seat?.effectiveWeight ?? null,
            paidWeight: seat?.paidWeight ?? null,
            voted, voteExempt, qualified, settledAt,
            proof1: first[i] ? toJSON(first[i]) : null,
            proof2: second[i] ? toJSON(second[i]) : null,
        }))
    }
    if (settledAt && !snapshot.isMigrationGrace) {
        session.assessedCount = assessed
        session.qualifiedCount = passed
    }
    return {votes: state.weights, paidWeights}
}

/** Read the state before rotation clears votes and replaces the sitting set. */
export async function closeQuality(batch: BatchData, parent: Block, session: Session, settledAt: Date) {
    await readDuties(batch, parent, session, settledAt)
}

/** Keep the sortable validator weights in sync with the indexed head, including departing owners. */
export async function currentQuality(ctx: Ctx, batch: BatchData, at: Block, session: Session) {
    const {votes, paidWeights} = await readDuties(batch, at, session, null)
    const stored = await ctx.store.find(Validator, {where: [
        {active: true}, {votingWeight: Not(IsNull())}, {paidWeight: Not(IsNull())}, {id: In([...votes.keys()])},
    ]})
    const validators = new Map(stored.map(row => [row.id, row]))
    for (const [id, row] of batch.validators) validators.set(id, row)
    for (const [id, row] of validators) {
        const voting = votes.get(id) ?? null
        const paid = paidWeights.get(id) ?? null
        if (row.votingWeight === voting && row.paidWeight === paid) continue
        row.votingWeight = voting
        row.paidWeight = paid
        batch.validators.set(id, row)
    }
}

/** StallPrevotes includes the set ID omitted by the corresponding event. */
export async function recordPrevote(batch: BatchData, ev: ChainEvent<Fields>) {
    const {who, sessionIndex} = ev.args
    const vote = await v.stallPrevotes.v10400.get(ev.block, sessionIndex, who)
    if (!vote || vote.recordedAt !== ev.block.height) throw new Error(`missing stall prevote at ${ev.id}`)
    batch.stallPrevotes.push(new StallPrevote({
        id: ev.id, event: new Event({id: ev.id}), session: new Session({id: String(sessionIndex)}),
        account: batch.touch(who, ev.block.height), ...vote,
    }))
}

/** Aggregate settled duties and transfers on the UTC day of the payment block. */
export async function validatorDays(ctx: Ctx, batch: BatchData) {
    const days = new Map<string, ValidatorDay>()
    const payments = new Map(batch.validatorPayouts.map(p => [`${p.session.index}-${p.validator.id}`, p.amount]))
    for (const duty of batch.validatorDuties) {
        if (duty.settledAt == null) continue
        const day = duty.settledAt.toISOString().slice(0, 10)
        const id = day + '-' + duty.validator.id
        const row = days.get(id) ?? new ValidatorDay({id, validator: duty.validator, day, assessed: 0, qualified: 0, rewards: 0n})
        if (duty.qualified != null) row.assessed++
        if (duty.qualified) row.qualified++
        row.rewards += payments.get(duty.id) ?? 0n
        days.set(id, row)
    }
    if (!days.size) return
    const previous = await ctx.store.findBy(ValidatorDay, {id: In([...days.keys()])})
    for (const old of previous) {
        const row = days.get(old.id)!
        row.assessed += old.assessed
        row.qualified += old.qualified
        row.rewards += old.rewards
    }
    batch.validatorDays = [...days.values()]
}
