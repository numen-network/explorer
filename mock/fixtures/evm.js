import {HEAD, HEAD_TIME, at, chainInfo, hashOf, squidId} from '../fixtures.js'

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
export const UINT256_MAX = (2n ** 256n - 1n).toString()
const GWEI = 10n ** 9n

export const TOPIC = {
    transfer: '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
    transferSingle: '0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62',
    transferBatch: '0x4a39dc06d4c0dbc64b70af90fd698a233a518aa5d07e595d983b8c0526c8f7fb',
    approval: '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925',
    approvalForAll: '0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31',
    deposit: '0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c',
    ownershipTransferred: '0x8be0079c531659141344cd1fd0a4f28419497f9722a3daafe3b4186f6b6457e0',
    swap: '0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822',
    sync: '0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1',
}

export const SELECTOR = {
    transfer: '0xa9059cbb',
    transferFrom: '0x23b872dd',
    approve: '0x095ea7b3',
    swapExactETHForTokens: '0x7ff36ab5',
    withdraw: '0x3ccfd60b',
}

export const evmAddress = n => '0x' + hashOf('evm', n).slice(2, 42)
const evmTxHash = (...seed) => hashOf('evm-tx', ...seed)

// base units of a token, n carries up to six decimals
export const units = (n, decimals) => ((BigInt(Math.round(n * 1e6)) * 10n ** BigInt(decimals)) / 10n ** 6n).toString()

// one 32 byte abi word, an address or an amount
export const word = value => BigInt(value).toString(16).padStart(64, '0')
export const topicOf = address => '0x' + word(address)
export const calldata = (selector, ...args) => selector + args.map(word).join('')
export const bytecode = bytes => '0x60806040' + Array.from({length: Math.ceil(bytes / 32)}, (_, i) => hashOf('code', i).slice(2)).join('').slice(0, bytes * 2 - 8)

// what any token that is no pair answers for the two tokens a pair pools
const NO_PAIR = {token0: null, token1: null, token0Symbol: null, token1Symbol: null, token0Decimals: null, token1Decimals: null, reserve0: null, reserve1: null}

const NO_PROXY = {proxyType: null, implementations: null}

// the create tx as a token links it, the first tx of the block it landed in
export const deployTx = (height, from = evmAddress(0)) => ({id: evmTxHash(height, 0), from, timestamp: at(height), block: {height}})

// a token behind a proxy, as evm-proxy-detection names the kind and what it delegates to
export const proxy = (proxyType, ...implementations) => ({proxyType, implementations})

// the one token the explorer has a logo for, as its mainnet contract describes itself
export const WTMR = {
    id: '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9',
    name: 'Wrapped WTMR',
    symbol: 'wWTMR',
    decimals: 1,
    totalSupply: units(1_250_000, 1),
    holderCount: 1_204,
    transferCount: 48_311,
    deployTx: deployTx(412_000),
    firstBlock: 412_000,
    ...NO_PAIR,
    ...NO_PROXY,
}

const KINDS = [
    {name: 'Orbit Dollar', symbol: 'oUSD', decimals: 6},
    {name: 'Polaris Governance', symbol: 'PLRS', decimals: 18},
    {name: 'Redshift Credit', symbol: 'RSC', decimals: 18},
    {name: 'Nova Fund Share', symbol: 'NOVA', decimals: 12},
    {name: 'Comet Points', symbol: 'CMT', decimals: 0},
    {name: 'Asteroid Ore', symbol: 'ORE', decimals: 18},
    {name: 'Spectral Shard', symbol: 'SHRD', decimals: 9},
    {name: 'Lunar Bond', symbol: 'LBND', decimals: 18},
    {name: 'Muddy Waters', symbol: 'MUD', decimals: 18},
    {name: 'Kuiper Belt Dust', symbol: 'DUST', decimals: 18},
]

