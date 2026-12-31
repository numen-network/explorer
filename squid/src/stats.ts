import {Between, In, LessThan} from 'typeorm'
import {AccountDayDelta, BatchData, DayDelta, HourDelta} from './batch'
import {evmEra} from './evm'
import {Account, AccountDay, ActiveAccountPeriod, Block, DailyStat, HourlyStat, LockDayStat, MinerDayStat, PalletDayStat} from './model'
import {constants, storage, v100} from './types'
import type {RuntimeCtx} from './types/support'

// PalletId::into_account_truncating builds a sovereign account out of the type
// tag, the pallet id, and trailing zeros
const TYPE_ID = Buffer.from('modl').toString('hex')

// the largest page state_getKeysPaged accepts
export const STORAGE_PAGE = 1000

const bigMax = (a: bigint, b: bigint) => (a > b ? a : b)
const bigMin = (a: bigint, b: bigint) => (a < b ? a : b)

// a lock identifier is eight ascii bytes chosen by the pallet that set it
export function lockId(hex: string): string {
    return Buffer.from(hex.slice(2), 'hex').toString('utf8').replace(/\0/g, '').trim() || hex
}

// how much transfer_allow_death can move, the way Balances::reducible_balance
// counts it
export function transferable({consumers, providers, data: {free, reserved, frozen}}: v100.AccountInfo, ed: bigint): bigint {
    const keepsEd = free > 0n && consumers > 0 && providers <= 1
    const untouchable = bigMax(frozen - reserved, keepsEd ? ed : 0n)
    return bigMax(free - untouchable, 0n)
}

interface AccountBalanceSnapshot {
    transferable: bigint
    reserved: bigint
    frozen: bigint
    lockedAccounts: number
    reservedAccounts: number
}

async function sumAccountBalances(at: HourDelta['header'], ed: bigint): Promise<AccountBalanceSnapshot> {
    let transferableSum = 0n
    let reservedSum = 0n
    let frozenSum = 0n
    let lockedAccounts = 0
    let reservedAccounts = 0
    for await (const page of storage.system.account.v100.getPairsPaged(STORAGE_PAGE, at)) {
        for (const [, info] of page) {
            const {free, reserved, frozen} = info!.data
            const tr = transferable(info!, ed)
            transferableSum += tr
            reservedSum += reserved
            frozenSum += frozen
            if (free + reserved > tr) lockedAccounts += 1
            if (reserved > 0n) reservedAccounts += 1
        }
    }
    return {transferable: transferableSum, reserved: reservedSum, frozen: frozenSum, lockedAccounts, reservedAccounts}
}

async function sumLocks(at: HourDelta['header']): Promise<Map<string, {amount: bigint; accounts: number}>> {
    const out = new Map<string, {amount: bigint; accounts: number}>()
    for await (const page of storage.balances.locks.v100.getPairsPaged(STORAGE_PAGE, at)) {
        for (const [, locks] of page) {
            if (!locks?.length) continue
            const seen = new Set<string>()
            for (const l of locks) {
                if (l.amount <= 0n) continue
                const key = lockId(l.id)
                let entry = out.get(key)
                if (entry == null) {
                    entry = {amount: 0n, accounts: 0}
                    out.set(key, entry)
                }
                entry.amount += l.amount
                if (!seen.has(key)) {
                    seen.add(key)
                    entry.accounts += 1
                }
            }
        }
    }
    return out
}

async function readBaseFee(at: DayDelta['header']): Promise<bigint> {
    if (evmEra(at) === 'frontier') {
        const store = storage.baseFee.baseFeePerGas.v100
        if (!store.is(at)) throw new Error(`unhandled spec version for base fee at block ${at.height}`)
        return (await store.get(at)) ?? store.getDefault(at)
    }
    const store = storage.revive.ethereumBlock.v10200
    if (!store.is(at)) throw new Error(`unhandled spec version for revive block at block ${at.height}`)
    const block = await store.get(at)
    if (block == null) throw new Error(`missing Revive.EthereumBlock at block ${at.height}`)
    return block.baseFeePerGas
}

export function treasuryAccount(block: RuntimeCtx): string {
    const palletId = constants.treasury.palletId.v100
    if (!palletId.is(block)) throw new Error('unhandled Treasury.PalletId shape')
    return ('0x' + TYPE_ID + palletId.get(block).slice(2)).padEnd(66, '0')
}

