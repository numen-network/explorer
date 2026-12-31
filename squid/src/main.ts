import {BlockHeader, Block as BlockData, Call as CallData, Event as EventData, Extrinsic as ExtrinsicData} from '@subsquid/substrate-processor'
import {TypeormDatabase} from '@subsquid/typeorm-store'
import type {Runtime} from '@subsquid/substrate-runtime'
import {toJSON} from '@subsquid/util-internal-json'
import pLimit from 'p-limit'
import {In, LessThanOrEqual} from 'typeorm'
import {Account, Block, Call, CallKind, ChainInfo, Delegation, Event, EventKind, EvmAddress, EvmTransaction, Extrinsic, IdentityJudgement, LockDayStat, MeshTopology, MinedObject, ProxyRelation, Token, Transfer, TreasuryPayoutRole} from './model'
import {constants, events, storage} from './types'
import type {RuntimeCtx} from './types/support'
import {BatchData} from './batch'
import {missingCalls, type CallNode} from './callTree'
import {parsePowDigest} from './digest'
import {Deposit, feeShares} from './fees'
import {fetchObj, parseMesh} from './objects'
import {evmEra, isContractCode} from './evm'
import {evmStateAt, type EvmState} from './evmState'
import {mapFrontierEvm, parseEvmBlockHash} from './frontier'
import {mapReviveEvm, reviveBlockHash, reviveEvmAddresses} from './revive'
import {finalizeApprovals} from './approvals'
import {collectBlockContracts, finalizeContracts} from './contracts'
import {finalizeNfts} from './nfts'
import {finalizeTokens} from './tokens'
import {Ctx, Fields, originOf, processor, rpc} from './processor'
import {collectGovEvent, finalizeGovernance, movedDelegates, refreshDelegates, syncReferendumVotes, syncVoterStats, totalAccountVotes} from './governance'
import {finalizeValidators, isRewardPayment, seedGenesisValidators, bondedEscrowAt, stakingInfo, validatorPotAccount} from './validators'
import {collectAnnotationCall, collectAnnotationEvent, finalizeAnnotations, finalizeRegistrars, refreshPrime, seedGenesisVesting} from './annotations'
import {collectMultisigCall, collectMultisigEvent, finalizeMultisig, refreshMultisigs} from './multisig'
import {collectBountyCall, collectBountyEvent, finalizeBounties} from './bounties'
import {accountDay, accumulateDay, finalizeAccountDays, finalizeStats, lockId, STORAGE_PAGE, transferable, treasuryAccount} from './stats'
import {bookPair, finalizeTokenTransferPairs, finalizeTransferPairs} from './pairs'
import {readBatchTracks} from './tracks'
import {readNewRuntimeVersions} from './runtimeVersions'
import {collectUsernameEvent, finalizeUsernames, persistUsernames} from './usernames'

const OBJECT_FETCH_CONCURRENCY = 8
const BALANCE_EVENT_ACCOUNTS = ['who', 'account', 'from', 'to', 'source', 'dest']

let chainProps: {name: string; symbol: string; decimals: number; ss58: number} | undefined

processor.run(new TypeormDatabase({supportHotBlocks: true}), async ctx => {
    if (ctx.blocks.length === 0) return
    await ctx.store.upsert(await readNewRuntimeVersions(ctx.store, ctx.blocks.map(b => b.header), rpc))
    const {tracks, params} = readBatchTracks(ctx.blocks.map(b => b.header))
    await ctx.store.upsert(tracks)
    await ctx.store.upsert(params)
    const [finalizedHeight, rawBlocks] = await Promise.all([
        fetchFinalizedHeight().then(n => settledFinality(ctx, n)),
        rpc.batchCall<{block: {extrinsics: string[]}} | null>(ctx.blocks.map(b => ({method: 'chain_getBlock', params: [b.header.hash]}))),
    ])
    const batch = new BatchData()
    const firstHeight = ctx.blocks[0].header.height
    const prevBlock = firstHeight > 0 ? await ctx.store.findOne(Block, {where: {height: firstHeight - 1}}) : undefined
    const cum: BlockCum = {
        signed: prevBlock?.cumExtrinsicsSigned ?? 0n,
        transfers: prevBlock?.cumTransfers ?? 0n,
        evmTxs: prevBlock?.cumEvmTxs ?? 0n,
    }
    const lastHeader = ctx.blocks[ctx.blocks.length - 1].header
    for (let i = 0; i < ctx.blocks.length; i++) {
        const raw = rawBlocks[i]?.block
        if (raw == null) throw new Error(`missing raw block at ${ctx.blocks[i].header.height}`)
        await mapBlock(batch, ctx.blocks[i], raw.extrinsics, finalizedHeight, cum)
    }
    if (ctx.blocks[0].header.height === 0) {
        await seedGenesisBalances(batch, ctx.blocks[0].header)
        await seedGenesisVesting(batch, ctx.blocks[0].header)
        await seedGenesisValidators(batch, ctx.blocks[0].header)
    }
    let evmState: Promise<EvmState> | undefined
    const getEvmState = () => (evmState ??= evmStateAt(rpc, lastHeader))
    await fetchObjects(ctx, batch)
    await finalizeTokens(ctx, batch, lastHeader, getEvmState, h => evmStateAt(rpc, h), createTxs, OBJECT_FETCH_CONCURRENCY)
    await finalizeNfts(ctx, batch, getEvmState, createTxs)
    await finalizeApprovals(ctx, batch, getEvmState, OBJECT_FETCH_CONCURRENCY)
    await finalizeReserves(ctx, batch)
    await finalizeTokenTransferPairs(ctx, batch)
    await finalizeEvmAddresses(ctx, batch, getEvmState)
    await finalizeGovernance(ctx, batch, lastHeader, rpc)
    await finalizeMultisig(batch, lastHeader, ctx.store)
    await finalizeBounties(batch, lastHeader, ctx.store)
    await finalizeValidators(ctx, batch)
    await finalizeRegistrars(batch, lastHeader, ctx.store)
    await finalizeUsernames(batch, lastHeader, ctx.store)
    await refreshPrime(batch, lastHeader, ctx.store)
    await finalizeAccounts(ctx, batch, lastHeader)
    accruePayouts(batch)
    await totalAccountVotes(ctx, batch)
    await finalizeTransferPairs(ctx, batch)
    const newlyActive = await finalizeAccountDays(ctx, batch)
    const newContractCallers = await finalizeContracts(ctx, batch)
    await finalizeStats(ctx, batch, newlyActive, newContractCallers)
    await finalizeAnnotations(batch, lastHeader, ctx.store)
    await finalizeKinds(ctx, batch)
    await persist(ctx, batch)
    await markFinalized(ctx, finalizedHeight)
    await refreshChainInfo(ctx, lastHeader, batch.blocks[batch.blocks.length - 1], finalizedHeight)
})

