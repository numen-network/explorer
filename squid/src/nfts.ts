import pLimit from 'p-limit'
import {In} from 'typeorm'
import {BatchData} from './batch'
import {
    ZERO_ADDRESS,
    fetchErc1155Balance,
    fetchErc1155TokenSupply,
    fetchErc20Balance,
    fetchErc20Supply,
    fetchErc721Owner,
    fetchNftMetadata,
    fetchProxy,
} from './evm'
import type {EvmState} from './evmState'
import {EvmTransaction, NftBalance, NftCollection, NftHolder, NftToken, NftTransfer} from './model'
import type {Ctx} from './processor'

const FETCH_CONCURRENCY = 8

interface Moment {
    block: number
    timestamp: Date
}

function newest(prev: Moment | undefined, next: Moment): Moment {
    if (prev == null || next.block > prev.block || (next.block === prev.block && next.timestamp > prev.timestamp)) return next
    return prev
}

function tokenKey(collection: string, tokenId: bigint): string {
    return `${collection}-${tokenId}`
}

function balanceKey(collection: string, tokenId: bigint, owner: string): string {
    return `${collection}-${tokenId}-${owner}`
}

function holderKey(collection: string, address: string): string {
    return `${collection}-${address}`
}

// metadata, supply, ownership and balances come from the contracts at the batch
// head, never from replaying logs alone. existing collections re-read whenever
// they log or are called, matching finalizeTokens
export async function finalizeNfts(
    ctx: Ctx,
    batch: BatchData,
    getEvmState: () => Promise<EvmState>,
    createTxs: (ctx: Ctx, batch: BatchData, ids: string[]) => Promise<Map<string, EvmTransaction>>
): Promise<void> {
    const queueIds = [...new Set(batch.nftQueue.map(q => q.collection))]
    const reached = new Set([...queueIds, ...batch.evmLogs.map(l => l.address), ...batch.evmTxs.flatMap(t => (t.to ? [t.to] : []))])
    if (reached.size === 0) return

    // load deployTx relation so upserting a batch containing both new and existing
    // collections never blanks an existing collection's deploy_tx_id
    const storedCollections = await ctx.store.find(NftCollection, {where: {id: In([...reached])}, relations: {deployTx: true}})
    if (queueIds.length === 0 && storedCollections.length === 0) return

    const collections = new Map(storedCollections.map(c => [c.id, c]))
    const state = await getEvmState()
    const created = await createTxs(ctx, batch, queueIds.filter(id => !collections.has(id)))

    const tokenIds = new Set<string>()
    const balanceIds = new Set<string>()
    const holderIds = new Set<string>()
    for (const q of batch.nftQueue) {
        tokenIds.add(tokenKey(q.collection, q.tokenId))
        for (const addr of [q.from, q.to]) {
            if (addr === ZERO_ADDRESS) continue
            balanceIds.add(balanceKey(q.collection, q.tokenId, addr))
            holderIds.add(holderKey(q.collection, addr))
        }
    }

    const storedTokens = tokenIds.size > 0 ? await ctx.store.find(NftToken, {where: {id: In([...tokenIds])}, relations: {collection: true}}) : []
    const tokens = new Map(storedTokens.map(t => [t.id, t]))
    const prevOwners = new Map<string, string | null>()
    for (const t of storedTokens) {
        prevOwners.set(t.id, t.owner ?? null)
        if (t.owner != null) {
            balanceIds.add(balanceKey(t.collection.id, t.tokenId, t.owner))
            holderIds.add(holderKey(t.collection.id, t.owner))
        }
    }

    const storedBalances =
        balanceIds.size > 0 ? await ctx.store.find(NftBalance, {where: {id: In([...balanceIds])}, relations: {collection: true, item: true}}) : []
    const storedHolders = holderIds.size > 0 ? await ctx.store.find(NftHolder, {where: {id: In([...holderIds])}, relations: {collection: true}}) : []

    const balances = new Map(storedBalances.map(b => [b.id, b]))
    const holders = new Map(storedHolders.map(h => [h.id, h]))

    const balanceMoment = new Map<string, Moment>()
    const holderMoment = new Map<string, Moment>()
    const erc721Tokens = new Set<string>()
    const erc721TokenParties = new Map<string, Set<string>>()
    const erc721Holders = new Set<string>()
    const erc1155Tokens = new Set<string>()
    const erc1155BalanceKeys = new Map<string, {collectionId: string; tokenId: bigint; owner: string}>()

    for (const q of batch.nftQueue) {
        let collection = collections.get(q.collection)
        if (collection == null) {
            const deployTx = created.get(q.collection) ?? null
            collection = new NftCollection({
                id: q.collection,
                standard: q.standard,
                name: null,
                symbol: null,
                totalSupply: null,
                tokenCount: 0,
                holderCount: 0,
                transferCount: 0,
                deployTx,
                firstBlock: Math.min(deployTx?.block?.height ?? q.block.height, q.block.height),
                proxyType: null,
                implementations: null,
            })
            collections.set(q.collection, collection)
        }
        collection.transferCount += 1

        const m: Moment = {block: q.block.height, timestamp: q.timestamp}
        const tId = tokenKey(q.collection, q.tokenId)
        let token = tokens.get(tId)
        if (token == null) {
            token = new NftToken({
                id: tId,
                collection,
                tokenId: q.tokenId,
                owner: null,
                totalSupply: null,
                holderCount: 0,
                transferCount: 0,
                firstBlock: q.block.height,
                lastTransferBlock: q.block.height,
                lastTransferTimestamp: q.timestamp,
            })
            tokens.set(tId, token)
            prevOwners.set(tId, null)
        }
        token.transferCount += 1
        token.firstBlock = Math.min(token.firstBlock, q.block.height)
        const latestTok = newest({block: token.lastTransferBlock, timestamp: token.lastTransferTimestamp}, m)
        token.lastTransferBlock = latestTok.block
        token.lastTransferTimestamp = latestTok.timestamp

        batch.nftTransfers.push(
            new NftTransfer({
                id: q.id,
                collection,
                standard: q.standard,
                operator: q.operator,
                from: q.from,
                to: q.to,
                tokenId: q.tokenId,
                amount: q.amount,
                batchIndex: q.batchIndex,
                transaction: q.tx,
                extrinsic: q.extrinsic,
                block: q.block,
                blockHeight: q.block.height,
                logIndex: q.logIndex,
                timestamp: q.timestamp,
            })
        )

        if (collection.standard === 'ERC721') {
            erc721Tokens.add(tId)
            let parties = erc721TokenParties.get(tId)
            if (parties == null) erc721TokenParties.set(tId, (parties = new Set()))
            const prev = prevOwners.get(tId)
            if (prev != null) {
                parties.add(prev)
                erc721Holders.add(holderKey(collection.id, prev))
            }
            for (const addr of [q.from, q.to]) {
                if (addr === ZERO_ADDRESS) continue
                parties.add(addr)
                const bId = balanceKey(collection.id, q.tokenId, addr)
                const hId = holderKey(collection.id, addr)
                balanceMoment.set(bId, newest(balanceMoment.get(bId), m))
                holderMoment.set(hId, newest(holderMoment.get(hId), m))
                erc721Holders.add(hId)
            }
        } else {
            erc1155Tokens.add(tId)
            for (const addr of [q.from, q.to]) {
                if (addr === ZERO_ADDRESS) continue
                const bId = balanceKey(collection.id, q.tokenId, addr)
                const hId = holderKey(collection.id, addr)
                balanceMoment.set(bId, newest(balanceMoment.get(bId), m))
                holderMoment.set(hId, newest(holderMoment.get(hId), m))
                erc1155BalanceKeys.set(bId, {collectionId: collection.id, tokenId: q.tokenId, owner: addr})
            }
        }
    }

    const limit = pLimit(FETCH_CONCURRENCY)

    await Promise.all(
        [...collections.values()].map(collection =>
            limit(async () => {
                const [meta, proxy, totalSupply] = await Promise.all([
                    fetchNftMetadata(state, collection.id),
                    fetchProxy(state, collection.id),
                    collection.standard === 'ERC721' ? fetchErc20Supply(state, collection.id) : Promise.resolve(null),
                ])
                Object.assign(collection, meta, proxy, {totalSupply})
            })
        )
    )

    const fetchedOwners = new Map<string, string | null>()
    await Promise.all(
        [...erc721Tokens].map(tId =>
            limit(async () => {
                const token = tokens.get(tId)!
                fetchedOwners.set(tId, await fetchErc721Owner(state, token.collection.id, token.tokenId))
            })
        )
    )

    // an ERC721 ownerOf can name a holder not seen in Transfer from/to; load any
    // such balance or holder rows before applying counts
    const extraBalanceIds: string[] = []
    const extraHolderIds: string[] = []
    for (const [tId, owner] of fetchedOwners) {
        if (owner == null) continue
        const token = tokens.get(tId)!
        erc721TokenParties.get(tId)?.add(owner)
        const bId = balanceKey(token.collection.id, token.tokenId, owner)
        const hId = holderKey(token.collection.id, owner)
        erc721Holders.add(hId)
        if (!balances.has(bId) && !balanceIds.has(bId)) extraBalanceIds.push(bId)
        if (!holders.has(hId) && !holderIds.has(hId)) extraHolderIds.push(hId)
    }
    if (extraBalanceIds.length > 0) {
        for (const b of await ctx.store.find(NftBalance, {where: {id: In(extraBalanceIds)}, relations: {collection: true, item: true}})) {
            balances.set(b.id, b)
        }
    }
    if (extraHolderIds.length > 0) {
        for (const h of await ctx.store.find(NftHolder, {where: {id: In(extraHolderIds)}, relations: {collection: true}})) {
            holders.set(h.id, h)
        }
    }

    const fetchedErc721HolderBalances = new Map<string, bigint | null>()
    await Promise.all(
        [...erc721Holders].map(hId =>
            limit(async () => {
                const sep = hId.indexOf('-')
                const collectionId = hId.slice(0, sep)
                const addr = hId.slice(sep + 1)
                fetchedErc721HolderBalances.set(hId, await fetchErc20Balance(state, collectionId, addr))
            })
        )
    )

    await Promise.all(
        [...erc1155Tokens].map(tId =>
            limit(async () => {
                const token = tokens.get(tId)!
                token.totalSupply = await fetchErc1155TokenSupply(state, token.collection.id, token.tokenId)
            })
        )
    )

    const fetchedErc1155Balances = new Map<string, bigint | null>()
    await Promise.all(
        [...erc1155BalanceKeys.entries()].map(([bId, {collectionId, tokenId, owner}]) =>
            limit(async () => {
                fetchedErc1155Balances.set(bId, await fetchErc1155Balance(state, collectionId, owner, tokenId))
            })
        )
    )

    const getOrCreateHolder = (collection: NftCollection, addr: string, fallback: Moment): NftHolder => {
        const hId = holderKey(collection.id, addr)
        let holder = holders.get(hId)
        const m = holderMoment.get(hId) ?? fallback
        if (holder == null) {
            holder = new NftHolder({
                id: hId,
                collection,
                address: addr,
                balance: null,
                tokenTypeCount: 0,
                lastTransferBlock: m.block,
                lastTransferTimestamp: m.timestamp,
            })
            holders.set(hId, holder)
        } else {
            const latest = newest({block: holder.lastTransferBlock, timestamp: holder.lastTransferTimestamp}, m)
            holder.lastTransferBlock = latest.block
            holder.lastTransferTimestamp = latest.timestamp
        }
        return holder
    }

    // snapshot pre-batch ERC721 holder occupancy before tokenTypeCount mutates
    const erc721HolderWasHeld = new Map<string, boolean>()
    for (const hId of erc721Holders) {
        const existing = holders.get(hId)
        erc721HolderWasHeld.set(hId, existing != null && (existing.balance ?? BigInt(existing.tokenTypeCount)) > 0n)
    }

    const touchedBalances = new Map<string, NftBalance>()
    const touchedHolders = new Map<string, NftHolder>()

    for (const tId of erc721Tokens) {
        const token = tokens.get(tId)!
        const collection = token.collection
        const prevOwner = prevOwners.get(tId) ?? null
        const nextOwner = fetchedOwners.get(tId) ?? null
        const tokenFallback: Moment = {block: token.lastTransferBlock, timestamp: token.lastTransferTimestamp}

        token.owner = nextOwner
        token.holderCount = nextOwner != null ? 1 : 0
        if (prevOwner == null && nextOwner != null) collection.tokenCount += 1
        if (prevOwner != null && nextOwner == null) collection.tokenCount = Math.max(0, collection.tokenCount - 1)

        for (const addr of erc721TokenParties.get(tId) ?? []) {
            const bId = balanceKey(collection.id, token.tokenId, addr)
            const m = balanceMoment.get(bId) ?? tokenFallback
            let bal = balances.get(bId)
            const wasHeld = (bal?.balance ?? 0n) > 0n
            const nowBal = addr === nextOwner ? 1n : 0n
            if (bal == null) {
                bal = new NftBalance({
                    id: bId,
                    collection,
                    item: token,
                    tokenId: token.tokenId,
                    owner: addr,
                    balance: nowBal,
                    lastTransferBlock: m.block,
                    lastTransferTimestamp: m.timestamp,
                })
                balances.set(bId, bal)
            } else {
                bal.balance = nowBal
                const latest = newest({block: bal.lastTransferBlock, timestamp: bal.lastTransferTimestamp}, m)
                bal.lastTransferBlock = latest.block
                bal.lastTransferTimestamp = latest.timestamp
            }
            touchedBalances.set(bId, bal)

            const holder = getOrCreateHolder(collection, addr, m)
            if (!wasHeld && nowBal > 0n) holder.tokenTypeCount += 1
            if (wasHeld && nowBal === 0n) holder.tokenTypeCount = Math.max(0, holder.tokenTypeCount - 1)
            touchedHolders.set(holder.id, holder)
        }
    }

    for (const hId of erc721Holders) {
        const sep = hId.indexOf('-')
        const collection = collections.get(hId.slice(0, sep))!
        const addr = hId.slice(sep + 1)
        const holder = holders.get(hId) ?? getOrCreateHolder(collection, addr, holderMoment.get(hId)!)
        const wasHeld = erc721HolderWasHeld.get(hId) ?? false
        holder.balance = fetchedErc721HolderBalances.get(hId) ?? null
        const nowHeld = (holder.balance ?? BigInt(holder.tokenTypeCount)) > 0n
        if (!wasHeld && nowHeld) collection.holderCount += 1
        if (wasHeld && !nowHeld) collection.holderCount = Math.max(0, collection.holderCount - 1)
        touchedHolders.set(holder.id, holder)
    }

    for (const [bId, {collectionId, tokenId, owner}] of erc1155BalanceKeys) {
        const collection = collections.get(collectionId)!
        const token = tokens.get(tokenKey(collectionId, tokenId))!
        const m = balanceMoment.get(bId) ?? {block: token.lastTransferBlock, timestamp: token.lastTransferTimestamp}
        const fetchedBal = fetchedErc1155Balances.get(bId) ?? null
        let bal = balances.get(bId)
        const wasHeld = (bal?.balance ?? 0n) > 0n
        const nowHeld = (fetchedBal ?? 0n) > 0n

        if (bal == null) {
            bal = new NftBalance({
                id: bId,
                collection,
                item: token,
                tokenId,
                owner,
                balance: fetchedBal,
                lastTransferBlock: m.block,
                lastTransferTimestamp: m.timestamp,
            })
            balances.set(bId, bal)
        } else {
            bal.balance = fetchedBal
            const latest = newest({block: bal.lastTransferBlock, timestamp: bal.lastTransferTimestamp}, m)
            bal.lastTransferBlock = latest.block
            bal.lastTransferTimestamp = latest.timestamp
        }
        touchedBalances.set(bId, bal)

        const holder = getOrCreateHolder(collection, owner, m)
        if (!wasHeld && nowHeld) {
            if (token.holderCount === 0) collection.tokenCount += 1
            token.holderCount += 1
            if (holder.tokenTypeCount === 0) collection.holderCount += 1
            holder.tokenTypeCount += 1
        } else if (wasHeld && !nowHeld) {
            token.holderCount = Math.max(0, token.holderCount - 1)
            if (token.holderCount === 0) collection.tokenCount = Math.max(0, collection.tokenCount - 1)
            holder.tokenTypeCount = Math.max(0, holder.tokenTypeCount - 1)
            if (holder.tokenTypeCount === 0) collection.holderCount = Math.max(0, collection.holderCount - 1)
        }
        touchedHolders.set(holder.id, holder)
    }

    batch.nftCollections = [...collections.values()]
    batch.nftTokens = [...tokens.values()]
    batch.nftBalances = [...touchedBalances.values()]
    batch.nftHolders = [...touchedHolders.values()]
}
