import type {Block as BlockData} from '@subsquid/substrate-processor'
import {In} from 'typeorm'
import {BatchData} from './batch'
import {isContractCode, type EvmEra} from './evm'
import type {EvmState} from './evmState'
import {Contract, ContractCaller, ContractCallerDay, ContractDayStat, ContractMethodDay, EvmTransaction, Extrinsic} from './model'
import {originOf, type Ctx, type Fields} from './processor'
import {toAddress} from './revive'
import {events} from './types'

export interface ContractDeployEvent {
    address: string
    deployer: string | null
    deployTx: EvmTransaction | null
    block: number
    timestamp: Date
    day: string
}

export interface ContractCallEvent {
    contract: string
    caller: string | null
    selector: string | null
    failed: boolean
    gasUsed: bigint
    fee: bigint
    block: number
    timestamp: Date
    day: string
}

export interface BlockContractTotals {
    calls: number
    deployed: number
    gasUsed: bigint
    fees: bigint
}

const extrinsicFee = (x: Extrinsic): bigint => x.minerFee + x.treasuryFee + x.validatorPotFee + (x.tip ?? 0n)

export function calldataSelector(raw: unknown): string | null {
    if (typeof raw !== 'string' || !raw.startsWith('0x') || raw.length < 10) return null
    return raw.slice(0, 10).toLowerCase()
}

function soleCallInExtrinsic(extrinsic: Extrinsic, addressLen: number): boolean {
    if (addressLen === 0) return true
    const leaves = extrinsic.leafCalls as {count?: number}[] | null | undefined
    return Array.isArray(leaves) && leaves.length === 1 && leaves[0].count === 1
}