// into_sub_account_truncating puts the SCALE encoded sub value between the
// pallet id and the trailing zeros, cut to 32 bytes
export function treasurySubAccount(block: RuntimeCtx, sub: Buffer): string {
    return (treasuryAccount(block).slice(0, 26) + sub.toString('hex')).padEnd(66, '0').slice(0, 66)
}

const DAY_MS = 86_400_000
const shiftDay = (day: string, delta: number) => new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10)
const weekStart = (day: string) => shiftDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
const weekEnd = (day: string) => shiftDay(weekStart(day), 6)
const monthStart = (day: string) => `${day.slice(0, 7)}-01`
const monthEnd = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10)

export function accountDay(batch: BatchData, at: Date, account: string): AccountDayDelta {
    return batch.accountDay(at, account)
}

export function accumulateDay(
    batch: BatchData,
    block: Block,
    at: Date,
    header: RuntimeCtx,
    delta: Omit<
        DayDelta,
        | 'tsFirst'
        | 'tsLast'
        | 'difficultyClose'
        | 'difficultySum'
        | 'difficultyMin'
        | 'difficultyMax'
        | 'blocks'
        | 'rewards'
        | 'validatorPotRewards'
        | 'totalBondedEscrow'
        | 'minerFees'
        | 'weightNormalRefTime'
        | 'weightOperationalRefTime'
        | 'weightMandatoryRefTime'
        | 'blockSize'
        | 'header'
    >
): void {
    const day = at.toISOString().slice(0, 10)
    let d = batch.dayDeltas.get(day)
    if (d == null) {
        d = {
            blocks: 0,
            extrinsicsSigned: 0,
            transfers: 0,
            transferVolume: 0n,
            evmTxs: 0,
            fees: 0n,
            feeTreasury: 0n,
            feeValidatorPot: 0n,
            feeMiner: 0n,
            tip: 0n,
            evmFees: 0n,
            substrateFees: 0n,
            weightNormalRefTime: 0n,
            weightOperationalRefTime: 0n,
            weightMandatoryRefTime: 0n,
            weightMaxRefTime: 0n,
            blockSize: 0n,
            blockSizeMax: 0n,
            evmGasUsed: 0n,
            contractCalls: 0,
            contractsDeployed: 0,
            contractCallGas: 0n,
            contractCallFees: 0n,
            referendaNew: 0,
            rewards: 0n,
            validatorPotRewards: 0n,
            totalBondedEscrow: null,
            minerFees: 0n,
            tsFirst: at,
            tsLast: at,
            difficultyClose: block.difficulty,
            difficultySum: 0n,
            difficultyMin: block.difficulty,
            difficultyMax: block.difficulty,
            header,
        }
        batch.dayDeltas.set(day, d)
    }
    d.totalBondedEscrow = block.totalBondedEscrow ?? null
    d.blocks += 1
    d.extrinsicsSigned += delta.extrinsicsSigned
    d.transfers += delta.transfers
    d.transferVolume += delta.transferVolume
    d.evmTxs += delta.evmTxs
    d.fees += delta.fees
    d.feeTreasury += delta.feeTreasury
    d.feeValidatorPot += delta.feeValidatorPot
    d.feeMiner += delta.feeMiner
    d.tip += delta.tip
    d.evmFees += delta.evmFees
    d.substrateFees += delta.substrateFees
    d.weightNormalRefTime += block.weightNormalRefTime
    d.weightOperationalRefTime += block.weightOperationalRefTime
    d.weightMandatoryRefTime += block.weightMandatoryRefTime
    d.weightMaxRefTime += delta.weightMaxRefTime
    d.blockSize += BigInt(block.size)
    d.blockSizeMax += delta.blockSizeMax
    d.evmGasUsed += delta.evmGasUsed
    d.contractCalls += delta.contractCalls
    d.contractsDeployed += delta.contractsDeployed
    d.contractCallGas += delta.contractCallGas
    d.contractCallFees += delta.contractCallFees
    d.referendaNew += delta.referendaNew
    d.rewards += block.reward
    d.validatorPotRewards += block.validatorPotReward
    d.minerFees += block.minerFees
    d.tsLast = at
    d.difficultyClose = block.difficulty
    d.difficultySum += block.difficulty
    d.difficultyMin = bigMin(d.difficultyMin, block.difficulty)
    d.difficultyMax = bigMax(d.difficultyMax, block.difficulty)
    d.header = header
    batch.hourDeltas.set(at.toISOString().slice(0, 13), {header, block})

    if (block.author != null) {
        const minerId = `${day}-${block.author.id}`
        let m = batch.minerDayDeltas.get(minerId)
        if (m == null) {
            m = {day, account: block.author.id, blocks: 0, rewards: 0n, fees: 0n}
            batch.minerDayDeltas.set(minerId, m)
        }
        m.blocks += 1
        m.rewards += block.reward
        m.fees += block.minerFees
    }
}

