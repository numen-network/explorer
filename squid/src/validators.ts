import {toJSON} from '@subsquid/util-internal-json'
import {IsNull, Not} from 'typeorm'
import type {BlockHeader, Event as ChainEvent} from '@subsquid/substrate-processor'
import type {Ctx, Fields} from './processor'
import type {RuntimeCtx} from './types/support'
import {STORAGE_PAGE, treasuryAccount} from './stats'
import {BatchData} from './batch'
import {Event, Session, Validator, ValidatorOffence, ValidatorPayout, ValidatorStep} from './model'
import {constants, storage} from './types'
import {closeQuality, currentQuality, recordPrevote, validatorDays} from './validatorQuality'

type Header = BlockHeader<Fields>
type StoreContext = Pick<Ctx, 'store'>

const bonds = storage.validator.validatorBonds.v10400
const locks = storage.validator.validatorLocks.v100

/** The reward account of the runtime that executed the block. */
export function validatorPotAccount(header: RuntimeCtx): string | null {
    const pot = constants.validator.rewardPot.v10400
    if (pot.is(header) && bonds.is(header)) return pot.get(header)
    if (locks.is(header) && !header._runtime.hasConstant('Validator.RewardPot')) return null
    throw new Error(`unhandled validator layout in spec ${header._runtime.specVersion}`)
}

/** The bond total at this block, or null for runtimes predating validator bonds. */
export async function bondedEscrowAt(header: Header): Promise<bigint | null> {
    if (validatorPotAccount(header) == null) return null
    const total = storage.validator.totalBondedEscrow.v10400
    if (!total.is(header)) throw new Error(`unhandled bond total at block ${header.height}`)
    return (await total.get(header)) ?? total.getDefault(header)
}

/** Staking and issuance parameters at the indexed head. */
export async function stakingInfo(header: Header) {
    const validatorPot = validatorPotAccount(header)
    if (validatorPot == null) return {validatorPotAccount: null, validatorBondEscrow: null, burnUntil: null}
    const escrow = constants.validator.bondEscrow.v10400
    const burn = storage.blockReward.burnUntil.v10400
    if (!escrow.is(header) || !burn.is(header)) throw new Error(`unhandled staking parameters at block ${header.height}`)
    const until = await burn.get(header)
    return {
        validatorPotAccount: validatorPot,
        validatorBondEscrow: escrow.get(header),
        burnUntil: until ?? burn.getDefault(header),
    }
}

/** Session payouts leave the pot during initialization, before Session.NewSession. */
export function isRewardPayment(ev: ChainEvent<Fields>, pot: string | null): boolean {
    return pot != null && ev.phase === 'Initialization' && ev.name === 'Balances.Transfer' && ev.args.from === pot
}

function recordOffence(batch: BatchData, validator: Validator, ev: ChainEvent<Fields>, kind: string, id = ev.id): void {
    const event = new Event({id: ev.id})
    const timestamp = new Date(ev.block.timestamp!)
    batch.validatorOffences.push(new ValidatorOffence({id, validator, kind, event, block: ev.block.height, timestamp}))
}

function newSession(index: number, startBlock: number, startEvent: Event | null, timestamp: Date | null, validators: string[]): Session {
    return new Session({
        id: String(index),
        index,
        startBlock,
        startEvent,
        timestamp,
        endBlock: null,
        validators,
        validatorCount: validators.length,
        offline: 0,
        equivocations: 0,
        proofFrauds: 0,
        paidCount: 0,
        kicked: 0,
        rewardsPaid: 0n,
        rewardsToTreasury: 0n,
    })
}

async function runningSession(ctx: StoreContext, batch: BatchData): Promise<Session> {
    const known = [...batch.sessions.values()].find(s => s.endBlock == null)
    if (known != null) return known
    const stored: Session | undefined = await ctx.store.findOne(Session, {where: {endBlock: IsNull()}})
    if (stored == null) throw new Error('no session on record is running')
    batch.sessions.set(stored.id, stored)
    return stored
}