// runs after mapBlock settles extrinsic fees so both EVM txs and standalone
// Revive.call extrinsics carry their final fee shares and tip
export async function collectBlockContracts(
    batch: BatchData,
    b: BlockData<Fields>,
    era: EvmEra,
    at: Date,
    evmBefore: number,
    stateAt: (header: BlockData<Fields>['header']) => Promise<EvmState>
): Promise<BlockContractTotals> {
    const day = at.toISOString().slice(0, 10)
    const blockTxs = batch.evmTxs.slice(evmBefore)
    const deploysBefore = batch.contractDeploys.length
    let deployed = 0

    if (era === 'frontier') {
        const seen = new Set<string>()
        for (const tx of blockTxs) {
            if (tx.to != null || !tx.success || tx.contractAddress == null) continue
            batch.contractDeploys.push({address: tx.contractAddress, deployer: tx.from, deployTx: tx, block: b.header.height, timestamp: at, day})
            seen.add(tx.contractAddress)
            deployed += 1
        }
        for (const ev of b.events) {
            if (ev.name !== 'EVM.Created') continue
            const addr = typeof ev.args?.address === 'string' ? ev.args.address.toLowerCase() : null
            if (addr == null || seen.has(addr)) continue
            const callName = ev.call?.name
            const deployer =
                (callName === 'EVM.create' || callName === 'EVM.create2') && typeof ev.call?.args?.source === 'string'
                    ? ev.call.args.source.toLowerCase()
                    : null
            batch.contractDeploys.push({address: addr, deployer, deployTx: null, block: b.header.height, timestamp: at, day})
            seen.add(addr)
            deployed += 1
        }
    } else {
        const txByContract = new Map<string, EvmTransaction>()
        for (const tx of blockTxs) if (tx.contractAddress != null) txByContract.set(tx.contractAddress, tx)
        for (const ev of b.events) {
            if (ev.name !== 'Revive.Instantiated') continue
            if (!events.revive.instantiated.v10200.is(ev)) throw new Error(`unhandled Revive.Instantiated shape at block ${b.header.height}`)
            const {deployer, contract} = events.revive.instantiated.v10200.decode(ev)
            const addr = contract.toLowerCase()
            batch.contractDeploys.push({
                address: addr,
                deployer: deployer.toLowerCase(),
                deployTx: txByContract.get(addr) ?? null,
                block: b.header.height,
                timestamp: at,
                day,
            })
            deployed += 1
        }
    }
    for (let i = deploysBefore; i < batch.contractDeploys.length; i++) {
        const dep = batch.contractDeploys[i]
        batch.touchEvm(dep.address, dep.block, 0)
        if (dep.deployer != null) batch.touchEvm(dep.deployer, dep.block, 0)
    }

    const candidates: {contract: string; caller: string | null; selector: string | null; failed: boolean; gasUsed: bigint; fee: bigint}[] = []
    for (const tx of blockTxs) {
        if (tx.to == null) continue
        candidates.push({
            contract: tx.to,
            caller: tx.from,
            selector: calldataSelector(tx.inputSelector),
            failed: !tx.success,
            gasUsed: tx.gasUsed,
            fee: extrinsicFee(tx.extrinsic),
        })
    }
    for (const call of b.calls) {
        if (era === 'revive' && (call.name === 'Revive.call' || call.name === 'Revive.eth_call')) {
            if (call.extrinsic?.call?.name === 'Revive.eth_transact') continue
            const dest = call.args?.dest
            if (typeof dest !== 'string' || !dest.startsWith('0x')) throw new Error(`unhandled ${call.name} dest at block ${b.header.height}`)
            const origin = originOf(call)
            const x = call.extrinsic != null ? batch.extrinsicById.get(call.extrinsic.id) : undefined
            const fee = x != null && soleCallInExtrinsic(x, call.address.length) ? extrinsicFee(x) : 0n
            const contract = dest.toLowerCase()
            const caller = origin != null ? toAddress(origin) : null
            batch.touchEvm(contract, b.header.height, 0)
            if (caller != null) batch.touchEvm(caller, b.header.height, 0)
            candidates.push({
                contract,
                caller,
                selector: calldataSelector(call.args?.data),
                failed: !call.success,
                gasUsed: 0n,
                fee,
            })
        } else if (era === 'frontier' && call.name === 'EVM.call') {
            const target = call.args?.target
            if (typeof target !== 'string' || !target.startsWith('0x')) throw new Error(`unhandled EVM.call target at block ${b.header.height}`)
            const source = call.args?.source
            const x = call.extrinsic != null ? batch.extrinsicById.get(call.extrinsic.id) : undefined
            const fee = x != null && soleCallInExtrinsic(x, call.address.length) ? extrinsicFee(x) : 0n
            const contract = target.toLowerCase()
            const caller = typeof source === 'string' ? source.toLowerCase() : null
            batch.touchEvm(contract, b.header.height, 0)
            if (caller != null) batch.touchEvm(caller, b.header.height, 0)
            candidates.push({
                contract,
                caller,
                selector: calldataSelector(call.args?.input),
                failed: !call.success,
                gasUsed: 0n,
                fee,
            })
        }
    }

    let calls = 0
    let gasUsed = 0n
    let fees = 0n
    if (candidates.length > 0) {
        const state = await stateAt(b.header)
        const targets = [...new Set(candidates.map(c => c.contract))]
        const codes = await Promise.all(targets.map(addr => state.code(addr)))
        const hasCode = new Map(targets.map((addr, i) => [addr, isContractCode(codes[i])]))
        for (const c of candidates) {
            if (!hasCode.get(c.contract)) continue
            batch.contractCalls.push({...c, block: b.header.height, timestamp: at, day})
            calls += 1
            gasUsed += c.gasUsed
            fees += c.fee
        }
    }

    return {calls, deployed, gasUsed, fees}
}

function emptyContract(id: string): Contract {
    return new Contract({
        id,
        deployer: null,
        deployTx: null,
        deployBlock: null,
        deployTimestamp: null,
        calls: 0,
        failedCalls: 0,
        callers: 0,
        activeDays: 0,
        gasUsed: 0n,
        fees: 0n,
        lastCallBlock: null,
        lastCallTimestamp: null,
    })
}