// tokens with no logo, a lower n moves more transfers so token(0), token(1)... is the list order
export function token(n, traits = {}) {
    const kind = KINDS[n % KINDS.length]
    const transferCount = Math.round(30_000 / (n + 1))
    const deployHeight = 420_000 + n * 9_000
    return {
        id: evmAddress(1000 + n),
        ...kind,
        totalSupply: units(21_000_000, kind.decimals),
        holderCount: Math.ceil(transferCount / 7),
        transferCount,
        deployTx: deployTx(deployHeight, evmAddress(n % 7)),
        firstBlock: deployHeight,
        ...NO_PAIR,
        ...NO_PROXY,
        ...traits,
    }
}

// the native coin as a pair pools it, through its ERC20 precompile
export const NUMN = {address: chainInfo.nativeErc20, symbol: 'NUMN', decimals: 18}

// a Uniswap V2 style pair's share token, each pooled token as its address, symbol() and decimals() answer
export const pair = (n, token0, token1, traits = {}) =>
    token(n, {
        name: 'NumenDEX LP Token',
        symbol: 'NDEX-LP',
        decimals: 18,
        totalSupply: units(1_585.72, 18),
        token0: token0.address,
        token1: token1.address,
        token0Symbol: token0.symbol,
        token1Symbol: token1.symbol,
        token0Decimals: token0.decimals,
        token1Decimals: token1.decimals,
        reserve0: units(1_000, token0.decimals),
        reserve1: units(2_500_000, token1.decimals),
        ...traits,
    })

export const holder = (tok, address, balance) => ({id: `${tok.id}-${address}`, address, balance})

// largest first and falling off by rank, the order the holder list asks for
export const holders = (tok, count, offset = 0) =>
    Array.from({length: count}, (_, i) => holder(tok, evmAddress(offset + i), ((BigInt(tok.totalSupply) * 12n) / 100n / BigInt(offset + i + 1)).toString()))

// what the index tallied for an address, n spreads the numbers apart
export const activity = (address, n = 0, traits = {}) => ({
    id: address,
    txCount: (n * 37) % 900,
    firstSeenBlock: 36_861 + n * 7_919,
    lastActiveBlock: HEAD - n * 1_303,
    isContract: false,
    creator: null,
    deployTx: null,
    ...traits,
})

// what the index tallied for one address's token, a single transfer in unless traits say otherwise
export const holding = (tok, balance, traits = {}) => ({
    id: `${tok.id}-${evmAddress(0)}`,
    balance,
    transferInVolume: balance ?? '0',
    transferOutVolume: '0',
    transferInCount: 1,
    transferOutCount: 0,
    firstInBlock: tok.firstBlock,
    token: tok,
    ...traits,
})

// by token name and then token address, the order the holdings list asks for
export const holdings = count =>
    Array.from({length: count}, (_, i) => token(i))
        .map((t, i) => holding(t, units(37 * (i + 1), t.decimals)))
        .sort((a, b) => a.token.name.localeCompare(b.token.name) || (a.token.id < b.token.id ? -1 : 1))

// one row per way a holding can render, in the order the query returns them
export const EVERY_HOLDING = [
    holding(token(8, {name: 'A token name long enough to crowd its balance off a phone screen'}), units(42, 18)),
    holding(token(4, {totalSupply: UINT256_MAX}), UINT256_MAX),
    holding(token(9, {totalSupply: null}), units(64, 18)),
    holding(token(3, {decimals: null}), units(77, 12)),
    holding(pair(10, NUMN, {address: WTMR.id, symbol: WTMR.symbol, decimals: WTMR.decimals}), units(3.5, 18)),
    holding(token(0), units(12.5, 6)),
    holding(token(1), units(5_000_000, 18)),
    holding(token(6, {symbol: null}), units(1_234, 9)),
    holding(WTMR, units(1_234.5, 1), {transferInVolume: units(1_300, 1), transferOutVolume: units(65.5, 1), transferInCount: 14, transferOutCount: 3}),
    holding(token(2, {name: null}), units(250_000, 18), {firstInBlock: null}),
]

// rows the index keeps for tokens an address doesn't hold, a zero balance or no answer to balanceOf
export const NOT_HELD = [holding(token(7), '0'), holding(token(5), null)]