async function latestStep(ctx: StoreContext, batch: BatchData, who: string): Promise<ValidatorStep | undefined> {
    const known = batch.latestSteps.get(who)
    if (known != null) return known
    const stored: ValidatorStep | undefined = await ctx.store.findOne(ValidatorStep, {where: {account: {id: who}}, order: {id: 'DESC'}})
    if (stored != null) batch.latestSteps.set(who, stored)
    return stored
}

// on_initialize raises the daily auto-renewal, which joins the run the
// account's latest step holds
async function recordStep(ctx: StoreContext, batch: BatchData, ev: ChainEvent<Fields>): Promise<void> {
    const who: string = ev.args.who
    const renewal = ev.name === 'Validator.ValidatorLocked' && ev.phase === 'Initialization'
    const last = renewal ? await latestStep(ctx, batch, who) : undefined
    const step =
        last != null && last.renewals > 0
            ? last
            : new ValidatorStep({id: ev.id, account: batch.touch(who, ev.block.height), event: new Event({id: ev.id}), renewals: 0})
    step.lastEvent = new Event({id: ev.id})
    if (renewal) step.renewals += 1
    batch.latestSteps.set(who, step)
    batch.validatorSteps.set(step.id, step)
}

async function loadValidator(ctx: StoreContext, batch: BatchData, who: string): Promise<Validator> {
    let v = batch.validators.get(who)
    if (v != null) return v
    v = await ctx.store.get(Validator, who)
    if (v == null) throw new Error(`validator ${who} has no staking record`)
    batch.validators.set(who, v)
    return v
}

async function registerValidator(ctx: StoreContext, batch: BatchData, who: string, height: number): Promise<Validator> {
    const known = batch.validators.get(who) ?? (await ctx.store.get(Validator, who))
    const v =
        known ??
        new Validator({
            id: who,
            account: batch.touch(who, height),
            active: false,
            lockedAmount: 0n,
            rewards: 0n,
            firstSeenBlock: height,
            lastActiveSession: null,
        })
    batch.validators.set(who, v)
    return v
}

async function rejoinCooldownAt(header: any, who: string, height: number): Promise<number> {
    const s = storage.validator.rejoinCooldown.v100
    if (!s.is(header)) throw new Error(`unhandled spec version for rejoin cooldown at block ${height}`)
    const deadline = await s.get(header, who)
    if (deadline == null) throw new Error(`kick of ${who} at block ${height} left no rejoin cooldown`)
    return deadline
}

/** Read the initial validator set and staking records that have no registration events. */
export async function seedGenesisValidators(batch: BatchData, header: Header): Promise<void> {
    const validators = storage.session.validators.v100
    if (!validators.is(header)) throw new Error('unhandled session validators at genesis')
    const set = (await validators.get(header)) ?? []
    const bonded = validatorPotAccount(header) != null
    const exempt = storage.validator.stakeExemptAccounts.v100
    if (!bonded && !exempt.is(header)) throw new Error('unhandled validator exemptions at genesis')
    const records = await (bonded ? bonds : locks).getMany(header, set)
    const exemptions = bonded ? null : await exempt.getMany(header, set)
    set.forEach((who, i) => {
        const record = records[i]
        if (record == null) throw new Error(`genesis validator ${who} has no staking record`)
        const account = batch.touch(who, 0)
        const lock = 'expiryBlock' in record ? record : null
        const bond = 'expiryBlock' in record ? null : record
        batch.validators.set(who, new Validator({
            id: who,
            account,
            active: true,
            status: record.status.__kind,
            lockedAmount: lock?.amount ?? 0n,
            lockExpiry: lock?.expiryBlock ?? null,
            bondedAmount: bond?.amount ?? null,
            unlockBlock: bond?.unlockBlock ?? null,
            offlineSessionCount: bonded ? 0 : null,
            rewards: 0n,
            firstSeenBlock: 0,
            lastActiveSession: 0,
        }))
        const step = new ValidatorStep({
            id: `0000000000-${who}`,
            account,
            event: null,
            lastEvent: null,
            renewals: 0,
            genesisLock: lock && toJSON(lock),
            genesisBond: bond && toJSON(bond),
            genesisExempt: exemptions == null ? null : exemptions[i] !== undefined,
        })
        batch.latestSteps.set(who, step)
        batch.validatorSteps.set(step.id, step)
    })
    batch.sessions.set('0', newSession(0, 0, null, null, set))
}