interface BlockCum {
    signed: bigint
    transfers: bigint
    evmTxs: bigint
}

async function mapBlock(batch: BatchData, b: BlockData<Fields>, rawExtrinsics: string[], finalizedHeight: number, cum: BlockCum): Promise<void> {
    const h = b.header
    if (rawExtrinsics.length !== b.extrinsics.length) throw new Error(`block ${h.height} extrinsic count mismatch`)
    const engine = constants.poscan.engine.v100
    if (!engine.is(h)) throw new Error(`unhandled Poscan.Engine shape at block ${h.height}`)
    const logs = h.digest?.logs ?? []
    const {author, seal} = parsePowDigest(logs, Buffer.from(engine.get(h).slice(2), 'hex'))
    if (h.height > 0 && !seal) throw new Error(`block ${h.height} has no pow seal`)
    const era = evmEra(h)
    const evmHash = era === 'frontier' ? parseEvmBlockHash(logs) : await reviveBlockHash(h)
    if (h.height > 0 && !evmHash) throw new Error(`block ${h.height} has no ${era} block hash`)
    if (era === 'revive' && h.height > 0 && evmEra(h.getParent()) === 'frontier') batch.reviveFrom = h.height
    // the processor reports a block with no Timestamp.set inherent as 0
    const timestamp = h.timestamp ? new Date(h.timestamp) : null
    if (h.height > 0 && !timestamp) throw new Error(`block ${h.height} has no timestamp inherent`)
    const [difficulty, balances, weight] = await Promise.all([currentDifficulty(h), balanceSnapshot(h), currentBlockWeight(h)])
    const extLengths = rawExtrinsics.map(hexByteLength)
    const miner = author ? batch.touch(author, h.height) : undefined
    if (miner != null) miner.lastMinedTimestamp = timestamp
    const block = new Block({
        id: h.id,
        height: h.height,
        hash: h.hash,
        evmHash,
        parentHash: h.parentHash,
        timestamp,
        specVersion: h._runtime.specVersion,
        author: miner,
        difficulty,
        reward: 0n,
        validatorPotReward: 0n,
        minerFees: 0n,
        treasuryFees: 0n,
        validatorPotFees: 0n,
        ...balances,
        nonce: seal?.nonce,
        workHash: seal?.work,
        finalized: h.height <= finalizedHeight,
        extrinsicCount: b.extrinsics.length,
        eventCount: b.events.length,
        size: encodedBlockSize(h.height, logs, extLengths),
        weightNormalRefTime: weight.normal.refTime,
        weightNormalProofSize: weight.normal.proofSize,
        weightOperationalRefTime: weight.operational.refTime,
        weightOperationalProofSize: weight.operational.proofSize,
        weightMandatoryRefTime: weight.mandatory.refTime,
        weightMandatoryProofSize: weight.mandatory.proofSize,
        logs,
        cumExtrinsicsSigned: cum.signed,
        cumTransfers: cum.transfers,
        cumEvmTxs: cum.evmTxs,
    })
    batch.blocks.push(block)
    // only genesis goes undated, and it has no extrinsics, events or day to book
    if (timestamp == null) return
    const transfersBefore = batch.transfers.length
    const evmBefore = batch.evmTxs.length
    for (const ext of b.extrinsics) mapExtrinsic(batch, block, ext, extLengths[ext.index])
    mapCalls(batch, block, b.calls, b.events, h._runtime)
    for (const call of b.calls) {
        if (!call.success) continue
        if (call.name.startsWith('Multisig.') && call.extrinsic != null) collectMultisigCall(batch, call.name, call.args, call.extrinsic.id)
        const origin = originOf(call)
        if (origin == null) continue
        if (call.name.startsWith('Identity.') || call.name.startsWith('Proxy.')) collectAnnotationCall(batch, call.name, call.args, origin, h.height, h)
        else if (call.name.startsWith('ChildBounties.')) collectBountyCall(batch, call.name, call.args, h.height)
    }
    const validatorPot = validatorPotAccount(h)
    const recipients = {author, treasury: treasuryAccount(h), validatorPot}
    for (const ev of b.events) mapEvent(batch, block, timestamp, ev, author, validatorPot)
    const deposits = depositsByExtrinsic(b.events)
    if (era === 'frontier') await mapFrontierEvm(batch, b, block, timestamp)
    else await mapReviveEvm(batch, b, block, timestamp, {...recipients, deposits})
    const evmExtrinsics = new Set<string>()
    let evmGasUsed = 0n
    for (let i = evmBefore; i < batch.evmTxs.length; i++) {
        evmExtrinsics.add(batch.evmTxs[i].extrinsic.id)
        evmGasUsed += batch.evmTxs[i].gasUsed
    }
    let transferVolume = 0n
    for (let i = transfersBefore; i < batch.transfers.length; i++) transferVolume += batch.transfers[i].amount
    let fees = 0n
    let feeTreasury = 0n
    let feeMiner = 0n
    let tipTotal = 0n
    let evmFees = 0n
    let substrateFees = 0n
    let signed = 0
    for (const ext of b.extrinsics) {
        const x = batch.extrinsicById.get(ext.id)!
        if (!x.dispatchClass) throw new Error(`extrinsic ${x.id} has no dispatchInfo event`)
        const tip = x.tip ?? 0n
        if (x.fee != null && x.fee > 0n) {
            const shares = feeShares(x.id, tip, deposits.get(ext.index) ?? [], recipients)
            x.minerFee += shares.miner
            x.treasuryFee += shares.treasury
            x.validatorPotFee += shares.validatorPot
        }
        const payer = batch.feePayers.get(x.id)
        if (payer != null) {
            const d = accountDay(batch, timestamp, payer)
            d.feeTreasury += x.treasuryFee
            d.feeValidatorPot += x.validatorPotFee
            d.feeMiner += x.minerFee
            d.tip += tip
        }
        const total = x.minerFee + x.treasuryFee + x.validatorPotFee + tip
        block.minerFees += x.minerFee + tip
        block.treasuryFees += x.treasuryFee
        block.validatorPotFees += x.validatorPotFee
        fees += total
        feeTreasury += x.treasuryFee
        feeMiner += x.minerFee
        tipTotal += tip
        if (evmExtrinsics.has(x.id)) evmFees += total
        else substrateFees += total
        if (x.signer != null) signed += 1
    }
    const transfersAdded = batch.transfers.length - transfersBefore
    const evmAdded = batch.evmTxs.length - evmBefore
    cum.signed += BigInt(signed)
    cum.transfers += BigInt(transfersAdded)
    cum.evmTxs += BigInt(evmAdded)
    block.cumExtrinsicsSigned = cum.signed
    block.cumTransfers = cum.transfers
    block.cumEvmTxs = cum.evmTxs
    const contractTotals = await collectBlockContracts(batch, b, era, timestamp, evmBefore, h => evmStateAt(rpc, h))
    const limits = blockLimits(h)
    accumulateDay(batch, block, timestamp, h, {
        extrinsicsSigned: signed,
        transfers: transfersAdded,
        transferVolume,
        evmTxs: evmAdded,
        fees,
        feeTreasury,
        feeValidatorPot: block.validatorPotFees,
        feeMiner,
        tip: tipTotal,
        evmFees,
        substrateFees,
        weightMaxRefTime: limits.maxRefTime,
        blockSizeMax: limits.maxLength,
        evmGasUsed,
        contractCalls: contractTotals.calls,
        contractsDeployed: contractTotals.deployed,
        contractCallGas: contractTotals.gasUsed,
        contractCallFees: contractTotals.fees,
        referendaNew: b.events.reduce((n, ev) => n + (ev.name === 'Referenda.Submitted' ? 1 : 0), 0),
    })
}

