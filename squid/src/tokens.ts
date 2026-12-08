import type {BlockHeader} from '@subsquid/substrate-processor'
import pLimit from 'p-limit'
import {In} from 'typeorm'
import {BatchData} from './batch'
import {ZERO_ADDRESS, fetchErc20Balance, fetchErc20Metadata, fetchErc20Supply, fetchPair, fetchProxy} from './evm'
import type {EvmState} from './evmState'
import {EvmTransaction, Token, TokenDayStat, TokenHolder, TokenTransfer, TokenTransferAccountDay} from './model'
import type {Fields} from './processor'

const DAY = (at: Date) => at.toISOString().slice(0, 10)

// metadata, supply and balances are what the contracts answer at the closing
// block of each touched UTC day, never a running sum of logs. a token re-reads
// whenever it logs or is called, so a proxy upgrade, new symbol or non-transfer
// supply change lands without a Transfer event
export async function finalizeTokens(
    ctx: {store: any},
    batch: BatchData,
    lastHeader: BlockHeader<Fields>,
    getEvmState: () => Promise<EvmState>,
    getEvmStateAt: (header: BlockHeader<Fields>) => Promise<EvmState>,
    createTxs: (ctx: any, batch: BatchData, ids: string[]) => Promise<Map<string, EvmTransaction>>,
    concurrency = 8
): Promise<void> {
    const tokenIds = [...new Set(batch.erc20Queue.map(q => q.token))]
    const reached = new Set([...tokenIds, ...batch.evmLogs.map(l => l.address), ...batch.evmTxs.flatMap(t => (t.to ? [t.to] : []))])
    if (reached.size === 0) return

    const storedTokens: Token[] = await ctx.store.find(Token, {where: {id: In([...reached])}, relations: {deployTx: true}})
    const tokens = new Map(storedTokens.map(t => [t.id, t]))
    const newTokenIds = tokenIds.filter(id => !tokens.has(id))
    if (newTokenIds.length === 0 && tokens.size === 0) return

    const headState = await getEvmState()
    const created = await createTxs(ctx, batch, newTokenIds)
    const limit = pLimit(concurrency)
    const pairs = new Map(await Promise.all(newTokenIds.map(id => limit(async () => [id, await fetchPair(headState, id)] as const))))

    const dayTokens = new Map<string, Set<string>>()
    const dayTransfers = new Map<string, typeof batch.erc20Queue>()
    const dayHolders = new Map<string, Set<string>>()
    const allHolderIds = new Set<string>()
    const accountDayIdSet = new Set<string>()

    const markTokenDay = (day: string, tokenId: string) => {
        let set = dayTokens.get(day)
        if (set == null) dayTokens.set(day, (set = new Set()))
        set.add(tokenId)
    }

    for (const q of batch.erc20Queue) {
        let token = tokens.get(q.token)
        if (token == null) {
            const deployTx = created.get(q.token) ?? null
            token = new Token({
                id: q.token,
                ...pairs.get(q.token)!,
                holderCount: 0,
                transferCount: 0,
                deployTx,
                firstBlock: Math.min(deployTx?.block?.height ?? q.block.height, q.block.height),
            })
            tokens.set(q.token, token)
        }
        token.transferCount += 1
        batch.tokenTransfers.push(
            new TokenTransfer({
                id: q.id,
                token,
                from: q.from,
                to: q.to,
                amount: q.amount,
                thirdParty: q.thirdParty,
                transaction: q.tx,
                extrinsic: q.extrinsic,
                block: q.block,
                blockHeight: q.block.height,
                logIndex: q.logIndex,
                timestamp: q.timestamp,
            })
        )
        const day = DAY(q.timestamp)
        markTokenDay(day, q.token)
        let list = dayTransfers.get(day)
        if (list == null) dayTransfers.set(day, (list = []))
        list.push(q)
        let hSet = dayHolders.get(day)
        if (hSet == null) dayHolders.set(day, (hSet = new Set()))
        for (const addr of [q.from, q.to]) {
            if (addr === ZERO_ADDRESS) continue
            const holderId = `${q.token}-${addr}`
            hSet.add(holderId)
            allHolderIds.add(holderId)
            accountDayIdSet.add(`${day}-${q.token}-${addr}`)
        }
    }

    for (const l of batch.evmLogs) {
        if (tokens.has(l.address) && l.block.timestamp != null) markTokenDay(DAY(l.block.timestamp), l.address)
    }
    for (const t of batch.evmTxs) {
        if (t.to != null && tokens.has(t.to)) markTokenDay(DAY(t.timestamp), t.to)
    }

    const dayStatIds: string[] = []
    for (const [day, tSet] of dayTokens) {
        for (const tokenId of tSet) dayStatIds.push(`${day}-${tokenId}`)
    }
    const accountDayIds = [...accountDayIdSet]

    // keep store reads sequential on the single transaction client
    const storedHolders: TokenHolder[] =
        allHolderIds.size > 0
            ? await ctx.store.find(TokenHolder, {
                  where: {id: In([...allHolderIds])},
                  relations: {token: true},
              })
            : []
    const storedDays: TokenDayStat[] =
        dayStatIds.length > 0
            ? await ctx.store.find(TokenDayStat, {
                  where: {id: In(dayStatIds)},
                  relations: {token: true},
              })
            : []
    const storedAccountDays: TokenTransferAccountDay[] =
        accountDayIds.length > 0 ? await ctx.store.findBy(TokenTransferAccountDay, {id: In(accountDayIds)}) : []

    const holders = new Map(storedHolders.map(x => [x.id, x]))
    const tokenDays = new Map(storedDays.map(x => [x.id, x]))
    const seenAccountDays = new Set(storedAccountDays.map(x => x.id))
    const newAccountDays: TokenTransferAccountDay[] = []

    await Promise.all(
        [...tokens.values()].map(token =>
            limit(async () => {
                const [meta, proxy] = await Promise.all([fetchErc20Metadata(headState, token.id), fetchProxy(headState, token.id)])
                Object.assign(token, meta, proxy)
            })
        )
    )

    const getDayStat = (day: string, token: Token): TokenDayStat => {
        const id = `${day}-${token.id}`
        let row = tokenDays.get(id)
        if (row == null) {
            row = new TokenDayStat({
                id,
                day,
                token,
                transfers: 0,
                transferVolume: 0n,
                transferAccounts: 0,
                mintCount: 0,
                mintVolume: 0n,
                burnCount: 0,
                burnVolume: 0n,
                totalSupply: null,
                holderCount: token.holderCount,
            })
            tokenDays.set(id, row)
        } else {
            row.token = token
        }
        return row
    }

    const sortedDays = [...dayTokens.keys()].sort()
    for (const day of sortedDays) {
        const delta = batch.dayDeltas.get(day)
        if (delta == null) throw new Error(`missing day delta for token day ${day}`)
        const dayHeader = delta.header as BlockHeader<Fields>
        const dayState = dayHeader.height === lastHeader.height ? headState : await getEvmStateAt(dayHeader)

        for (const q of dayTransfers.get(day) ?? []) {
            const token = tokens.get(q.token)!
            const row = getDayStat(day, token)
            row.transfers += 1
            row.transferVolume += q.amount
            if (q.from === ZERO_ADDRESS) {
                row.mintCount += 1
                row.mintVolume += q.amount
            }
            if (q.to === ZERO_ADDRESS) {
                row.burnCount += 1
                row.burnVolume += q.amount
            }
            for (const addr of [q.from, q.to]) {
                if (addr === ZERO_ADDRESS) continue
                const accKey = `${day}-${q.token}-${addr}`
                if (seenAccountDays.has(accKey)) continue
                seenAccountDays.add(accKey)
                newAccountDays.push(new TokenTransferAccountDay({id: accKey, day, token: q.token, account: addr}))
                row.transferAccounts += 1
            }
        }

        const touched = [...dayTokens.get(day)!]
        await Promise.all(
            touched.map(tokenId =>
                limit(async () => {
                    const token = tokens.get(tokenId)!
                    const supply = await fetchErc20Supply(dayState, tokenId)
                    token.totalSupply = supply
                    getDayStat(day, token).totalSupply = supply
                })
            )
        )

        const holderIds = [...(dayHolders.get(day) ?? [])]
        await Promise.all(
            holderIds.map(id =>
                limit(async () => {
                    const [tokenId, addr] = id.split('-')
                    const token = tokens.get(tokenId)!
                    const holder =
                        holders.get(id) ??
                        new TokenHolder({
                            id,
                            token,
                            address: addr,
                            transferInVolume: 0n,
                            transferOutVolume: 0n,
                            transferInCount: 0,
                            transferOutCount: 0,
                            firstInBlock: null,
                        })
                    const before = holder.balance ?? 0n
                    holder.balance = await fetchErc20Balance(dayState, tokenId, addr)
                    const after = holder.balance ?? 0n
                    if (before === 0n && after > 0n) token.holderCount += 1
                    if (before > 0n && after === 0n) token.holderCount -= 1
                    holders.set(id, holder)
                })
            )
        )

        for (const tokenId of touched) {
            const token = tokens.get(tokenId)!
            getDayStat(day, token).holderCount = token.holderCount
        }
    }

    batch.tokens = [...tokens.values()]
    batch.holders = [...holders.values()]
    batch.tokenDays = [...tokenDays.values()]
    batch.tokenTransferAccountDays = newAccountDays
}
