import {BLOCK_TIME, HEAD, HEAD_TIME, numn} from '../fixtures.js'

const DAY = 86_400_000
const REWARD = 16

// a smooth swing in [-1, 1] that depends only on the day and the series, so every story draws the same curve
const swing = (day, salt) => Math.sin(day * 0.9 + salt) * 0.6 + Math.sin(day * 2.3 + salt * 3) * 0.4

// treasury payouts as [days before the newest day, amount]
const SPENDS = [
    [50, numn(120_000)],
    [12, numn(250_000)],
]

// one DailyStat per UTC day of a chain whose newest block is height head, oldest day first
export function chainDays(head = HEAD) {
    const genesis = HEAD_TIME - head * BLOCK_TIME * 1000
    const first = Math.floor(genesis / DAY) * DAY
    const count = Math.floor((HEAD_TIME - first) / DAY) + 1
    let cumBlocks = 0
    let cumExtrinsics = 0n
    let cumTransfers = 0n
    let cumVolume = 0n
    let cumFees = 0n
    let cumContractCalls = 0n
    let contractsTotal = 0
    let cumContractCallGas = 0n
    let cumContractCallFees = 0n
    let cumContractCallers = 0
    let accounts = 12
    return Array.from({length: count}, (_, d) => {
        const start = Math.max(first + d * DAY, genesis)
        const end = Math.min(first + (d + 1) * DAY, HEAD_TIME)
        const share = (end - start) / DAY
        const blocks = Math.max(1, Math.round(((end - start) / 1000 / BLOCK_TIME) * (1 - 0.03 * swing(d, 0))))
        const extrinsicsSigned = Math.round((250 + 9 * d) * (1 + 0.25 * swing(d, 2)) * share)
        const transfers = Math.round((90 + 3 * d) * (1 + 0.3 * swing(d, 3)) * share)
        const transferVolume = numn(transfers * (900 + 400 * swing(d, 4)))
        const evmTxs = Math.max(0, Math.round((8 + 0.4 * d) * (1 + 0.5 * swing(d, 5)) * share))
        const spent = SPENDS.filter(([back]) => count - 1 - d <= back).reduce((sum, [, amount]) => sum + BigInt(amount), 0n)
        const treasury = String(BigInt(numn(549_600_000 + 6_000 * d)) - spent)
        const substrateFeesBig = BigInt(numn(extrinsicsSigned * 0.0105))
        const evmFeesBig = BigInt(numn(evmTxs * 0.021))
        const totalFeesBig = substrateFeesBig + evmFeesBig
        const tipBig = d % 5 === 0 && totalFeesBig > 10n ** 17n ? 5n * 10n ** 16n : 0n
        const baseFeeBig = totalFeesBig - tipBig
        const feeMinerBig = baseFeeBig / 5n
        const feeTreasuryBig = baseFeeBig - feeMinerBig
        const fees = String(totalFeesBig)
        cumBlocks += blocks
        cumExtrinsics += BigInt(extrinsicsSigned)
        cumTransfers += BigInt(transfers)
        cumVolume += BigInt(transferVolume)
        cumFees += BigInt(fees)
        accounts += Math.max(0, Math.round(14 * (1 + 0.5 * swing(d, 7)) * share))
        const issuanceTotal = numn(586_500_000 + REWARD * cumBlocks)
        const lockedBig = BigInt(numn(9_000_000 + 30_000 * d))
        const reservedBig = BigInt(numn(12_000 + 40 * d))
        const frozenBig = lockedBig - reservedBig + BigInt(numn(2_000))
        const frontier = d < Math.floor(count / 2)
        const baseFeeClose =
            d === 0
                ? '875506000000'
                : frontier
                  ? String(BigInt(Math.round((500 + 45 * (1 + swing(d, 9))) * 1_000)) * 1_000_000n)
                  : String(BigInt(Math.round((360 + 25 * (1 + swing(d, 9))) * 1_000)) * 1_000_000n)
        const feeMultiplierClose =
            d === 0
                ? '999968755192927531'
                : frontier
                  ? String(BigInt(Math.round((0.1 + 0.02 * (1 + swing(d, 10))) * 1_000_000)) * 10n ** 12n)
                  : String(BigInt(Math.round((1000 + 25 * (1 + swing(d, 10))) * 1_000)) * 10n ** 15n)
        const weightMaxRefTime = String(BigInt(blocks) * 2_000_000_000_000n)
        const weightMandatoryRefTime = String(BigInt(blocks) * 4_728_115_504n)
        const weightNormalRefTime = String(BigInt(Math.round(blocks * (28_000_000_000 + 18_000_000_000 * (1 + swing(d, 11))) * (d % 17 === 0 ? 3.5 : 1))))
        const weightOperationalRefTime = String(BigInt(Math.round(blocks * (2_200_000_000 + 1_400_000_000 * (1 + swing(d, 12))))))
        const blockSizeMax = String(BigInt(blocks) * 5_242_880n)
        const blockSize = String(BigInt(blocks) * BigInt(4_200 + Math.round(1_800 * (1 + swing(d, 14)))) + BigInt(extrinsicsSigned) * 600n + BigInt(evmTxs) * 1_000n)
        const evmGasUsed = String(BigInt(evmTxs) * BigInt(52_000 + Math.round(28_000 * (1 + swing(d, 13)))))
        const contractCalls = Math.max(0, Math.round(evmTxs * 0.75 + (d % 4 === 0 ? 2 : 0)))
        const contractsDeployed = d === 0 ? 1 : d % 7 === 0 ? 2 : d % 4 === 0 ? 1 : 0
        const contractCallGasBig = BigInt(contractCalls) * BigInt(48_000 + Math.round(22_000 * (1 + swing(d, 15))))
        const contractCallFeesBig = BigInt(numn(contractCalls * 0.018))
        cumContractCalls += BigInt(contractCalls)
        contractsTotal += contractsDeployed
        cumContractCallGas += contractCallGasBig
        cumContractCallFees += contractCallFeesBig
        if (contractCalls > 0) cumContractCallers += Math.max(1, Math.round(1 + (d % 3)))
        const difficultyClose = Math.round(3.6e9 * (1 + 0.004 * d) * (1 + 0.04 * swing(d, 1)))
        const difficultyAvg = Math.round(difficultyClose * (1 + 0.05 * swing(d, 16)))
        const difficultySpan = Math.round(difficultyAvg * (0.18 + 0.22 * Math.abs(swing(d, 17))))
        const difficultyMin = Math.max(1, Math.min(difficultyClose, difficultyAvg - Math.round(difficultySpan * 0.75)))
        const difficultyMax = Math.max(difficultyClose, difficultyAvg + difficultySpan)
        const difficultySum = String(BigInt(difficultyAvg) * BigInt(blocks))
        const date = new Date(first + d * DAY).toISOString()
        return {
            id: date.slice(0, 10),
            date,
            blocks,
            extrinsicsSigned,
            transfers,
            transferVolume,
            evmTxs,
            fees,
            tsFirst: new Date(start).toISOString(),
            tsLast: new Date(end).toISOString(),
            issuanceTotal,
            totalBondedEscrow: numn(200_000 * (2 + Math.floor(d / 15))),
            issuanceInactive: treasury,
            issuanceTransferable: String(BigInt(issuanceTotal) - lockedBig),
            issuanceReserved: String(reservedBig),
            issuanceFrozen: String(frozenBig),
            lockedAccounts: 520 + (d % 15),
            reservedAccounts: 45 + (d % 12),
            treasuryPot: treasury,
            cumExtrinsicsSigned: String(cumExtrinsics),
            cumTransfers: String(cumTransfers),
            cumTransferVolume: String(cumVolume),
            cumFees: String(cumFees),
            difficultyClose: String(difficultyClose),
            difficultySum,
            difficultyMin: String(difficultyMin),
            difficultyMax: String(difficultyMax),
            baseFeeClose,
            feeMultiplierClose,
            accountsTotal: accounts,
            accountsActive: Math.max(1, Math.min(accounts, Math.round((45 + 1.2 * d) * (1 + 0.3 * swing(d, 8)) * Math.min(1, share * 4)))),
            referendaTotal: Math.min(12, Math.floor(d / 9)),
            minersActive: Math.max(1, Math.round((22 + 6 * swing(d, 6)) * Math.min(1, share * 4))),
            rewards: numn(REWARD * blocks),
            validatorPotRewards: '0',
            feeValidatorPot: '0',
            minerFees: String(feeMinerBig + tipBig),
            feeTreasury: String(feeTreasuryBig),
            feeMiner: String(feeMinerBig),
            tip: String(tipBig),
            evmFees: String(evmFeesBig),
            substrateFees: String(substrateFeesBig),
            weightNormalRefTime,
            weightOperationalRefTime,
            weightMandatoryRefTime,
            weightMaxRefTime,
            blockSize,
            blockSizeMax,
            evmGasUsed,
            contractCalls,
            cumContractCalls: String(cumContractCalls),
            contractsDeployed,
            contractsTotal,
            contractCallGas: String(contractCallGasBig),
            cumContractCallGas: String(cumContractCallGas),
            contractCallFees: String(contractCallFeesBig),
            cumContractCallFees: String(cumContractCallFees),
            cumContractCallers,
        }
    })
}