function depositsByExtrinsic(evs: EventData<Fields>[]): Map<number, Deposit[]> {
    const out = new Map<number, Deposit[]>()
    for (const ev of evs) {
        if (ev.extrinsicIndex == null || !events.balances.deposit.v100.is(ev)) continue
        let list = out.get(ev.extrinsicIndex)
        if (list == null) out.set(ev.extrinsicIndex, (list = []))
        list.push(events.balances.deposit.v100.decode(ev))
    }
    return out
}

// runs after the tokens, so a pair whose first mint is in this batch is already one
async function finalizeReserves(ctx: Ctx, batch: BatchData): Promise<void> {
    if (batch.reserves.size === 0) return
    const tokens = new Map(batch.tokens.map(t => [t.id, t]))
    const unseen = [...batch.reserves.keys()].filter(id => !tokens.has(id))
    if (unseen.length > 0) for (const t of await ctx.store.findBy(Token, {id: In(unseen)})) if (t.token0 != null) batch.tokens.push(t)
    for (const t of batch.tokens) {
        const r = batch.reserves.get(t.id)
        if (r != null && t.token0 != null) Object.assign(t, r)
    }
}

// a batch counts its own blocks only, so its counts add onto the stored ones.
// at a revive upgrade every stored row is re-checked since precompile code and
// EIP-7702 delegations change without a transaction touching them
async function finalizeEvmAddresses(ctx: Ctx, batch: BatchData, getEvmState: () => Promise<EvmState>): Promise<void> {
    if (batch.evmAddresses.size === 0 && batch.reviveFrom == null) return
    // load deployTx relation so upserting a batch containing both new and existing
    // addresses never blanks an existing address's deploy_tx_id
    const stored =
        batch.reviveFrom != null
            ? await ctx.store.find(EvmAddress, {relations: {deployTx: true}})
            : await ctx.store.find(EvmAddress, {where: {id: In([...batch.evmAddresses.keys()])}, relations: {deployTx: true}})
    for (const row of stored) {
        const draft = batch.evmAddresses.get(row.id)
        if (draft != null) {
            row.txCount += draft.txCount
            row.firstSeenBlock = Math.min(row.firstSeenBlock, draft.firstSeenBlock)
            row.lastActiveBlock = draft.lastActiveBlock ?? row.lastActiveBlock
        }
        batch.evmAddresses.set(row.id, row)
    }
    if (batch.evmAddresses.size === 0) return
    for (const dep of batch.contractDeploys) {
        const row = batch.evmAddresses.get(dep.address)
        if (row == null) continue
        if (row.creator == null && dep.deployer != null) row.creator = dep.deployer
        if (row.deployTx == null && dep.deployTx != null) row.deployTx = dep.deployTx
    }
    const state = await getEvmState()
    const limit = pLimit(OBJECT_FETCH_CONCURRENCY)
    await Promise.all(
        [...batch.evmAddresses.values()].map(row =>
            limit(async () => {
                row.isContract = isContractCode(await state.code(row.id))
            })
        )
    )
}

// a create tx names the contract it made, but a token only surfaces at its
// first transfer, which can be many batches later or in this very batch
async function createTxs(ctx: Ctx, batch: BatchData, ids: string[]): Promise<Map<string, EvmTransaction>> {
    const out = new Map<string, EvmTransaction>()
    if (ids.length === 0) return out
    const want = new Set(ids)
    for (const tx of batch.evmTxs) {
        if (tx.contractAddress != null && want.has(tx.contractAddress)) out.set(tx.contractAddress, tx)
    }
    for (const tx of await ctx.store.find(EvmTransaction, {where: {contractAddress: In(ids)}, relations: {block: true}})) {
        if (tx.contractAddress != null) out.set(tx.contractAddress, tx)
    }
    return out
}

