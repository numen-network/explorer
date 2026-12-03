import {In, LessThan} from 'typeorm'
import {AccountDayDelta, BatchData, DayDelta, HourDelta} from './batch'
import {Account, AccountDay, Block, DailyStat, HourlyStat, MinerDayStat, PalletDayStat} from './model'
import {constants, storage, v100} from './types'
import type {RuntimeCtx} from './types/support'

// PalletId::into_account_truncating builds a sovereign account out of the type
// tag, the pallet id, and trailing zeros
const TYPE_ID = Buffer.from('modl').toString('hex')

// the largest page state_getKeysPaged accepts
const ACCOUNT_PAGE = 1000

const bigMax = (a: bigint, b: bigint) => (a > b ? a : b)

// how much transfer_allow_death can move, the way Balances::reducible_balance
// counts it
export function transferable({consumers, providers, data: {free, reserved, frozen}}: v100.AccountInfo, ed: bigint): bigint {
    const keepsEd = free > 0n && consumers > 0 && providers <= 1
    const untouchable = bigMax(frozen - reserved, keepsEd ? ed : 0n)
    return bigMax(free - untouchable, 0n)
}

async function sumTransferable(at: HourDelta['header'], ed: bigint): Promise<bigint> {
    let sum = 0n
    for await (const page of storage.system.account.v100.getPairsPaged(ACCOUNT_PAGE, at)) {
        for (const [, info] of page) sum += transferable(info!, ed)
    }
    return sum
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

export function accountDay(batch: BatchData, at: Date, account: string): AccountDayDelta {
    const day = at.toISOString().slice(0, 10)
    const id = `${day}-${account}`
    let d = batch.accountDayDeltas.get(id)
    if (d == null) {
        d = {day, account, extrinsics: 0, transfersIn: 0, transfersOut: 0, transferInVolume: 0n, transferOutVolume: 0n, feeTreasury: 0n, feeMiner: 0n, tip: 0n}
        batch.accountDayDeltas.set(id, d)
    }
    return d
}

export function accumulateDay(batch: BatchData, block: Block, at: Date, header: RuntimeCtx, delta: Omit<DayDelta, 'tsFirst' | 'tsLast' | 'difficultyClose' | 'blocks' | 'rewards' | 'minerFees' | 'header'>): void {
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
            feeMiner: 0n,
            tip: 0n,
            evmFees: 0n,
            substrateFees: 0n,
            referendaNew: 0,
            rewards: 0n,
            minerFees: 0n,
            tsFirst: at,
            tsLast: at,
            difficultyClose: block.difficulty,
            header,
        }
        batch.dayDeltas.set(day, d)
    }
    d.blocks += 1
    d.extrinsicsSigned += delta.extrinsicsSigned
    d.transfers += delta.transfers
    d.transferVolume += delta.transferVolume
    d.evmTxs += delta.evmTxs
    d.fees += delta.fees
    d.feeTreasury += delta.feeTreasury
    d.feeMiner += delta.feeMiner
    d.tip += delta.tip
    d.evmFees += delta.evmFees
    d.substrateFees += delta.substrateFees
    d.referendaNew += delta.referendaNew
    d.rewards += block.reward
    d.minerFees += block.minerFees
    d.tsLast = at
    d.difficultyClose = block.difficulty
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