async function bookReward(ctx: StoreContext, batch: BatchData, ev: ChainEvent<Fields>): Promise<void> {
    const closing = await runningSession(ctx, batch)
    const amount = BigInt(ev.args.amount)
    if (ev.args.to === treasuryAccount(ev.block)) {
        closing.rewardsToTreasury += amount
        return
    }
    const validator = await loadValidator(ctx, batch, ev.args.to)
    validator.rewards += amount
    closing.paidCount += 1
    closing.rewardsPaid += amount
    batch.validatorPayouts.push(new ValidatorPayout({id: ev.id, event: new Event({id: ev.id}), session: closing, validator, amount}))
}

// A rotation can defer an unlock or drop a zero bond without a staking event.
async function refreshBonds(ctx: StoreContext, batch: BatchData, header: Header, changed: Set<string>, all: boolean) {
    if (all) {
        const stored = await ctx.store.findBy(Validator, {status: Not('Released')})
        for (const v of stored) {
            if (!batch.validators.has(v.id)) batch.validators.set(v.id, v)
            changed.add(v.id)
        }
        for (const v of batch.validators.values()) if (v.status !== 'Released') changed.add(v.id)
    }
    const cooldown = storage.validator.rejoinCooldown.v100
    const offline = storage.validator.offlineSessionCount.v100
    if (!cooldown.is(header) || !offline.is(header)) throw new Error(`unhandled validator status at block ${header.height}`)
    const ids = [...changed]
    for (let start = 0; start < ids.length; start += STORAGE_PAGE) {
        const page = ids.slice(start, start + STORAGE_PAGE)
        const [records, deadlines, counts] = await Promise.all([bonds.getMany(header, page), cooldown.getMany(header, page), offline.getMany(header, page)])
        for (const [i, who] of page.entries()) {
            const v = await loadValidator(ctx, batch, who)
            const bond = records[i]
            v.lockedAmount = 0n
            v.lockExpiry = null
            v.status = bond?.status.__kind ?? 'Released'
            v.bondedAmount = bond?.amount ?? null
            v.unlockBlock = bond?.unlockBlock ?? null
            v.rejoinCooldown = deadlines[i] ?? null
            v.offlineSessionCount = counts[i] ?? offline.getDefault(header)
        }
    }
}

/** Apply each block's events in order and read silent changes at that block's hash. */
export async function finalizeValidators(ctx: Ctx, batch: BatchData): Promise<void> {
    for (const {header, events} of ctx.blocks) {
        if (header.height === 0) continue
        const pot = validatorPotAccount(header)
        const migration = pot != null && !bonds.is(header.getParent())
        const changed = new Set<string>()
        let rotation = false
        for (const ev of events) {
            if (isRewardPayment(ev, pot)) {
                await bookReward(ctx, batch, ev)
                continue
            }
            if (ev.name === 'Session.NewSession') rotation = true
            else if (ev.name !== 'ImOnline.SomeOffline' && !ev.name.startsWith('Validator.')) continue
            await applyValidatorEvent(ctx, batch, ev, changed)
        }
        if (pot != null && (migration || rotation || changed.size)) await refreshBonds(ctx, batch, header, changed, migration || rotation)
        if (migration) for (const who of changed) batch.touch(who, header.height)
    }
    const head = ctx.blocks[ctx.blocks.length - 1].header
    if (bonds.is(head)) await currentQuality(ctx, batch, head, await runningSession(ctx, batch))
    await validatorDays(ctx, batch)
}