function mapExtrinsic(batch: BatchData, block: Block, ext: ExtrinsicData<Fields>, length: number): void {
    const [pallet, method] = splitName(ext.call?.name)
    const signer = signerOf(ext)
    const e = new Extrinsic({
        id: ext.id,
        block,
        blockHeight: block.height,
        indexInBlock: ext.index,
        hash: ext.hash,
        length,
        pallet,
        method,
        signer: signer ? batch.act(signer, block.height, block.timestamp!) : undefined,
        success: ext.success,
        error: ext.error != null ? toJSON(ext.error) : undefined,
        refTime: 0n,
        proofSize: 0n,
        dispatchClass: '',
        paysFee: '',
        tip: ext.tip,
        minerFee: 0n,
        treasuryFee: 0n,
        validatorPotFee: 0n,
        transferCount: 0,
        transferVolume: 0n,
    })
    batch.extrinsics.push(e)
    batch.extrinsicById.set(e.id, e)
    if (signer) accountDay(batch, block.timestamp!, signer).extrinsics += 1
}

interface CallCount {
    pallet: string
    method: string
    count: number
}

// a call id spells out its address, so id order walks the tree in preorder
function leafCalls(tree: Call[]): CallCount[] | null {
    const wrappers = new Set(tree.map(c => c.parent?.id))
    const leaves = tree.filter(c => c.address.length > 0 && !wrappers.has(c.id)).sort((a, b) => (a.id < b.id ? -1 : 1))
    if (leaves.length === 0) return null
    const counts = new Map<string, CallCount>()
    for (const {pallet, method} of leaves) {
        const name = `${pallet}.${method}`
        counts.set(name, {pallet, method, count: (counts.get(name)?.count ?? 0) + 1})
    }
    return [...counts.values()]
}

function addCall(batch: BatchData, block: Block, extrinsic: Extrinsic, node: CallNode, origin: Account | undefined): void {
    const [pallet, method] = splitName(node.name)
    const c = new Call({
        id: node.id,
        extrinsic,
        extrinsicIndex: extrinsic.indexInBlock,
        block,
        blockHeight: block.height,
        address: node.address,
        pallet,
        method,
        args: toJSON(node.args),
        success: node.success,
        origin,
    })
    batch.calls.push(c)
    batch.callById.set(c.id, c)
}

// the whole tree, so what a batch or a proxy wraps is a row of its own rather
// than a shape somebody has to dig out of the root call args. squid leaves
// out what never took effect, so the root args fill those calls in
function mapCalls(batch: BatchData, block: Block, calls: CallData<Fields>[], events: EventData<Fields>[], runtime: Runtime): void {
    const first = batch.calls.length
    const nodes = new Map<string, CallNode>(calls.map(c => [c.id, {id: c.id, address: c.address, name: c.name, args: c.args, success: c.success}]))
    const raised = new Map<string, string[]>()
    for (const ev of events) if (ev.call != null) raised.set(ev.call.id, [...(raised.get(ev.call.id) ?? []), ev.name])
    for (const call of calls) {
        const extrinsic = call.extrinsic != null ? batch.extrinsicById.get(call.extrinsic.id) : undefined
        if (extrinsic == null) throw new Error(`call ${call.id} belongs to no extrinsic`)
        const origin = originOf(call)
        addCall(batch, block, extrinsic, nodes.get(call.id)!, origin ? batch.act(origin, block.height, block.timestamp!) : undefined)
        if (call.address.length > 0) continue
        for (const node of missingCalls(nodes.get(call.id)!, nodes, id => raised.get(id) ?? [], runtime)) addCall(batch, block, extrinsic, node, undefined)
    }
    const added = batch.calls.slice(first)
    for (const c of added) if (c.address.length > 0) c.parent = batch.callById.get(c.id.slice(0, c.id.lastIndexOf('-')))
    const trees = new Map<Extrinsic, Call[]>()
    for (const c of added) trees.set(c.extrinsic!, [...(trees.get(c.extrinsic!) ?? []), c])
    for (const [extrinsic, tree] of trees) extrinsic.leafCalls = leafCalls(tree)
}

function mapEvent(batch: BatchData, block: Block, at: Date, ev: EventData<Fields>, author: string | undefined, validatorPot: string | null): void {
    const [pallet, method] = splitName(ev.name)
    const extrinsic = ev.extrinsic != null ? batch.extrinsicById.get(ev.extrinsic.id) : undefined
    const call = ev.call != null ? batch.callById.get(ev.call.id) : undefined
    batch.events.push(
        new Event({
            id: ev.id,
            block,
            blockHeight: block.height,
            extrinsic,
            call,
            indexInBlock: ev.index,
            phase: ev.phase,
            pallet,
            method,
            args: toJSON(ev.args),
        })
    )
    if (events.system.newAccount.v100.is(ev)) batch.touch(events.system.newAccount.v100.decode(ev).account, block.height)
    if (events.balances.transfer.v100.is(ev) && !isRewardPayment(ev, validatorPot)) {
        const t = events.balances.transfer.v100.decode(ev)
        batch.transfers.push(
            new Transfer({
                id: ev.id,
                block,
                blockHeight: block.height,
                extrinsic,
                call,
                from: batch.touch(t.from, block.height),
                to: batch.touch(t.to, block.height),
                amount: t.amount,
                timestamp: at,
            })
        )
        if (extrinsic != null) {
            extrinsic.transferCount += 1
            extrinsic.transferVolume += t.amount
        }
        const out = accountDay(batch, at, t.from)
        out.transfersOut += 1
        out.transferOutVolume += t.amount
        const into = accountDay(batch, at, t.to)
        into.transfersIn += 1
        into.transferInVolume += t.amount
        bookPair(batch.transferPairDeltas, '', t.from, t.to, t.amount, block.height)
    }
    // every change to an account's balance data raises a Balances event naming it
    if (pallet === 'Balances') {
        for (const key of BALANCE_EVENT_ACCOUNTS) {
            if (typeof ev.args?.[key] !== 'string') continue
            batch.touch(ev.args[key], block.height)
            accountDay(batch, at, ev.args[key])
        }
    }
    if (ev.phase === 'Finalization' && events.balances.deposit.v100.is(ev)) {
        const d = events.balances.deposit.v100.decode(ev)
        // the reward is minted on finalization, after every extrinsic has run
        if (d.who === author) block.reward += d.amount
        else if (d.who === validatorPot) block.validatorPotReward += d.amount
    }
    if ((ev.name === 'System.ExtrinsicSuccess' || ev.name === 'System.ExtrinsicFailed') && extrinsic) {
        const info = ev.args.dispatchInfo
        extrinsic.refTime = BigInt(info.weight.refTime)
        extrinsic.proofSize = BigInt(info.weight.proofSize)
        extrinsic.dispatchClass = info.class.__kind
        extrinsic.paysFee = info.paysFee.__kind
    }
    if (ev.name === 'TransactionPayment.TransactionFeePaid' && extrinsic) {
        extrinsic.tip = BigInt(ev.args.tip)
        extrinsic.fee = BigInt(ev.args.actualFee) - extrinsic.tip
        batch.touch(ev.args.who, block.height)
        batch.feePayers.set(extrinsic.id, ev.args.who)
    }
    const name = ev.name ?? ''
    collectGovEvent(batch, ev.id, ev.index, name, ev.args, block.height, ev.block, ev.call ? originOf(ev.call) : undefined, ev.call?.args, ev.extrinsic?.id)
    collectAnnotationEvent(batch, ev.id, name, ev.args, block.height, at, ev)
    collectUsernameEvent(batch, name, ev.args, block.height, at, ev.block)
    collectMultisigEvent(batch, ev.id, name, ev.args, block.height, at, extrinsic != null ? {id: extrinsic.id, indexInBlock: extrinsic.indexInBlock} : undefined, ev.call)
    collectBountyEvent(batch, ev.id, name, ev.args, block.height, at, ev.block, signerOf(ev.extrinsic), ev.extrinsic?.id)
}