export const EXIT = {
    stopped: {__kind: 'Succeed', value: {__kind: 'Stopped'}},
    returned: {__kind: 'Succeed', value: {__kind: 'Returned'}},
    reverted: {__kind: 'Revert', value: {__kind: 'Reverted'}},
    outOfGas: {__kind: 'Error', value: {__kind: 'OutOfGas'}},
    notSupported: {__kind: 'Fatal', value: {__kind: 'NotSupported'}},
}

// the indexer reads success off the ExitReason Frontier reports, which it keeps whole
export const exit = reason => ({success: reason.__kind === 'Succeed', exitReason: reason, dispatchError: null})

// revive reports a failure only through EthExtrinsicRevert, Revive sits at pallet index 32
export const REVERT = {
    contractReverted: {__kind: 'Module', value: {index: 32, error: '0x1a000000'}},
    outOfGas: {__kind: 'Module', value: {index: 32, error: '0x03000000'}},
}

export const FRONTIER_SPEC = 10000
export const REVIVE_SPEC = 10200

// a revive transaction sits at its extrinsic index and pays the gas price a
// 10200 dev chain charged, a dispatchError in traits makes it a failure
export const reviveTx = (height, index, traits = {}) =>
    evmTx(height, index, {txIndex: index + 1, gasPrice: '3596400000000', success: traits.dispatchError == null, exitReason: null, dispatchError: null, block: {height, specVersion: REVIVE_SPEC}, ...traits})

export function evmTx(height, index, {extrinsic, ...traits} = {}) {
    const tx = {
        id: evmTxHash(height, index),
        txIndex: index,
        from: evmAddress(index % 7),
        to: evmAddress((index % 7) + 7),
        contractAddress: null,
        value: '0',
        input: '0x',
        nonce: height % 977,
        gasLimit: '21000',
        gasUsed: '21000',
        gasPrice: (1000n * GWEI).toString(),
        txType: 'EIP1559',
        ...exit(EXIT.stopped),
        timestamp: at(height),
        block: {height, specVersion: FRONTIER_SPEC},
        ...traits,
    }
    // what the gas cost at its price is the fee under Frontier, tip included
    const fee = (BigInt(tx.gasUsed) * BigInt(tx.gasPrice)).toString()
    return {inputSelector: tx.input.length >= 10 ? tx.input.slice(0, 10) : null, ...tx, extrinsic: {id: squidId(height, index + 1), transfers: [], fee, tip: '0', ...extrinsic}}
}

export function evmLog(tx, logIndex, traits = {}) {
    const topics = traits.topics ?? []
    return {
        id: `${tx.id}-${logIndex}`,
        logIndex,
        address: tx.to ?? tx.contractAddress,
        topic0: topics[0] ?? null,
        topics,
        data: '0x',
        block: {height: tx.block.height, timestamp: tx.timestamp},
        transaction: {id: tx.id, to: tx.to, input: tx.input, inputSelector: tx.inputSelector},
        extrinsic: tx.extrinsic ? {id: tx.extrinsic.id, pallet: 'Ethereum', method: 'transact'} : null,
        ...traits,
    }
}

export function matchEvmLog(row, where) {
    if (!where) return true
    if (where.AND) return where.AND.every(w => matchEvmLog(row, w))
    if (where.OR) return where.OR.some(w => matchEvmLog(row, w))
    if (where.address_eq != null && row.address !== where.address_eq) return false
    if (where.topic0_eq != null && row.topic0 !== where.topic0_eq) return false
    if (where.topic0_isNull != null && (row.topic0 == null) !== where.topic0_isNull) return false
    if (where.topic0_gt != null && (row.topic0 == null || row.topic0 <= where.topic0_gt)) return false
    if (where.block?.height_eq != null && row.block?.height !== where.block.height_eq) return false
    if (where.blockHeight_eq != null && (row.blockHeight ?? row.block?.height) !== where.blockHeight_eq) return false
    return true
}