async function applyValidatorEvent(ctx: StoreContext, batch: BatchData, ev: ChainEvent<Fields>, changed: Set<string>) {
    const {args, block: header} = ev
    const {height} = header
    if (ev.name.startsWith('Validator.') && typeof args.who === 'string') await recordStep(ctx, batch, ev)
    switch (ev.name) {
        case 'Validator.ValidatorBonded': {
            const v = await registerValidator(ctx, batch, args.who, height)
            v.kicked = null
            changed.add(args.who)
            break
        }
        case 'Validator.ValidatorBondIncreased':
        case 'Validator.UnbondingScheduled':
        case 'Validator.BondRefunded':
        case 'Validator.ValidatorSlashed':
            changed.add(args.who)
            break
        case 'Validator.StateProofFraudSlashed': {
            const v = await loadValidator(ctx, batch, args.who)
            recordOffence(batch, v, ev, 'StateProofFraud')
            const running = await runningSession(ctx, batch)
            running.proofFrauds += 1
            break
        }
        case 'Validator.StallPrevoteRecorded':
            await recordPrevote(batch, ev)
            break
        case 'Validator.OfflineKickCircuitBreakerTriggered': {
            const closing = await runningSession(ctx, batch)
            closing.kickBreaker = new Event({id: ev.id})
            break
        }
        case 'Session.NewSession': {
            const index = Number(args.sessionIndex)
            const closing = await runningSession(ctx, batch)
            if (closing.index !== index - 1) throw new Error(`session ${index} at block ${height} follows running session ${closing.index}`)
            closing.endBlock = height - 1
            const parent = header.getParent()
            if (bonds.is(parent)) await closeQuality(batch, parent, closing, new Date(header.timestamp!))
            const set = await syncActiveSet(ctx, batch, index, height, header)
            batch.sessions.set(String(index), newSession(index, height, new Event({id: ev.id}), new Date(header.timestamp!), set))
            break
        }
        case 'Validator.ValidatorLocked': {
            const v = await registerValidator(ctx, batch, args.who, height)
            v.lockedAmount = BigInt(args.amount)
            v.lockExpiry = Number(args.expiryBlock)
            if (ev.phase === 'Initialization') break
            v.status = 'Active'
            v.kicked = null
            v.rejoinCooldown = null
            break
        }
        case 'Validator.ValidatorExitRequested':
        case 'Validator.PendingValidatorDropped': {
            const v = await loadValidator(ctx, batch, args.who)
            v.status = 'ExitRequested'
            changed.add(args.who)
            break
        }
        case 'Validator.LockReleased': {
            const v = await loadValidator(ctx, batch, args.who)
            v.status = 'Released'
            v.lockedAmount = 0n
            v.lockExpiry = null
            break
        }
        case 'Validator.ValidatorKicked': {
            const v = await loadValidator(ctx, batch, args.who)
            v.status = 'Kicked'
            v.kicked = toJSON(args.reason)
            if (bonds.is(header)) changed.add(args.who)
            else v.rejoinCooldown = await rejoinCooldownAt(header, args.who, height)
            const running = await runningSession(ctx, batch)
            running.kicked += 1
            break
        }
        case 'Validator.EquivocationReported': {
            const v = await loadValidator(ctx, batch, args.who)
            recordOffence(batch, v, ev, 'Equivocation')
            const running = await runningSession(ctx, batch)
            running.equivocations += 1
            break
        }
        case 'ImOnline.SomeOffline': {
            for (const [who] of args.offline) {
                const v = await loadValidator(ctx, batch, who)
                recordOffence(batch, v, ev, 'Offline', `${ev.id}-${who}`)
            }
            const running = await runningSession(ctx, batch)
            running.offline += args.offline.length
            break
        }
    }
}

async function syncActiveSet(ctx: StoreContext, batch: BatchData, index: number, height: number, header: any): Promise<string[]> {
    const s = storage.session.validators.v100
    if (!s.is(header)) throw new Error(`unhandled spec version for session validators at block ${height}`)
    const current: string[] = (await s.get(header)) ?? []
    const set = new Set(current)

    // the store holds the set earlier batches left, the batch whatever it has
    // changed since
    const stored: Validator[] = await ctx.store.find(Validator, {where: {active: true}, relations: {account: true}})
    const active = new Map(stored.map(v => [v.id, v]))
    for (const v of batch.validators.values()) {
        if (v.active) active.set(v.id, v)
        else active.delete(v.id)
    }
    for (const v of active.values()) {
        if (!set.has(v.id)) {
            v.active = false
            batch.validators.set(v.id, v)
        }
    }
    for (const who of current) {
        const v = await loadValidator(ctx, batch, who)
        v.active = true
        v.lastActiveSession = index
    }
    return current
}