// a runtime upgrade can bump the scan protocol, so each block reads the one
// its own runtime publishes, carried as raw bytes
function protocolOf(header: RuntimeCtx & {height: number}): string {
    const published = constants.poscan.protocol.v100
    if (!published.is(header)) throw new Error(`unhandled Poscan.Protocol shape at block ${header.height}`)
    return Buffer.from(published.get(header).slice(2), 'hex').toString('utf8')
}

async function fetchObjects(ctx: Ctx, batch: BatchData): Promise<void> {
    const headers = new Map(ctx.blocks.map(b => [b.header.id, b.header]))
    const targets = batch.blocks.filter(b => b.height > 0)
    const limit = pLimit(OBJECT_FETCH_CONCURRENCY)
    const meshes = await Promise.all(targets.map(b => limit(async () => parseMesh(await fetchObj(rpc, b.hash)))))
    const topologies = new Map<string, MeshTopology>()
    for (let i = 0; i < targets.length; i++) {
        const m = meshes[i]
        const protocol = protocolOf(headers.get(targets[i].id)!)
        let topology = topologies.get(protocol) ?? (await ctx.store.get(MeshTopology, protocol))
        if (topology == null) {
            topology = new MeshTopology({id: protocol, faces: m.facesGz, faceCount: m.faceCount})
            await ctx.store.upsert(topology)
        }
        topologies.set(protocol, topology)
        if (m.faceCount !== topology.faceCount) {
            throw new Error(`mesh topology drifted at block ${targets[i].height}, expected ${topology.faceCount} faces got ${m.faceCount}`)
        }
        batch.objects.push(
            new MinedObject({
                id: targets[i].id,
                block: targets[i],
                protocol,
                vertices: m.verticesGz,
                vertexCount: m.vertexCount,
            })
        )
    }
}

// genesis balances land in storage with no event to announce them, so the
// endowed accounts are read where they were written
async function seedGenesisBalances(batch: BatchData, h: BlockHeader<Fields>): Promise<void> {
    const s = storage.system.account.v100
    if (!s.is(h)) throw new Error('unhandled spec version for system accounts at genesis')
    for await (const page of s.getPairsPaged(STORAGE_PAGE, h)) {
        for (const [who] of page) batch.touch(who, 0)
    }
}

const PAYOUT_FIELD = {Spend: 'spendsReceived', Bounty: 'bountiesReceived', ChildBounty: 'childBountiesReceived'} as const

// runs after the account merge, which swaps the drafts for the stored rows
function accruePayouts(batch: BatchData): void {
    for (const p of batch.payouts) {
        const a = batch.accounts.get(p.account.id)
        if (a == null) throw new Error(`payout ${p.id} pays ${p.account.id}, which the batch never touched`)
        a[p.role === TreasuryPayoutRole.Curator ? 'curatorFeesReceived' : PAYOUT_FIELD[p.source]] += p.amount
    }
}

async function finalizeAccounts(ctx: Ctx, batch: BatchData, last: BlockHeader<Fields>): Promise<void> {
    if (batch.reviveFrom != null) for (const {id} of await ctx.store.find(Account, {})) batch.touch(id, batch.reviveFrom)
    const ids = [...batch.accounts.keys()]
    if (ids.length === 0) return
    const existing = await ctx.store.findBy(Account, {id: In(ids)})
    const known = new Set(existing.map(e => e.id))
    const stampOf = new Map(batch.blocks.map(b => [b.height, b.timestamp]))
    for (const id of ids) {
        if (known.has(id)) continue
        batch.newAccounts.add(id)
        const a = batch.accounts.get(id)!
        if (!stampOf.has(a.firstSeenBlock)) throw new Error(`account ${id} first seen at block ${a.firstSeenBlock}, which this batch does not hold`)
        a.firstSeenTimestamp = stampOf.get(a.firstSeenBlock)
    }
    for (const e of existing) {
        const draft = batch.accounts.get(e.id)!
        e.lastActiveBlock = draft.lastActiveBlock ?? e.lastActiveBlock
        if (draft.lastMinedTimestamp != null) e.lastMinedTimestamp = draft.lastMinedTimestamp
        if (draft.evmAddress != null) e.evmAddress = draft.evmAddress
        batch.accounts.set(e.id, e)
    }
    const s = storage.system.account.v100
    const edConst = constants.balances.existentialDeposit.v100
    if (!s.is(last) || !edConst.is(last)) throw new Error(`unhandled spec version at block ${last.height}`)
    const ed = edConst.get(last)
    const locksStore = storage.balances.locks.v100
    const holdsStore = holdsAt(last)
    const subsStore = storage.identity.subsOf.v100
    const proxyStore = storage.proxy.proxies.v100
    const announceStore = storage.proxy.announcements.v100
    if (!locksStore.is(last) || !subsStore.is(last) || !proxyStore.is(last) || !announceStore.is(last)) {
        throw new Error(`unhandled spec version at block ${last.height}`)
    }
    const [infos, locks, holds, subs, proxies, announcements, evmAddresses] = await Promise.all([
        s.getMany(last, ids),
        locksStore.getMany(last, ids),
        holdsStore.getMany(last, ids),
        subsStore.getMany(last, ids),
        proxyStore.getMany(last, ids),
        announceStore.getMany(last, ids),
        evmEra(last) === 'revive' ? reviveEvmAddresses(last, ids) : undefined,
    ])
    ids.forEach((id, i) => {
        const a = batch.accounts.get(id)!
        const info = infos[i]
        a.nonce = info?.nonce ?? 0
        a.free = info?.data.free ?? 0n
        a.reserved = info?.data.reserved ?? 0n
        a.balance = a.free + a.reserved
        a.frozen = info?.data.frozen ?? 0n
        a.transferable = info ? transferable(info, ed) : 0n
        a.locked = a.balance - a.transferable
        const accountLocks = (locks[i] ?? []).map(l => ({id: lockId(l.id), amount: l.amount}))
        a.vestingLocked = accountLocks.find(l => l.id === 'vesting')?.amount ?? 0n
        a.locksJson = (locks[i] ?? []).map((l, j) => ({id: accountLocks[j].id, amount: l.amount.toString(), reasons: l.reasons.__kind}))
        a.holdsJson = (holds[i] ?? []).map(h => ({reason: toJSON(h.id), amount: h.amount.toString()}))
        a.depositsJson = deposits([
            ['subs', subs[i]?.[0]],
            ['proxy', proxies[i]?.[1]],
            ['announcement', announcements[i]?.[1]],
        ])
        if (evmAddresses != null) a.evmAddress = evmAddresses[i]
    })
    await addUsernameDeposits(batch, last, ids)
}