// the mainnet fixture chain, genesis about 116 days before the head
export const DAILY = chainDays()

export function palletDaysFor(days) {
    const out = []
    days.forEach((day, d) => {
        const push = (pallet, calls) => {
            if (calls > 0) out.push({id: `${day.id}-${pallet}`, day: day.id, pallet, calls})
        }
        push('Timestamp', day.blocks)
        push('Balances', Math.max(1, day.transfers + Math.round(day.extrinsicsSigned * 0.55)))
        if (day.evmTxs > 0) push(d < Math.floor(days.length / 2) ? 'Ethereum' : 'Revive', day.evmTxs)
        push('ConvictionVoting', d % 3 === 0 ? 4 + (d % 5) : 1 + (d % 3))
        if (d % 4 === 0) push('Referenda', 1 + (d % 2))
        push('Identity', d % 2 === 0 ? 3 + (d % 4) : 1)
        push('Utility', Math.max(1, Math.round(day.extrinsicsSigned * 0.2)))
        if (d % 5 === 0) push('Proxy', 2 + (d % 3))
        if (d % 7 === 0) push('Treasury', 1 + (d % 2))
        if (d % 11 === 0) push('Bounties', 1)
        push('ImOnline', Math.max(1, Math.round(day.blocks * 0.06)))
        if (d % 3 === 1) push('Vesting', 2 + (d % 4))
    })
    return out
}