export async function finalizeStats(
    ctx: {store: any},
    batch: BatchData,
    newlyActive: {day: string; account: string}[] = [],
    newContractCallers: Map<string, number> = new Map()
): Promise<void> {
    if (batch.dayDeltas.size === 0) return
    const dayIds = [...batch.dayDeltas.keys()].sort()
    const newActiveByDay = new Map<string, number>()
    for (const {day} of newlyActive) newActiveByDay.set(day, (newActiveByDay.get(day) ?? 0) + 1)
    const existing = new Map<string, DailyStat>(
        (await ctx.store.find(DailyStat, {where: {id: In(dayIds)}})).map((r: DailyStat) => [r.id, r])
    )
    const prior: DailyStat[] = await ctx.store.find(DailyStat, {
        where: {id: LessThan(dayIds[0])},
        order: {id: 'DESC'},
        take: 1,
    })
    let cumExtrinsicsSigned = prior[0]?.cumExtrinsicsSigned ?? 0n
    let cumTransfers = prior[0]?.cumTransfers ?? 0n
    let cumTransferVolume = prior[0]?.cumTransferVolume ?? 0n
    let cumFees = prior[0]?.cumFees ?? 0n
    let cumContractCalls = prior[0]?.cumContractCalls ?? 0n
    let contractsTotal = prior[0]?.contractsTotal ?? 0
    let cumContractCallGas = prior[0]?.cumContractCallGas ?? 0n
    let cumContractCallFees = prior[0]?.cumContractCallFees ?? 0n
    let cumContractCallers = prior[0]?.cumContractCallers ?? 0
    // before the first day row exists, accounts a genesis-only batch persisted
    // count toward it
    let accountsTotal = prior[0]?.accountsTotal ?? (await ctx.store.countBy(Account, {firstSeenBlock: 0}))
    let referendaTotal = prior[0]?.referendaTotal ?? 0

    // an account is born on the day of the block that first touched it, and
    // one genesis touched lands on the first dated day this batch holds
    const dayOfHeight = new Map<number, string>()
    for (const b of batch.blocks) {
        if (b.timestamp != null) dayOfHeight.set(b.height, b.timestamp.toISOString().slice(0, 10))
    }
    const bornOn = new Map<string, number>()
    for (const id of batch.newAccounts) {
        const day = dayOfHeight.get(batch.accounts.get(id)!.firstSeenBlock) ?? dayIds[0]
        bornOn.set(day, (bornOn.get(day) ?? 0) + 1)
    }

    // a miner joins the day's count on the batch that first sees it seal a
    // block that day
    const minerIds = [...batch.minerDayDeltas.keys()]
    const minerRows = new Map<string, MinerDayStat>(
        minerIds.length > 0 ? (await ctx.store.find(MinerDayStat, {where: {id: In(minerIds)}, relations: {account: true}})).map((r: MinerDayStat) => [r.id, r]) : []
    )
    const newMiners = new Map<string, number>()
    for (const [id, delta] of batch.minerDayDeltas) {
        if (!minerRows.has(id)) newMiners.set(delta.day, (newMiners.get(delta.day) ?? 0) + 1)
    }

    const totalIssuanceStore = storage.balances.totalIssuance.v100
    const inactiveIssuanceStore = storage.balances.inactiveIssuance.v100
    const accountStore = storage.system.account.v100
    const locksStore = storage.balances.locks.v100
    const feeMultiplierStore = storage.transactionPayment.nextFeeMultiplier.v100
    const edConst = constants.balances.existentialDeposit.v100

    const hourBalances = new Map<string, AccountBalanceSnapshot>()
    const closingHour = new Map<string, string>()
    for (const id of [...batch.hourDeltas.keys()].sort()) {
        const {header: at, block} = batch.hourDeltas.get(id)!
        if (!inactiveIssuanceStore.is(at) || !accountStore.is(at) || !edConst.is(at)) {
            throw new Error(`unhandled spec version for issuance at block ${at.height}`)
        }
        const [issuanceInactive, balances] = await Promise.all([
            inactiveIssuanceStore.get(at),
            sumAccountBalances(at, edConst.get(at)),
        ])
        const row = new HourlyStat({
            id,
            hour: new Date(`${id}:00:00Z`),
            block,
            issuanceTransferable: balances.transferable,
            issuanceInactive: issuanceInactive ?? inactiveIssuanceStore.getDefault(at),
        })
        hourBalances.set(id, balances)
        // the ids are sorted, so the last one written for a day is its close
        closingHour.set(id.slice(0, 10), id)
        batch.hours.push(row)
    }

    const existingLockDays: LockDayStat[] = await ctx.store.find(LockDayStat, {where: {day: In(dayIds)}})
    const writtenLockIds = new Set<string>()

    for (const day of dayIds) {
        const delta = batch.dayDeltas.get(day)!
        const at = delta.header
        if (!totalIssuanceStore.is(at) || !inactiveIssuanceStore.is(at) || !accountStore.is(at) || !locksStore.is(at) || !feeMultiplierStore.is(at)) {
            throw new Error(`unhandled spec version for daily close at block ${at.height}`)
        }
        const [issuanceTotal, issuanceInactive, treasury, locks, baseFeeClose, feeMultiplierClose] = await Promise.all([
            totalIssuanceStore.get(at),
            inactiveIssuanceStore.get(at),
            accountStore.get(at, treasuryAccount(at)),
            sumLocks(at),
            readBaseFee(at),
            feeMultiplierStore.get(at),
        ])
        let row = existing.get(day)
        if (row == null) {
            row = new DailyStat({
                id: day,
                date: new Date(`${day}T00:00:00Z`),
                blocks: 0,
                extrinsicsSigned: 0,
                transfers: 0,
                transferVolume: 0n,
                evmTxs: 0,
                fees: 0n,
                tsFirst: delta.tsFirst,
                tsLast: delta.tsLast,
                difficultyClose: delta.difficultyClose,
                difficultySum: 0n,
                difficultyMin: delta.difficultyMin,
                difficultyMax: delta.difficultyMax,
                baseFeeClose: 0n,
                feeMultiplierClose: 0n,
                issuanceTotal: 0n,
                issuanceInactive: 0n,
                issuanceTransferable: 0n,
                issuanceReserved: 0n,
                issuanceFrozen: 0n,
                lockedAccounts: 0,
                reservedAccounts: 0,
                treasuryPot: 0n,
                cumExtrinsicsSigned: cumExtrinsicsSigned,
                cumTransfers: cumTransfers,
                cumTransferVolume: cumTransferVolume,
                cumFees: cumFees,
                accountsTotal: accountsTotal,
                accountsActive: 0,
                referendaTotal: referendaTotal,
                minersActive: 0,
                rewards: 0n,
                validatorPotRewards: 0n,
                minerFees: 0n,
                feeTreasury: 0n,
                feeValidatorPot: 0n,
                feeMiner: 0n,
                tip: 0n,
                evmFees: 0n,
                substrateFees: 0n,
                weightNormalRefTime: 0n,
                weightOperationalRefTime: 0n,
                weightMandatoryRefTime: 0n,
                weightMaxRefTime: 0n,
                blockSize: 0n,
                blockSizeMax: 0n,
                evmGasUsed: 0n,
                contractCalls: 0,
                cumContractCalls,
                contractsDeployed: 0,
                contractsTotal,
                contractCallGas: 0n,
                cumContractCallGas,
                contractCallFees: 0n,
                cumContractCallFees,
                cumContractCallers,
            })
        }
        row.blocks += delta.blocks
        row.extrinsicsSigned += delta.extrinsicsSigned
        row.transfers += delta.transfers
        row.transferVolume += delta.transferVolume
        row.evmTxs += delta.evmTxs
        row.fees += delta.fees
        row.tsLast = delta.tsLast
        row.difficultyClose = delta.difficultyClose
        row.difficultySum += delta.difficultySum
        row.difficultyMin = bigMin(row.difficultyMin, delta.difficultyMin)
        row.difficultyMax = bigMax(row.difficultyMax, delta.difficultyMax)
        row.cumExtrinsicsSigned = cumExtrinsicsSigned + BigInt(row.extrinsicsSigned)
        row.cumTransfers = cumTransfers + BigInt(row.transfers)
        row.cumTransferVolume = cumTransferVolume + row.transferVolume
        row.cumFees = cumFees + row.fees
        // a new row starts at the previous day's total, an existing one already
        // carries what earlier batches counted for the same day
        row.accountsTotal += bornOn.get(day) ?? 0
        row.accountsActive += newActiveByDay.get(day) ?? 0
        row.referendaTotal += delta.referendaNew
        row.minersActive += newMiners.get(day) ?? 0
        row.rewards += delta.rewards
        row.validatorPotRewards += delta.validatorPotRewards
        row.minerFees += delta.minerFees
        row.feeTreasury += delta.feeTreasury
        row.feeValidatorPot += delta.feeValidatorPot
        row.feeMiner += delta.feeMiner
        row.tip += delta.tip
        row.evmFees += delta.evmFees
        row.substrateFees += delta.substrateFees
        row.weightNormalRefTime += delta.weightNormalRefTime
        row.weightOperationalRefTime += delta.weightOperationalRefTime
        row.weightMandatoryRefTime += delta.weightMandatoryRefTime
        row.weightMaxRefTime += delta.weightMaxRefTime
        row.blockSize += delta.blockSize
        row.blockSizeMax += delta.blockSizeMax
        row.evmGasUsed += delta.evmGasUsed
        row.contractCalls += delta.contractCalls
        row.cumContractCalls = cumContractCalls + BigInt(row.contractCalls)
        row.contractsDeployed += delta.contractsDeployed
        row.contractsTotal += delta.contractsDeployed
        row.contractCallGas += delta.contractCallGas
        row.cumContractCallGas = cumContractCallGas + row.contractCallGas
        row.contractCallFees += delta.contractCallFees
        row.cumContractCallFees = cumContractCallFees + row.contractCallFees
        row.cumContractCallers += newContractCallers.get(day) ?? 0
        cumExtrinsicsSigned = row.cumExtrinsicsSigned
        cumTransfers = row.cumTransfers
        cumTransferVolume = row.cumTransferVolume
        cumFees = row.cumFees
        cumContractCalls = row.cumContractCalls
        contractsTotal = row.contractsTotal
        cumContractCallGas = row.cumContractCallGas
        cumContractCallFees = row.cumContractCallFees
        cumContractCallers = row.cumContractCallers
        accountsTotal = row.accountsTotal
        referendaTotal = row.referendaTotal
        const closeBalances = hourBalances.get(closingHour.get(day)!)!
        row.totalBondedEscrow = delta.totalBondedEscrow
        row.issuanceTotal = issuanceTotal ?? totalIssuanceStore.getDefault(at)
        row.issuanceInactive = issuanceInactive ?? inactiveIssuanceStore.getDefault(at)
        row.baseFeeClose = baseFeeClose
        row.feeMultiplierClose = feeMultiplierClose ?? feeMultiplierStore.getDefault(at)
        row.issuanceTransferable = closeBalances.transferable
        row.issuanceReserved = closeBalances.reserved
        row.issuanceFrozen = closeBalances.frozen
        row.lockedAccounts = closeBalances.lockedAccounts
        row.reservedAccounts = closeBalances.reservedAccounts
        row.treasuryPot = (treasury ?? accountStore.getDefault(at)).data.free
        batch.days.push(row)
        for (const [key, entry] of locks) {
            const id = `${day}-${key}`
            writtenLockIds.add(id)
            batch.lockDays.push(new LockDayStat({id, day, lockId: key, amount: entry.amount, accounts: entry.accounts}))
        }
    }
    for (const r of existingLockDays) {
        if (!writtenLockIds.has(r.id)) batch.lockDayRemovals.push(r.id)
    }

    for (const [id, delta] of batch.minerDayDeltas) {
        const row = minerRows.get(id) ?? new MinerDayStat({id, day: delta.day, account: new Account({id: delta.account}), blocks: 0, rewards: 0n, fees: 0n})
        row.blocks += delta.blocks
        row.rewards += delta.rewards
        row.fees += delta.fees
        batch.minerDays.push(row)
        const a = batch.accounts.get(delta.account)!
        a.minedBlocks += delta.blocks
        a.minedRewards += delta.rewards
        a.minedFees += delta.fees
    }

    const dayOfBlock = new Map<string, string>()
    for (const b of batch.blocks) {
        if (b.timestamp != null) dayOfBlock.set(b.id, b.timestamp.toISOString().slice(0, 10))
    }
    const palletDeltas = new Map<string, {day: string; pallet: string; calls: number}>()
    for (const c of [...batch.calls, ...batch.enactedCalls]) {
        const day = dayOfBlock.get(c.block.id)
        if (day == null) throw new Error(`call ${c.id} belongs to undated block ${c.block.id}`)
        const id = `${day}-${c.pallet}`
        let p = palletDeltas.get(id)
        if (p == null) {
            p = {day, pallet: c.pallet, calls: 0}
            palletDeltas.set(id, p)
        }
        p.calls += 1
    }
    const palletIds = [...palletDeltas.keys()]
    const palletRows = new Map<string, PalletDayStat>(
        palletIds.length > 0 ? (await ctx.store.find(PalletDayStat, {where: {id: In(palletIds)}})).map((r: PalletDayStat) => [r.id, r]) : []
    )
    for (const [id, delta] of palletDeltas) {
        const row = palletRows.get(id) ?? new PalletDayStat({id, day: delta.day, pallet: delta.pallet, calls: 0})
        row.calls += delta.calls
        batch.palletDays.push(row)
    }

    await finalizeActiveAccountPeriods(ctx, batch, dayIds, newlyActive)
}