// revive added its hold reasons to RuntimeHoldReason, the holds read the same otherwise
function holdsAt(h: BlockHeader<Fields>) {
    const {v100, v10200} = storage.balances.holds
    if (v100.is(h)) return v100
    if (v10200.is(h)) return v10200
    throw new Error(`unhandled Balances.Holds shape at block ${h.height}`)
}

// a pallet that reserves instead of holding leaves no reason on the balance, so
// every amount here is read back from the state it paid for
function deposits(found: [string, bigint | undefined][]): {id: string; amount: string}[] {
    return found.filter(([, amount]) => amount != null && amount > 0n).map(([id, amount]) => ({id, amount: amount!.toString()}))
}

/**
 * A username authority pays out of its own pocket per name it grants, and the
 * chain files those deposits under the names rather than under the authority,
 * so the only way to total one up is to walk them.
 */
async function addUsernameDeposits(batch: BatchData, last: BlockHeader<Fields>, ids: string[]): Promise<void> {
    const authorityStore = storage.identity.authorityOf.v100
    const infoStore = storage.identity.usernameInfoOf.v100
    if (!authorityStore.is(last) || !infoStore.is(last)) throw new Error(`unhandled spec version at block ${last.height}`)
    const wanted = new Set(ids)
    const authorities: {suffix: string; account: string}[] = []
    for await (const page of authorityStore.getPairsPaged(STORAGE_PAGE, last)) {
        for (const [suffix, props] of page) {
            if (props != null && wanted.has(props.accountId)) authorities.push({suffix: suffix.slice(2), account: props.accountId})
        }
    }
    if (authorities.length === 0) return
    const owed = new Map<string, bigint>()
    for await (const page of infoStore.getPairsPaged(STORAGE_PAGE, last)) {
        for (const [name, info] of page) {
            const provider = info?.provider
            if (provider?.__kind !== 'AuthorityDeposit') continue
            // a name ends in a dot followed by the suffix its authority registered
            const owner = authorities.find(a => name.endsWith(`2e${a.suffix}`))?.account
            if (owner == null) continue
            owed.set(owner, (owed.get(owner) ?? 0n) + provider.value)
        }
    }
    for (const [id, amount] of owed) {
        const a = batch.accounts.get(id)!
        a.depositsJson = [...(a.depositsJson as {id: string; amount: string}[]), {id: 'username', amount: amount.toString()}]
    }
}

async function finalizeKinds(ctx: Ctx, batch: BatchData): Promise<void> {
    const callDeltas = new Map<string, CallKind>()
    for (const c of [...batch.calls, ...batch.enactedCalls]) {
        const id = `${c.pallet}.${c.method}`
        let row = callDeltas.get(id)
        if (row == null) {
            row = new CallKind({
                id,
                pallet: c.pallet,
                method: c.method,
                total: 0,
                rootTotal: 0,
                successTotal: 0,
                failedTotal: 0,
                unappliedTotal: 0,
                rootSuccessTotal: 0,
                rootFailedTotal: 0,
                rootUnappliedTotal: 0,
            })
            callDeltas.set(id, row)
        }
        const root = c.address.length === 0
        row.total += 1
        if (c.success === true) row.successTotal += 1
        else if (c.success === false) row.failedTotal += 1
        else row.unappliedTotal += 1
        if (root) {
            row.rootTotal += 1
            if (c.success === true) row.rootSuccessTotal += 1
            else if (c.success === false) row.rootFailedTotal += 1
            else row.rootUnappliedTotal += 1
        }
    }
    if (callDeltas.size > 0) {
        const existing = await ctx.store.findBy(CallKind, {id: In([...callDeltas.keys()])})
        for (const e of existing) {
            const d = callDeltas.get(e.id)!
            d.total += e.total
            d.rootTotal += e.rootTotal
            d.successTotal += e.successTotal
            d.failedTotal += e.failedTotal
            d.unappliedTotal += e.unappliedTotal
            d.rootSuccessTotal += e.rootSuccessTotal
            d.rootFailedTotal += e.rootFailedTotal
            d.rootUnappliedTotal += e.rootUnappliedTotal
        }
        batch.callKinds = callDeltas
    }

    const eventDeltas = new Map<string, EventKind>()
    for (const ev of batch.events) {
        const id = `${ev.pallet}.${ev.method}`
        let row = eventDeltas.get(id)
        if (row == null) {
            row = new EventKind({id, pallet: ev.pallet, method: ev.method, total: 0})
            eventDeltas.set(id, row)
        }
        row.total += 1
    }
    if (eventDeltas.size > 0) {
        const existing = await ctx.store.findBy(EventKind, {id: In([...eventDeltas.keys()])})
        for (const e of existing) eventDeltas.get(e.id)!.total += e.total
        batch.eventKinds = eventDeltas
    }
}