// a Transfer log and the token transfer the indexer reads out of it, under one id
export function erc20Transfer(tx, logIndex, tok, from, to, amount) {
    const log = evmLog(tx, logIndex, {address: tok.id, topics: [TOPIC.transfer, topicOf(from), topicOf(to)], data: '0x' + word(amount)})
    return {log, transfer: {id: log.id, from, to, amount, thirdParty: tx.from !== from && tx.from !== to, timestamp: tx.timestamp, token: tok, transaction: {id: tx.id}, extrinsic: {id: tx.extrinsic.id}, block: tx.block}}
}

// one token moving across many transactions, rows() lays them out newest first
export const tokenTransfer = (tok, height, index, traits = {}) => ({
    id: `${evmTxHash(height, index)}-${index}`,
    from: evmAddress(index % 7),
    to: evmAddress((index % 7) + 7),
    amount: units(1 + ((height * 31 + index * 17) % 5000) / 3, tok.decimals ?? 0),
    thirdParty: false,
    timestamp: at(height),
    token: tok,
    transaction: {id: evmTxHash(height, index)},
    extrinsic: {id: squidId(height, index + 1)},
    block: {height},
    ...traits,
})

// one tx's transfers at the given log numbers, each amount equal to its log number so the order shows on screen
export const tokenTransfersInOneTx = (tok, height, logIndexes) =>
    logIndexes.map((logIndex, i) => tokenTransfer(tok, height, 0, {id: `${evmTxHash(height, 0)}-${logIndex}`, to: evmAddress(100 + i), amount: units(logIndex, tok.decimals ?? 0)}))

export function matchTokenTransfer(row, where) {
    if (!where) return true
    if (where.AND) return where.AND.every(w => matchTokenTransfer(row, w))
    if (where.OR) return where.OR.some(w => matchTokenTransfer(row, w))
    if (where.from_eq != null && row.from !== where.from_eq) return false
    if (where.to_eq != null && row.to !== where.to_eq) return false
    if (where.amount_gt != null && BigInt(row.amount) <= BigInt(where.amount_gt)) return false
    if (where.thirdParty_eq != null && Boolean(row.thirdParty) !== where.thirdParty_eq) return false
    return true
}

export function tokenApproval(traits = {}) {
    const kind = traits.kind ?? 'ERC20'
    const tokenAddr = (traits.token ?? WTMR.id).toLowerCase()
    const owner = (traits.owner ?? evmAddress(0)).toLowerCase()
    const spender = (traits.spender ?? evmAddress(20)).toLowerCase()
    const tokenId = kind === 'ERC721' ? String(traits.tokenId ?? '42') : null
    const amount = kind === 'ERC20' ? (traits.amount === null ? null : String(traits.amount ?? units(1_250.5, 1))) : null
    const approvedForAll = kind === 'ApprovalForAll' ? (traits.approvedForAll ?? true) : null
    const lastBlock = traits.lastBlock ?? HEAD - 10
    const lastLogIndex = traits.lastLogIndex ?? 0
    const id =
        kind === 'ERC20'
            ? `erc20-${tokenAddr}-${owner}-${spender}`
            : kind === 'ERC721'
              ? `erc721-${tokenAddr}-${owner}-${spender}-${tokenId}`
              : `all-${tokenAddr}-${owner}-${spender}`
    return {
        id,
        kind,
        token: tokenAddr,
        owner,
        spender,
        tokenId,
        amount,
        approvedForAll,
        active: traits.active ?? (kind === 'ERC20' ? amount != null && BigInt(amount) > 0n : kind === 'ApprovalForAll' ? approvedForAll === true : true),
        eventCount: traits.eventCount ?? 1,
        lastBlock,
        lastTimestamp: traits.lastTimestamp ?? at(lastBlock),
        lastLogIndex,
        lastTransaction: traits.lastTransaction !== undefined ? traits.lastTransaction : {id: evmTxHash(lastBlock, lastLogIndex)},
        lastExtrinsic: traits.lastExtrinsic !== undefined ? traits.lastExtrinsic : {id: squidId(lastBlock, lastLogIndex + 1)},
        ...traits,
        token: tokenAddr,
        owner,
        spender,
    }
}