async function finalizeActiveAccountPeriods(
    ctx: {store: any},
    batch: BatchData,
    dayIds: string[],
    newlyActive: {day: string; account: string}[]
): Promise<void> {
    const touched = new Map<string, {granularity: 'week' | 'month'; period: string}>()
    for (const day of dayIds) {
        const w = weekStart(day)
        const m = day.slice(0, 7)
        touched.set(`week-${w}`, {granularity: 'week', period: w})
        touched.set(`month-${m}`, {granularity: 'month', period: m})
    }
    const periodDeltas = new Map<string, number>()
    if (newlyActive.length > 0) {
        const accounts = [...new Set(newlyActive.map(x => x.account))]
        let minStart = ''
        let maxEnd = ''
        for (const {day} of newlyActive) {
            const ws = weekStart(day)
            const we = weekEnd(day)
            const ms = monthStart(day)
            const me = monthEnd(day)
            const lo = ws < ms ? ws : ms
            const hi = we > me ? we : me
            if (!minStart || lo < minStart) minStart = lo
            if (!maxEnd || hi > maxEnd) maxEnd = hi
        }
        const prior: AccountDay[] = await ctx.store.find(AccountDay, {
            where: {active: true, account: {id: In(accounts)}, day: Between(minStart, maxEnd)},
        })
        const seen = new Map<string, Set<string>>()
        const mark = (key: string, account: string): boolean => {
            let set = seen.get(key)
            if (set == null) {
                set = new Set()
                seen.set(key, set)
            }
            if (set.has(account)) return false
            set.add(account)
            return true
        }
        for (const r of prior) {
            const account = r.id.slice(r.day.length + 1)
            mark(`week-${weekStart(r.day)}`, account)
            mark(`month-${r.day.slice(0, 7)}`, account)
        }
        for (const {day, account} of newlyActive) {
            const wk = `week-${weekStart(day)}`
            if (mark(wk, account)) periodDeltas.set(wk, (periodDeltas.get(wk) ?? 0) + 1)
            const mk = `month-${day.slice(0, 7)}`
            if (mark(mk, account)) periodDeltas.set(mk, (periodDeltas.get(mk) ?? 0) + 1)
        }
    }
    const periodIds = [...touched.keys()]
    const existing = new Map<string, ActiveAccountPeriod>(
        (await ctx.store.find(ActiveAccountPeriod, {where: {id: In(periodIds)}})).map((r: ActiveAccountPeriod) => [r.id, r])
    )
    for (const [id, {granularity, period}] of touched) {
        const prev = existing.get(id)
        const delta = periodDeltas.get(id) ?? 0
        if (prev != null && delta === 0) continue
        const row = prev ?? new ActiveAccountPeriod({id, granularity, period, accountsActive: 0})
        row.accountsActive += delta
        batch.activeAccountPeriods.push(row)
    }
}