export const PALLET_DAYS = palletDaysFor(DAILY)

const weekStart = day => {
    const offset = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
    return new Date(Date.parse(`${day}T00:00:00Z`) - offset * DAY).toISOString().slice(0, 10)
}

export function activeAccountPeriodsFor(days) {
    const groups = new Map()
    const add = (granularity, period, count) => {
        const id = `${granularity}-${period}`
        let g = groups.get(id)
        if (!g) groups.set(id, (g = {id, granularity, period, max: 0, sum: 0}))
        if (count > g.max) g.max = count
        g.sum += count
    }
    for (const day of days) {
        add('week', weekStart(day.id), day.accountsActive)
        add('month', day.id.slice(0, 7), day.accountsActive)
    }
    return [...groups.values()].map(({id, granularity, period, max, sum}) => ({
        id,
        granularity,
        period,
        accountsActive: max + Math.round((sum - max) * (granularity === 'week' ? 0.35 : 0.2)),
    }))
}

export const ACTIVE_ACCOUNT_PERIODS = activeAccountPeriodsFor(DAILY)

export function lockDaysFor(days) {
    const out = []
    days.forEach((day, d) => {
        const locked = BigInt(day.issuanceTotal) - BigInt(day.issuanceTransferable)
        const vesting = (locked * 92n) / 100n
        const pyconvot = (locked * 16n) / 100n
        if (vesting > 0n) out.push({id: `${day.id}-vesting`, day: day.id, lockId: 'vesting', amount: String(vesting), accounts: 500 + (d % 10)})
        if (pyconvot > 0n) out.push({id: `${day.id}-pyconvot`, day: day.id, lockId: 'pyconvot', amount: String(pyconvot), accounts: 20 + (d % 8)})
    })
    return out
}

export const LOCK_DAYS = lockDaysFor(DAILY)