async function persist(ctx: Ctx, batch: BatchData): Promise<void> {
    await ctx.store.upsert([...batch.accounts.values()])
    await ctx.store.insert(batch.blocks)
    await ctx.store.insert(batch.extrinsics)
    // a subcall points at its parent, so the shallow rows have to land first
    batch.calls.sort((a, b) => a.address.length - b.address.length)
    await ctx.store.insert(batch.calls)
    await ctx.store.upsert([...batch.callKinds.values()])
    await ctx.store.insert(batch.events)
    await ctx.store.upsert([...batch.eventKinds.values()])
    await ctx.store.insert(batch.transfers)
    await ctx.store.upsert(batch.transferPairs)
    await ctx.store.insert(batch.objects)
    await ctx.store.insert(batch.evmTxs)
    await ctx.store.insert(batch.evmLogs)
    await ctx.store.upsert(batch.tokens)
    await ctx.store.insert(batch.tokenTransfers)
    await ctx.store.upsert(batch.holders)
    await ctx.store.upsert(batch.tokenTransferPairs)
    await ctx.store.upsert(batch.tokenDays)
    await ctx.store.upsert(batch.tokenTransferAccountDays)
    await ctx.store.upsert(batch.nftCollections)
    await ctx.store.upsert(batch.nftTokens)
    await ctx.store.upsert(batch.nftBalances)
    await ctx.store.upsert(batch.nftHolders)
    await ctx.store.insert(batch.nftTransfers)
    await ctx.store.upsert(batch.tokenApprovals)
    await ctx.store.insert(batch.tokenApprovalEvents)
    await ctx.store.upsert([...batch.evmAddresses.values()])
    await ctx.store.upsert(batch.contracts)
    await ctx.store.upsert(batch.contractDays)
    await ctx.store.upsert(batch.contractCallers)
    await ctx.store.upsert(batch.contractCallerDays)
    await ctx.store.upsert(batch.contractMethodDays)
    await ctx.store.upsert([...batch.preimages.values()])
    await ctx.store.upsert([...batch.runtimeCodes.values()])
    await ctx.store.upsert([...batch.referenda.values()])
    await ctx.store.upsert([...batch.scheduledTasks.values()])
    batch.enactedCalls.sort((a, b) => a.address.length - b.address.length)
    await ctx.store.insert(batch.enactedCalls)
    await ctx.store.upsert([...batch.deposits.values()])
    await ctx.store.upsert([...batch.votes.values()])
    await ctx.store.upsert([...batch.delegatedVotes.values()])
    await syncReferendumVotes(ctx, batch)
    await syncVoterStats(ctx, batch)
    await ctx.store.insert(batch.delegatedVoteActions)
    await ctx.store.insert(batch.votingActions)
    await ctx.store.insert(batch.delegationActions)
    await ctx.store.insert(batch.metadataActions)
    await ctx.store.upsert([...batch.tallySnapshots.values()])
    await ctx.store.upsert([...batch.spends.values()])
    await ctx.store.upsert([...batch.validators.values()])
    await ctx.store.insert(batch.validatorOffences)
    await ctx.store.upsert([...batch.validatorSteps.values()])
    await ctx.store.upsert([...batch.sessions.values()])
    await ctx.store.insert(batch.validatorPayouts)
    await ctx.store.upsert(batch.validatorDuties)
    await ctx.store.upsert(batch.validatorDays)
    await ctx.store.insert(batch.stallPrevotes)
    await ctx.store.upsert(batch.days)
    await ctx.store.upsert(batch.hours)
    await ctx.store.upsert(batch.minerDays)
    await ctx.store.upsert(batch.palletDays)
    await ctx.store.upsert(batch.lockDays)
    if (batch.lockDayRemovals.length > 0) await ctx.store.remove(LockDayStat, batch.lockDayRemovals)
    await ctx.store.upsert(batch.accountDays)
    await ctx.store.upsert(batch.activeAccountPeriods)
    if (batch.prime != null) await ctx.store.upsert(batch.prime)
    const delegates = await movedDelegates(ctx, batch)
    await ctx.store.upsert(batch.delegations)
    if (batch.delegationRemovals.length > 0) await ctx.store.remove(Delegation, batch.delegationRemovals)
    await refreshDelegates(ctx, delegates)
    await ctx.store.upsert([...batch.msigOps.values()])
    await refreshMultisigs(batch, ctx.store)
    await ctx.store.upsert(batch.proxyRelations)
    await ctx.store.upsert(batch.registrars)
    await ctx.store.upsert(batch.judgements)
    await ctx.store.upsert(batch.identityJudgements)
    if (batch.identityJudgementRemovals.length > 0) await ctx.store.remove(IdentityJudgement, batch.identityJudgementRemovals)
    if (batch.proxyRemovals.length > 0) await ctx.store.remove(ProxyRelation, batch.proxyRemovals)
    await ctx.store.upsert([...batch.bounties.values()])
    await ctx.store.upsert([...batch.childBounties.values()])
    await ctx.store.insert(batch.payouts)
    await persistUsernames(ctx.store, batch)
}

async function markFinalized(ctx: Ctx, finalizedHeight: number): Promise<void> {
    const stale = await ctx.store.find(Block, {where: {finalized: false, height: LessThanOrEqual(finalizedHeight)}})
    if (stale.length === 0) return
    for (const b of stale) b.finalized = true
    await ctx.store.upsert(stale)
}

// the stored rows and the batch form one chain. the newest block at or under
// the node's finalized height settles every block below it. a block off the
// node's chain is a fork yet to be dropped, so finality stays where it was
async function settledFinality(ctx: Ctx, nodeFinalized: number): Promise<number> {
    const top: {height: number; hash: string} | undefined =
        [...ctx.blocks].reverse().find(b => b.header.height <= nodeFinalized)?.header ??
        (await ctx.store.findOne(Block, {where: {finalized: false, height: LessThanOrEqual(nodeFinalized)}, order: {height: 'DESC'}}))
    if (top == null || (await rpc.call('chain_getBlockHash', [top.height])) === top.hash) return nodeFinalized
    return (await ctx.store.get(ChainInfo, 'chain'))?.finalizedHead ?? 0
}