// a day row closes on the balance at the last block of that day this batch
// holds, which a later batch reaching further into the day overwrites
export async function finalizeAccountDays(ctx: {store: any}, batch: BatchData): Promise<{day: string; account: string}[]> {
    bookGenesisAccounts(batch)
    if (batch.accountDayDeltas.size === 0) return []
    const ids = [...batch.accountDayDeltas.keys()]
    const existing = new Map<string, AccountDay>((await ctx.store.find(AccountDay, {where: {id: In(ids)}})).map((r: AccountDay) => [r.id, r]))
    const byDay = new Map<string, string[]>()
    for (const [id, d] of batch.accountDayDeltas) byDay.set(d.day, [...(byDay.get(d.day) ?? []), id])
    const accountStore = storage.system.account.v100
    const edConst = constants.balances.existentialDeposit.v100
    const newlyActive: {day: string; account: string}[] = []
    for (const [day, dayIds] of byDay) {
        const at = batch.dayDeltas.get(day)!.header
        if (!accountStore.is(at) || !edConst.is(at)) throw new Error(`unhandled spec version for system accounts at block ${at.height}`)
        const infos = await accountStore.getMany(at, dayIds.map(id => batch.accountDayDeltas.get(id)!.account))
        dayIds.forEach((id, i) => {
            const d = batch.accountDayDeltas.get(id)!
            const info = infos[i] ?? accountStore.getDefault(at)
            const {free, reserved, frozen} = info.data
            const prev = existing.get(id)
            const wasActive = prev?.active ?? false
            const row =
                prev ??
                new AccountDay({
                    id,
                    day,
                    account: new Account({id: d.account}),
                    active: false,
                    extrinsics: 0,
                    transfersIn: 0,
                    transfersOut: 0,
                    transferInVolume: 0n,
                    transferOutVolume: 0n,
                    fees: 0n,
                    feeTreasury: 0n,
                    feeValidatorPot: 0n,
                    feeMiner: 0n,
                    tip: 0n,
                })
            row.active = wasActive || d.active
            if (!wasActive && d.active) newlyActive.push({day, account: d.account})
            row.free = free
            row.reserved = reserved
            row.frozen = frozen
            row.transferable = transferable(info, edConst.get(at))
            row.extrinsics += d.extrinsics
            row.transfersIn += d.transfersIn
            row.transfersOut += d.transfersOut
            row.transferInVolume += d.transferInVolume
            row.transferOutVolume += d.transferOutVolume
            row.feeTreasury += d.feeTreasury
            row.feeValidatorPot += d.feeValidatorPot
            row.feeMiner += d.feeMiner
            row.tip += d.tip
            row.fees = row.feeTreasury + row.feeValidatorPot + row.feeMiner + row.tip
            batch.accountDays.push(row)
            const feeDelta = d.feeTreasury + d.feeValidatorPot + d.feeMiner + d.tip
            if (feeDelta > 0n) {
                const a = batch.accounts.get(d.account)!
                a.feeTreasuryPaid += d.feeTreasury
                a.feeValidatorPotPaid += d.feeValidatorPot
                a.feeMinerPaid += d.feeMiner
                a.tipPaid += d.tip
                a.feesPaid += feeDelta
            }
        })
    }
    return newlyActive
}

// genesis endows accounts without a single event, so each one opens on the
// first dated day the way the account total counts it
function bookGenesisAccounts(batch: BatchData): void {
    if (batch.blocks[0]?.height !== 0) return
    const first = batch.blocks.find(b => b.timestamp != null)
    if (first == null) throw new Error('the genesis batch holds no dated block')
    for (const a of batch.accounts.values()) if (a.firstSeenBlock === 0) accountDay(batch, first.timestamp!, a.id)
}