export async function finalizeContracts(ctx: Ctx, batch: BatchData): Promise<Map<string, number>> {
    const newNetworkCallers = new Map<string, number>()
    if (batch.contractDeploys.length === 0 && batch.contractCalls.length === 0) return newNetworkCallers

    const contractIds = [...new Set([...batch.contractDeploys.map(d => d.address), ...batch.contractCalls.map(c => c.contract)])]
    const dayIds = [...new Set(batch.contractCalls.map(c => `${c.day}-${c.contract}`))]
    const pairIds = [...new Set(batch.contractCalls.flatMap(c => (c.caller != null ? [`${c.contract}-${c.caller}`] : [])))]
    const callerDayIds = [...new Set(batch.contractCalls.flatMap(c => (c.caller != null ? [`${c.day}-${c.contract}-${c.caller}`] : [])))]
    const methodDayIds = [...new Set(batch.contractCalls.map(c => `${c.day}-${c.contract}-${c.selector ?? ''}`))]
    const callerAddrs = [...new Set(batch.contractCalls.flatMap(c => (c.caller != null ? [c.caller] : [])))]

    // load deployTx relation so upserting a batch containing both new and existing
    // contracts never blanks an existing contract's deploy_tx_id; keep store reads
    // sequential on the single transaction client
    const storedContracts = await ctx.store.find(Contract, {where: {id: In(contractIds)}, relations: {deployTx: true}})
    const storedDays = dayIds.length > 0 ? await ctx.store.findBy(ContractDayStat, {id: In(dayIds)}) : []
    const storedPairs = pairIds.length > 0 ? await ctx.store.findBy(ContractCaller, {id: In(pairIds)}) : []
    const storedCallerDays = callerDayIds.length > 0 ? await ctx.store.findBy(ContractCallerDay, {id: In(callerDayIds)}) : []
    const storedMethodDays = methodDayIds.length > 0 ? await ctx.store.findBy(ContractMethodDay, {id: In(methodDayIds)}) : []
    const priorCallerRows = callerAddrs.length > 0 ? await ctx.store.findBy(ContractCaller, {caller: In(callerAddrs)}) : []

    const contracts = new Map(storedContracts.map(r => [r.id, r]))
    const contractDays = new Map(storedDays.map(r => [r.id, r]))
    const contractCallers = new Map(storedPairs.map(r => [r.id, r]))
    const contractCallerDays = new Map(storedCallerDays.map(r => [r.id, r]))
    const contractMethodDays = new Map(storedMethodDays.map(r => [r.id, r]))
    const seenNetworkCallers = new Set(priorCallerRows.map(r => r.caller))

    const getContract = (id: string): Contract => {
        let row = contracts.get(id)
        if (row == null) {
            row = emptyContract(id)
            contracts.set(id, row)
        }
        return row
    }

    for (const dep of batch.contractDeploys) {
        const row = getContract(dep.address)
        if (row.deployBlock == null) {
            row.deployer = dep.deployer
            row.deployTx = dep.deployTx
            row.deployBlock = dep.block
            row.deployTimestamp = dep.timestamp
        }
    }

    for (const c of batch.contractCalls) {
        const row = getContract(c.contract)
        row.calls += 1
        if (c.failed) row.failedCalls += 1
        row.gasUsed += c.gasUsed
        row.fees += c.fee
        row.lastCallBlock = c.block
        row.lastCallTimestamp = c.timestamp

        const dayId = `${c.day}-${c.contract}`
        let dayRow = contractDays.get(dayId)
        if (dayRow == null) {
            dayRow = new ContractDayStat({id: dayId, day: c.day, contract: c.contract, calls: 0, failedCalls: 0, callers: 0, gasUsed: 0n, fees: 0n})
            contractDays.set(dayId, dayRow)
            row.activeDays += 1
        }
        dayRow.calls += 1
        if (c.failed) dayRow.failedCalls += 1
        dayRow.gasUsed += c.gasUsed
        dayRow.fees += c.fee

        const mdId = `${c.day}-${c.contract}-${c.selector ?? ''}`
        let md = contractMethodDays.get(mdId)
        if (md == null) {
            md = new ContractMethodDay({id: mdId, day: c.day, contract: c.contract, selector: c.selector, calls: 0, failedCalls: 0})
            contractMethodDays.set(mdId, md)
        }
        md.calls += 1
        if (c.failed) md.failedCalls += 1

        if (c.caller != null) {
            const pairId = `${c.contract}-${c.caller}`
            let pair = contractCallers.get(pairId)
            if (pair == null) {
                pair = new ContractCaller({id: pairId, contract: c.contract, caller: c.caller, calls: 0, firstBlock: c.block, lastBlock: c.block})
                contractCallers.set(pairId, pair)
                row.callers += 1
            }
            pair.calls += 1
            pair.lastBlock = c.block

            const cdId = `${c.day}-${c.contract}-${c.caller}`
            let cd = contractCallerDays.get(cdId)
            if (cd == null) {
                cd = new ContractCallerDay({id: cdId, day: c.day, contract: c.contract, caller: c.caller, calls: 0})
                contractCallerDays.set(cdId, cd)
                dayRow.callers += 1
            }
            cd.calls += 1

            if (!seenNetworkCallers.has(c.caller)) {
                seenNetworkCallers.add(c.caller)
                newNetworkCallers.set(c.day, (newNetworkCallers.get(c.day) ?? 0) + 1)
            }
        }
    }

    batch.contracts = [...contracts.values()]
    batch.contractDays = [...contractDays.values()]
    batch.contractCallers = [...contractCallers.values()]
    batch.contractCallerDays = [...contractCallerDays.values()]
    batch.contractMethodDays = [...contractMethodDays.values()]
    return newNetworkCallers
}