export function tokenApprovalEvent(traits = {}) {
    const kind = traits.kind ?? 'ERC20'
    const tokenAddr = (traits.token ?? WTMR.id).toLowerCase()
    const owner = (traits.owner ?? evmAddress(0)).toLowerCase()
    const spender = (traits.spender ?? evmAddress(20)).toLowerCase()
    const tokenId = kind === 'ERC721' ? String(traits.tokenId ?? '42') : null
    const amount = kind === 'ERC20' ? (traits.amount === null ? null : String(traits.amount ?? units(1_250.5, 1))) : null
    const approvedForAll = kind === 'ApprovalForAll' ? (traits.approvedForAll ?? true) : null
    const height = traits.height ?? traits.block?.height ?? HEAD - 10
    const logIndex = traits.logIndex ?? 0
    const txHash = evmTxHash(height, logIndex)
    return {
        id: traits.id ?? `${txHash}-${logIndex}`,
        kind,
        token: tokenAddr,
        owner,
        spender,
        tokenId,
        amount,
        approvedForAll,
        transaction: traits.transaction !== undefined ? traits.transaction : {id: txHash},
        extrinsic: traits.extrinsic !== undefined ? traits.extrinsic : {id: squidId(height, logIndex + 1)},
        block: traits.block ?? {height},
        logIndex,
        timestamp: traits.timestamp ?? at(height),
    }
}

export function matchTokenApproval(row, where) {
    if (!where) return true
    if (where.AND) return where.AND.every(w => matchTokenApproval(row, w))
    if (where.OR) return where.OR.some(w => matchTokenApproval(row, w))
    if (where.owner_eq != null && row.owner !== where.owner_eq) return false
    if (where.token_eq != null && row.token !== where.token_eq) return false
    if (where.spender_eq != null && row.spender !== where.spender_eq) return false
    if (where.active_eq != null && Boolean(row.active) !== where.active_eq) return false
    return true
}

export function matchTokenApprovalEvent(row, where) {
    if (!where) return true
    if (where.AND) return where.AND.every(w => matchTokenApprovalEvent(row, w))
    if (where.OR) return where.OR.some(w => matchTokenApprovalEvent(row, w))
    if (where.owner_eq != null && row.owner !== where.owner_eq) return false
    if (where.token_eq != null && row.token !== where.token_eq) return false
    if (where.spender_eq != null && row.spender !== where.spender_eq) return false
    return true
}

export const NFT_LONG_ID = '9968810016570851321563000000'

const NFT_KINDS = [
    {name: 'Numen Genesis Stones', symbol: 'NGS'},
    {name: 'PoScan Artifacts', symbol: 'PSA'},
    {name: 'Numen Domains', symbol: 'NNS'},
    {name: 'Numen Badges', symbol: 'NBADGE'},
    {name: 'Founding Validators', symbol: 'FVAL'},
]

export function nftCollection(n, standard = 'ERC721', traits = {}) {
    const kind = NFT_KINDS[n % NFT_KINDS.length]
    const is721 = standard === 'ERC721'
    const tokenCount = is721 ? Math.max(1, Math.round(10_000 / (n + 1))) : Math.max(1, 40 - n * 5)
    const holderCount = is721 ? Math.max(1, Math.round(1_842 / (n + 1))) : Math.max(1, 204 - n * 25)
    const transferCount = is721 ? Math.max(1, Math.round(24_619 / (n + 1))) : Math.max(1, 1_271 - n * 150)
    const deployHeight = 512_000 + n * 4_000
    return {
        id: evmAddress(2000 + n),
        standard,
        ...kind,
        totalSupply: is721 ? String(tokenCount) : null,
        tokenCount,
        holderCount,
        transferCount,
        deployTx: deployTx(deployHeight, evmAddress(n % 5)),
        firstBlock: deployHeight,
        ...NO_PROXY,
        ...traits,
    }
}

