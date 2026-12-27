import {cache} from 'react'
import {loadTokenAssets} from './assets'
import {gql} from './gql'

export interface ChainProps {
    chain: string
    symbol: string
    decimals: number
    ss58: number
    blockTime: number
    existentialDeposit: string
    evmChainId: number
    nativeErc20: string
    sessionLength: number
    sessionOffset: number
    voteLockingPeriod: number
    submissionDeposit: string
    treasuryAccount: string
    burnUntil: number | null
    totalBondedEscrow: string | null
    genesis: string
}

interface InfoRow extends Omit<ChainProps, 'chain' | 'genesis'> {
    name: string
    head: number
    finalizedHead: number
}

export interface Heads {
    best: number
    finalized: number
    indexed: number
    indexedAt: string | null
}

export interface DbHead {
    height: number
    timestamp: string | null
    specVersion: number
}

const chainInfo = cache(async (): Promise<{info: InfoRow; genesis: string; dbHead: DbHead; prime: string | undefined; ongoing: number}> => {
    const {chainInfos, genesis, dbHead, primeStates, ongoing} = await gql<{
        chainInfos: InfoRow[]
        genesis: {hash: string}[]
        dbHead: DbHead[]
        primeStates: {account: {id: string}}[]
        ongoing: {totalCount: number}
    }>(
        `query {
            chainInfos(limit: 1) { name symbol decimals ss58 blockTime existentialDeposit evmChainId nativeErc20 sessionLength sessionOffset voteLockingPeriod submissionDeposit treasuryAccount burnUntil totalBondedEscrow head finalizedHead }
            genesis: blocks(where: {height_eq: 0}, limit: 1) { hash }
            dbHead: blocks(orderBy: height_DESC, limit: 1) { height timestamp specVersion }
            primeStates(limit: 1) { account { id } }
            ongoing: referendumsConnection(where: {status_eq: Ongoing}, orderBy: index_ASC) { totalCount }
        }`
    )
    if (!chainInfos[0]) throw new Error('chain info row is missing, the indexer has not written it yet')
    if (!genesis[0]) throw new Error('the genesis block is missing, the indexer has not written it yet')
    if (!dbHead[0]) throw new Error('the block table is empty, the indexer has not written it yet')
    await loadTokenAssets(chainInfos[0].evmChainId)
    return {
        info: chainInfos[0],
        genesis: genesis[0].hash,
        dbHead: dbHead[0],
        prime: primeStates[0]?.account.id,
        ongoing: ongoing.totalCount,
    }
})

export async function chainProps(): Promise<ChainProps> {
    const {info, genesis} = await chainInfo()
    const {name, head, finalizedHead, ...props} = info
    return {chain: name, genesis, ...props}
}

export async function chainHeads(): Promise<Heads> {
    const {info, dbHead} = await chainInfo()
    return {best: info.head, finalized: info.finalizedHead, indexed: dbHead.height, indexedAt: dbHead.timestamp}
}

export async function chainDbHead(): Promise<DbHead> {
    return (await chainInfo()).dbHead
}

export async function chainLayout(): Promise<{chain: ChainProps; heads: Heads; headSpec: number; prime: string | undefined; ongoing: number}> {
    const {info, genesis, dbHead, prime, ongoing} = await chainInfo()
    const {name, head, finalizedHead, ...props} = info
    return {
        chain: {chain: name, genesis, ...props},
        heads: {best: head, finalized: finalizedHead, indexed: dbHead.height, indexedAt: dbHead.timestamp},
        headSpec: dbHead.specVersion,
        prime,
        ongoing,
    }
}

// where a window of this many days opens, run back from the newest indexed
// block so a lagging indexer still spans real days. genesis has no timestamp
// to run back from, and a window with a null start matches no row
export const windowStart = (head: DbHead, days: number) => (head.timestamp == null ? null : new Date(Date.parse(head.timestamp) - days * 86400000).toISOString())