export async function finalizeStats(ctx: {store: any}, batch: BatchData): Promise<void> {
    if (batch.dayDeltas.size === 0) return
    const dayIds = [...batch.dayDeltas.keys()].sort()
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
    const edConst = constants.balances.existentialDeposit.v100

    const hourRows = new Map<string, HourlyStat>()
    const closingHour = new Map<string, string>()
    for (const id of [...batch.hourDeltas.keys()].sort()) {
        const {header: at, block} = batch.hourDeltas.get(id)!
        if (!inactiveIssuanceStore.is(at) || !accountStore.is(at) || !edConst.is(at)) {
            throw new Error(`unhandled spec version for issuance at block ${at.height}`)
        }
        const [issuanceInactive, issuanceTransferable] = await Promise.all([
            inactiveIssuanceStore.get(at),
            sumTransferable(at, edConst.get(at)),
        ])
        const row = new HourlyStat({
            id,
            hour: new Date(`${id}:00:00Z`),
            block,
            issuanceTransferable,
            issuanceInactive: issuanceInactive ?? inactiveIssuanceStore.getDefault(at),
        })
        hourRows.set(id, row)
        // the ids are sorted, so the last one written for a day is its close
        closingHour.set(id.slice(0, 10), id)
        batch.hours.push(row)
    }

    for (const day of dayIds) {
        const delta = batch.dayDeltas.get(day)!
        const at = delta.header
        if (!totalIssuanceStore.is(at) || !inactiveIssuanceStore.is(at) || !accountStore.is(at)) {
            throw new Error(`unhandled spec version for issuance at block ${at.height}`)
        }
        const [issuanceTotal, issuanceInactive, treasury] = await Promise.all([
            totalIssuanceStore.get(at),
            inactiveIssuanceStore.get(at),
            accountStore.get(at, treasuryAccount(at)),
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
                issuanceTotal: 0n,
                issuanceInactive: 0n,
                issuanceTransferable: 0n,
                treasuryPot: 0n,
                cumExtrinsicsSigned: cumExtrinsicsSigned,
                cumTransfers: cumTransfers,
                cumTransferVolume: cumTransferVolume,
                cumFees: cumFees,
                accountsTotal: accountsTotal,
                referendaTotal: referendaTotal,
                minersActive: 0,
                rewards: 0n,
                minerFees: 0n,
                feeTreasury: 0n,
                feeMiner: 0n,
                tip: 0n,
                evmFees: 0n,
                substrateFees: 0n,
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
        row.cumExtrinsicsSigned = cumExtrinsicsSigned + BigInt(row.extrinsicsSigned)
        row.cumTransfers = cumTransfers + BigInt(row.transfers)
        row.cumTransferVolume = cumTransferVolume + row.transferVolume
        row.cumFees = cumFees + row.fees
        // a new row starts at the previous day's total, an existing one already
        // carries what earlier batches counted for the same day
        row.accountsTotal += bornOn.get(day) ?? 0
        row.referendaTotal += delta.referendaNew
        row.minersActive += newMiners.get(day) ?? 0
        row.rewards += delta.rewards
        row.minerFees += delta.minerFees
        row.feeTreasury += delta.feeTreasury
        row.feeMiner += delta.feeMiner
        row.tip += delta.tip
        row.evmFees += delta.evmFees
        row.substrateFees += delta.substrateFees
        cumExtrinsicsSigned = row.cumExtrinsicsSigned
        cumTransfers = row.cumTransfers
        cumTransferVolume = row.cumTransferVolume
        cumFees = row.cumFees
        accountsTotal = row.accountsTotal
        referendaTotal = row.referendaTotal
        row.issuanceTotal = issuanceTotal ?? totalIssuanceStore.getDefault(at)
        row.issuanceInactive = issuanceInactive ?? inactiveIssuanceStore.getDefault(at)
        row.issuanceTransferable = hourRows.get(closingHour.get(day)!)!.issuanceTransferable
        row.treasuryPot = (treasury ?? accountStore.getDefault(at)).data.free
        batch.days.push(row)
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
}

// a day row closes on the balance at the last block of that day this batch
// holds, which a later batch reaching further into the day overwrites
export async function finalizeAccountDays(ctx: {store: any}, batch: BatchData): Promise<void> {
    bookGenesisAccounts(batch)
    if (batch.accountDayDeltas.size === 0) return
    const ids = [...batch.accountDayDeltas.keys()]
    const existing = new Map<string, AccountDay>((await ctx.store.find(AccountDay, {where: {id: In(ids)}})).map((r: AccountDay) => [r.id, r]))
    const byDay = new Map<string, string[]>()
    for (const [id, d] of batch.accountDayDeltas) byDay.set(d.day, [...(byDay.get(d.day) ?? []), id])
    const accountStore = storage.system.account.v100
    const edConst = constants.balances.existentialDeposit.v100
    for (const [day, dayIds] of byDay) {
        const at = batch.dayDeltas.get(day)!.header
        if (!accountStore.is(at) || !edConst.is(at)) throw new Error(`unhandled spec version for system accounts at block ${at.height}`)
        const infos = await accountStore.getMany(at, dayIds.map(id => batch.accountDayDeltas.get(id)!.account))
        dayIds.forEach((id, i) => {
            const d = batch.accountDayDeltas.get(id)!
            const info = infos[i] ?? accountStore.getDefault(at)
            const {free, reserved, frozen} = info.data
            const row =
                existing.get(id) ??
                new AccountDay({
                    id,
                    day,
                    account: new Account({id: d.account}),
                    extrinsics: 0,
                    transfersIn: 0,
                    transfersOut: 0,
                    transferInVolume: 0n,
                    transferOutVolume: 0n,
                    fees: 0n,
                    feeTreasury: 0n,
                    feeMiner: 0n,
                    tip: 0n,
                })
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
            row.feeMiner += d.feeMiner
            row.tip += d.tip
            row.fees = row.feeTreasury + row.feeMiner + row.tip
            batch.accountDays.push(row)
            const feeDelta = d.feeTreasury + d.feeMiner + d.tip
            if (feeDelta > 0n) {
                const a = batch.accounts.get(d.account)!
                a.feeTreasuryPaid += d.feeTreasury
                a.feeMinerPaid += d.feeMiner
                a.tipPaid += d.tip
                a.feesPaid += feeDelta
            }
        })
    }
}

// genesis endows accounts without a single event, so each one opens on the
// first dated day the way the account total counts it
function bookGenesisAccounts(batch: BatchData): void {
    if (batch.blocks[0]?.height !== 0) return
    const first = batch.blocks.find(b => b.timestamp != null)
    if (first == null) throw new Error('the genesis batch holds no dated block')
    for (const a of batch.accounts.values()) if (a.firstSeenBlock === 0) accountDay(batch, first.timestamp!, a.id)
}