export function nftToken(col, tokenId, traits = {}) {
    const idStr = String(tokenId)
    const is721 = col.standard === 'ERC721'
    const lastBlock = HEAD - 12
    return {
        id: `${col.id}-${idStr}`,
        tokenId: idStr,
        owner: is721 ? evmAddress(Number(BigInt(tokenId) % 20n) + 1) : null,
        totalSupply: is721 ? null : '1000',
        holderCount: is721 ? 1 : 15,
        transferCount: is721 ? 2 : 11,
        firstBlock: col.firstBlock,
        lastTransferBlock: lastBlock,
        lastTransferTimestamp: at(lastBlock),
        ...traits,
    }
}

export function nftHolder(col, address, n = 0, traits = {}) {
    const is721 = col.standard === 'ERC721'
    const count = Math.max(1, is721 ? Math.round(612 / (n + 1)) : 24 - n * 2)
    const lastBlock = HEAD - (n + 1) * 15
    return {
        id: `${col.id}-${address}`,
        address,
        balance: is721 ? String(count) : null,
        tokenTypeCount: count,
        lastTransferBlock: lastBlock,
        lastTransferTimestamp: at(lastBlock),
        ...traits,
    }
}

export function nftBalance(col, tokenId, owner, amount = '1', n = 0, traits = {}) {
    const idStr = String(tokenId)
    const lastBlock = HEAD - (n + 1) * 10
    return {
        id: `${col.id}-${idStr}-${owner}`,
        tokenId: idStr,
        owner,
        balance: String(amount),
        lastTransferBlock: lastBlock,
        lastTransferTimestamp: at(lastBlock),
        ...traits,
    }
}

export function nftTransfer(col, tokenId, height, index, traits = {}) {
    const is721 = col.standard === 'ERC721'
    return {
        id: `${evmTxHash(height, index)}-${index}`,
        standard: col.standard,
        operator: is721 ? null : evmAddress(index % 5),
        from: evmAddress(index % 7),
        to: evmAddress((index % 7) + 7),
        tokenId: String(tokenId),
        amount: is721 ? '1' : String((index + 1) * 10),
        batchIndex: null,
        timestamp: at(height),
        collection: {id: col.id, standard: col.standard, name: col.name, symbol: col.symbol},
        transaction: {id: evmTxHash(height, index)},
        extrinsic: {id: squidId(height, index + 1)},
        block: {height},
        ...traits,
    }
}

const dayBefore = days => new Date(HEAD_TIME - days * 86_400_000).toISOString().slice(0, 10)

// sparse daily token stats oldest first, head day last. every fifth day is
// quiet and writes no row so carry-forward is exercised; every fourth active day
// mints and every sixth burns, with overlap days carrying both
export function tokenDayRows(tok, count, {quiet = true, nullSupply = false} = {}) {
    const dec = tok.decimals ?? 0
    let supply = 10_000_000
    let holderCount = 920
    const out = []
    for (let i = 0; i < count; i++) {
        const back = count - 1 - i
        if (quiet && back > 0 && back % 5 === 3) continue
        const k = i + 1
        const minted = k % 4 === 0 ? 250_000 + (k % 3) * 100_000 : 0
        const burned = k % 6 === 0 ? 120_000 + (k % 2) * 80_000 : 0
        supply += minted - burned
        holderCount += k % 7 === 0 ? -4 : 6 + (k % 5)
        const baseVol = 180_000 + ((k * 73_129) % 420_000)
        const transfers = 40 + ((k * 37) % 160)
        const transferAccounts = Math.max(12, Math.round(transfers * 0.42))
        const day = dayBefore(back)
        out.push({
            id: `${day}-${tok.id}`,
            day,
            transfers,
            transferVolume: units(baseVol + minted + burned, dec),
            transferAccounts,
            mintCount: minted > 0 ? 1 + (k % 2) : 0,
            mintVolume: units(minted, dec),
            burnCount: burned > 0 ? 1 : 0,
            burnVolume: units(burned, dec),
            totalSupply: nullSupply ? null : units(supply, dec),
            holderCount,
        })
    }
    return out
}