async function fetchFinalizedHeight(): Promise<number> {
    const hash: string = await rpc.call('chain_getFinalizedHead', [])
    const header: {number: string} = await rpc.call('chain_getHeader', [hash])
    return parseInt(header.number, 16)
}

// the explorer never talks to a node, so what it needs from one lands here
async function refreshChainInfo(ctx: Ctx, h: BlockHeader<Fields>, lastBlock: Block, finalizedHeight: number): Promise<void> {
    if (!chainProps) {
        const [props, name] = await Promise.all([
            rpc.call('system_properties', []) as Promise<{ss58Format: number; tokenDecimals: number; tokenSymbol: string}>,
            rpc.call('system_chain', []) as Promise<string>,
        ])
        chainProps = {name, symbol: props.tokenSymbol, decimals: props.tokenDecimals, ss58: props.ss58Format}
    }
    const blockTime = constants.difficulty.targetBlockTime.v100
    const ed = constants.balances.existentialDeposit.v100
    const sessionPeriod = constants.validator.sessionPeriod.v100
    const sessionOffset = constants.validator.sessionOffset.v100
    const voteLocking = constants.convictionVoting.voteLockingPeriod.v100
    const submission = constants.referenda.submissionDeposit.v100
    const chainIdStore = storage.evmChainId.chainId.v100
    const facade = constants.precompiles.balancesErc20.v100
    if (!blockTime.is(h) || !ed.is(h) || !sessionPeriod.is(h) || !sessionOffset.is(h) || !voteLocking.is(h) || !submission.is(h) || !chainIdStore.is(h) || !facade.is(h)) {
        throw new Error(`unhandled spec version at block ${h.height}`)
    }
    const head: {number: string} = await rpc.call('chain_getHeader', [])
    await ctx.store.upsert(
        new ChainInfo({
            id: 'chain',
            ...chainProps,
            blockTime: Number(blockTime.get(h)),
            existentialDeposit: ed.get(h),
            evmChainId: Number((await chainIdStore.get(h)) ?? chainIdStore.getDefault(h)),
            nativeErc20: facade.get(h),
            sessionLength: sessionPeriod.get(h),
            sessionOffset: sessionOffset.get(h),
            voteLockingPeriod: voteLocking.get(h),
            submissionDeposit: submission.get(h),
            treasuryAccount: treasuryAccount(h),
            ...await stakingInfo(h),
            totalBondedEscrow: lastBlock.totalBondedEscrow,
            head: parseInt(head.number, 16),
            finalizedHead: Math.min(finalizedHeight, h.height),
        })
    )
}

async function currentDifficulty(h: BlockHeader<Fields>): Promise<bigint> {
    const s = storage.difficulty.currentDifficulty.v100
    if (!s.is(h)) throw new Error(`unhandled spec version at block ${h.height}`)
    return (await s.get(h)) ?? s.getDefault(h)
}

async function currentBlockWeight(h: BlockHeader<Fields>) {
    const s = storage.system.blockWeight.v100
    if (!s.is(h)) throw new Error(`unhandled System.BlockWeight shape at block ${h.height}`)
    return (await s.get(h)) ?? s.getDefault(h)
}

const blockLimitsCache = new Map<number, {maxRefTime: bigint; maxLength: bigint}>()

function blockLimits(h: BlockHeader<Fields>): {maxRefTime: bigint; maxLength: bigint} {
    const spec = h._runtime.specVersion
    const cached = blockLimitsCache.get(spec)
    if (cached != null) return cached
    const weights = constants.system.blockWeights.v100
    const length = constants.system.blockLength.v100
    if (!weights.is(h)) throw new Error(`unhandled System.BlockWeights shape at block ${h.height}`)
    if (!length.is(h)) throw new Error(`unhandled System.BlockLength shape at block ${h.height}`)
    const {normal, operational, mandatory} = length.get(h).max
    const limits = {
        maxRefTime: weights.get(h).maxBlock.refTime,
        maxLength: BigInt(Math.max(normal, operational, mandatory)),
    }
    blockLimitsCache.set(spec, limits)
    return limits
}

const hexByteLength = (hex: string): number => (hex.length - 2) / 2

function compactByteLength(n: number): number {
    if (n < 64) return 1
    if (n < 16384) return 2
    if (n < 1073741824) return 4
    return 5
}

// parentHash, stateRoot and extrinsicsRoot are 32 bytes each, each raw extrinsic already carries its length prefix
function encodedBlockSize(height: number, logs: string[], extLengths: number[]): number {
    let total = 96 + compactByteLength(height) + compactByteLength(logs.length) + compactByteLength(extLengths.length)
    for (const log of logs) total += hexByteLength(log)
    for (const len of extLengths) total += len
    return total
}

async function balanceSnapshot(h: BlockHeader<Fields>) {
    const total = storage.balances.totalIssuance.v100
    const inactive = storage.balances.inactiveIssuance.v100
    const account = storage.system.account.v100
    if (!total.is(h) || !inactive.is(h) || !account.is(h)) throw new Error(`unhandled spec version at block ${h.height}`)
    const [issuanceTotal, issuanceInactive, treasury, totalBondedEscrow] = await Promise.all([
        total.get(h),
        inactive.get(h),
        account.get(h, treasuryAccount(h)),
        bondedEscrowAt(h),
    ])
    return {
        issuanceTotal: issuanceTotal ?? total.getDefault(h),
        issuanceInactive: issuanceInactive ?? inactive.getDefault(h),
        treasuryPot: (treasury ?? account.getDefault(h)).data.free,
        totalBondedEscrow,
    }
}

function signerOf(ext: ExtrinsicData<Fields> | undefined): string | undefined {
    if (ext == null) return undefined
    const addr = ext.signature?.address as any
    if (typeof addr === 'string') return addr
    if (addr?.__kind === 'Id') return addr.value as string
    return undefined
}

function splitName(name: string | undefined): [string, string] {
    if (!name) throw new Error('missing qualified name')
    const dot = name.indexOf('.')
    return [name.slice(0, dot), name.slice(dot + 1)]
}