// sparse daily contract stats oldest first, head day last. every fifth day is
// quiet and writes no row so zero-filling is exercised
export function contractDayRows(addr, count, {quiet = true, failEvery = 3} = {}) {
    const out = []
    for (let i = 0; i < count; i++) {
        const back = count - 1 - i
        if (quiet && back > 0 && back % 5 === 3) continue
        const k = i + 1
        const calls = 28 + ((k * 43) % 150)
        const failedCalls = failEvery > 0 && k % failEvery === 0 ? Math.max(1, Math.floor(calls * 0.06)) : 0
        const callers = Math.max(4, Math.min(calls, Math.round(calls * 0.36)))
        const gasUsed = BigInt(calls) * BigInt(48_000 + ((k * 7_919) % 36_000))
        const fees = gasUsed * (1000n * GWEI)
        const day = dayBefore(back)
        out.push({
            id: `${day}-${addr}`,
            day,
            contract: addr,
            calls,
            failedCalls,
            callers,
            gasUsed: gasUsed.toString(),
            fees: fees.toString(),
        })
    }
    return out
}

export const CONTRACT_METHOD_SELECTORS = [
    SELECTOR.transfer,
    SELECTOR.approve,
    SELECTOR.transferFrom,
    '0x38ed1739', // swapExactTokensForTokens
    '0xe8e33700', // addLiquidity
    '0xbaa2abde', // removeLiquidity
    '0x2e1a7d4d', // withdraw
    null, // Fallback
]

function partitionCalls(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0)
    const parts = weights.map(w => Math.max(1, Math.floor((total * w) / sum)))
    let diff = total - parts.reduce((a, b) => a + b, 0)
    for (let i = 0; diff > 0; i = (i + 1) % parts.length) {
        parts[i] += 1
        diff -= 1
    }
    for (let i = parts.length - 1; diff < 0; i = (i - 1 + parts.length) % parts.length) {
        if (parts[i] > 1) {
            parts[i] -= 1
            diff += 1
        }
    }
    return parts
}

// 30d method rows for Calling Overview, partitioning each day's exact call count
export function contractMethodDayRows(addr, days, selectors = CONTRACT_METHOD_SELECTORS) {
    const out = []
    for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const {day, calls: dayCalls, failedCalls: dayFailed = 0} = days[dIdx]
        if (dayCalls <= 0 || selectors.length === 0) continue
        const count = Math.min(selectors.length, dayCalls)
        const weights = Array.from({length: count}, (_, i) => Math.max(1, Math.round(64 / (i + 1.15)) + ((dIdx * 3 + i) % 5)))
        const shares = partitionCalls(dayCalls, weights)
        for (let i = 0; i < count; i++) {
            const selector = selectors[i]
            out.push({
                id: `${day}-${addr}-${selector ?? ''}`,
                day,
                contract: addr,
                selector,
                calls: shares[i],
                failedCalls: i === 0 ? Math.min(dayFailed, shares[i]) : 0,
            })
        }
    }
    return out
}

// per-day caller rows for Calling Overview and Details, partitioning each day's exact call count
export function contractCallerDayRows(addr, days, callerCount = 8) {
    const out = []
    for (let dIdx = 0; dIdx < days.length; dIdx++) {
        const {day, calls: dayCalls} = days[dIdx]
        if (dayCalls <= 0 || callerCount <= 0) continue
        const count = Math.min(callerCount, dayCalls)
        const weights = Array.from({length: count}, (_, i) => Math.max(1, Math.round(55 / (i + 1)) + ((dIdx * 2 + i) % 4)))
        const shares = partitionCalls(dayCalls, weights)
        for (let i = 0; i < count; i++) {
            const caller = evmAddress(200 + i)
            out.push({
                id: `${day}-${addr}-${caller}`,
                day,
                contract: addr,
                caller,
                calls: shares[i],
            })
        }
    }
    return out
}
