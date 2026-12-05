import pLimit from 'p-limit'
import {In} from 'typeorm'
import {BatchData} from './batch'
import {
    ZERO_ADDRESS,
    fetchErc20Allowance,
    fetchErc721Approved,
    fetchErc721Owner,
    fetchIsApprovedForAll,
    type ApprovalKind,
} from './evm'
import type {EvmState} from './evmState'
import {TokenApproval, TokenApprovalEvent} from './model'

const FETCH_CONCURRENCY = 8

function approvalId(kind: ApprovalKind, token: string, owner: string, spender: string, tokenId: bigint | null): string {
    if (kind === 'ERC20') return `erc20-${token}-${owner}-${spender}`
    if (kind === 'ERC721') return `erc721-${token}-${owner}-${spender}-${tokenId}`
    return `all-${token}-${owner}-${spender}`
}

function isNewer(block: number, logIndex: number, prevBlock: number, prevLogIndex: number): boolean {
    return block > prevBlock || (block === prevBlock && logIndex >= prevLogIndex)
}

// current allowances and NFT approval states are read back from the contracts at
// the batch head, so transferFrom spends and NFT transfers that emit no Approval
// event never leave stale grants behind
export async function finalizeApprovals(
    ctx: {store: any},
    batch: BatchData,
    getEvmState: () => Promise<EvmState>,
    concurrency = FETCH_CONCURRENCY
): Promise<void> {
    if (batch.approvalQueue.length === 0 && batch.erc20TransferFrom.size === 0 && batch.erc721MovedTokens.size === 0) return

    const slotIds = new Set<string>()
    const erc721RefreshTokens = new Set<string>(batch.erc721MovedTokens)

    for (const q of batch.approvalQueue) {
        batch.tokenApprovalEvents.push(
            new TokenApprovalEvent({
                id: q.id,
                kind: q.kind,
                token: q.token,
                owner: q.owner,
                spender: q.spender,
                tokenId: q.tokenId,
                amount: q.amount,
                approvedForAll: q.approvedForAll,
                transaction: q.tx,
                extrinsic: q.extrinsic,
                block: q.block,
                logIndex: q.logIndex,
                timestamp: q.timestamp,
            })
        )
        if (q.kind === 'ERC721') {
            erc721RefreshTokens.add(`${q.token}-${q.tokenId}`)
            if (q.spender !== ZERO_ADDRESS) slotIds.add(approvalId(q.kind, q.token, q.owner, q.spender, q.tokenId))
        } else {
            slotIds.add(approvalId(q.kind, q.token, q.owner, q.spender, null))
        }
    }

    const relations = {lastTransaction: true, lastExtrinsic: true}
    const approvals = new Map<string, TokenApproval>()

    if (slotIds.size > 0) {
        const stored: TokenApproval[] = await ctx.store.find(TokenApproval, {where: {id: In([...slotIds])}, relations})
        for (const row of stored) approvals.set(row.id, row)
    }

    if (batch.erc20TransferFrom.size > 0) {
        const tokens = new Set<string>()
        const owners = new Set<string>()
        for (const key of batch.erc20TransferFrom) {
            const sep = key.indexOf('-')
            tokens.add(key.slice(0, sep))
            owners.add(key.slice(sep + 1))
        }
        const candidates: TokenApproval[] = await ctx.store.find(TokenApproval, {
            where: {token: In([...tokens]), owner: In([...owners]), kind: 'ERC20', active: true},
            relations,
        })
        for (const row of candidates) {
            if (batch.erc20TransferFrom.has(`${row.token}-${row.owner}`) && !approvals.has(row.id)) {
                approvals.set(row.id, row)
            }
        }
    }

    if (erc721RefreshTokens.size > 0) {
        const collections = new Set<string>()
        const tokenIds = new Set<bigint>()
        for (const key of erc721RefreshTokens) {
            const sep = key.indexOf('-')
            collections.add(key.slice(0, sep))
            tokenIds.add(BigInt(key.slice(sep + 1)))
        }
        const candidates: TokenApproval[] = await ctx.store.find(TokenApproval, {
            where: {token: In([...collections]), kind: 'ERC721', tokenId: In([...tokenIds]), active: true},
            relations,
        })
        for (const row of candidates) {
            if (row.tokenId != null && erc721RefreshTokens.has(`${row.token}-${row.tokenId}`) && !approvals.has(row.id)) {
                approvals.set(row.id, row)
            }
        }
    }

    for (const q of batch.approvalQueue) {
        if (q.kind === 'ERC721' && q.spender === ZERO_ADDRESS) continue
        const id = approvalId(q.kind, q.token, q.owner, q.spender, q.tokenId)
        let row = approvals.get(id)
        if (row == null) {
            row = new TokenApproval({
                id,
                kind: q.kind,
                token: q.token,
                owner: q.owner,
                spender: q.spender,
                tokenId: q.tokenId,
                amount: null,
                approvedForAll: null,
                active: false,
                eventCount: 1,
                lastBlock: q.block.height,
                lastTimestamp: q.timestamp,
                lastLogIndex: q.logIndex,
                lastTransaction: q.tx,
                lastExtrinsic: q.extrinsic,
            })
            approvals.set(id, row)
        } else {
            row.eventCount += 1
            if (isNewer(q.block.height, q.logIndex, row.lastBlock, row.lastLogIndex)) {
                row.lastBlock = q.block.height
                row.lastTimestamp = q.timestamp
                row.lastLogIndex = q.logIndex
                row.lastTransaction = q.tx
                row.lastExtrinsic = q.extrinsic
            }
        }
    }

    if (approvals.size === 0) return

    const state = await getEvmState()
    const limit = pLimit(concurrency)

    const erc20Rows: TokenApproval[] = []
    const allRows: TokenApproval[] = []
    const erc721Rows: TokenApproval[] = []
    const erc721Tokens = new Map<string, {token: string; tokenId: bigint}>()

    for (const row of approvals.values()) {
        if (row.kind === 'ERC20') erc20Rows.push(row)
        else if (row.kind === 'ApprovalForAll') allRows.push(row)
        else if (row.kind === 'ERC721' && row.tokenId != null) {
            erc721Rows.push(row)
            erc721Tokens.set(`${row.token}-${row.tokenId}`, {token: row.token, tokenId: row.tokenId})
        }
    }

    await Promise.all([
        ...erc20Rows.map(row =>
            limit(async () => {
                const allowance = await fetchErc20Allowance(state, row.token, row.owner, row.spender)
                row.amount = allowance
                row.approvedForAll = null
                row.active = (allowance ?? 0n) > 0n
            })
        ),
        ...allRows.map(row =>
            limit(async () => {
                const approved = await fetchIsApprovedForAll(state, row.token, row.owner, row.spender)
                row.amount = null
                row.approvedForAll = approved
                row.active = approved === true
            })
        ),
    ])

    if (erc721Tokens.size > 0) {
        const erc721State = new Map<string, {owner: string | null; approved: string | null}>()
        await Promise.all(
            [...erc721Tokens.entries()].map(([key, {token, tokenId}]) =>
                limit(async () => {
                    const [owner, approved] = await Promise.all([fetchErc721Owner(state, token, tokenId), fetchErc721Approved(state, token, tokenId)])
                    erc721State.set(key, {owner, approved})
                })
            )
        )
        for (const row of erc721Rows) {
            const cur = erc721State.get(`${row.token}-${row.tokenId}`)
            row.amount = null
            row.approvedForAll = null
            row.active = cur != null && cur.owner === row.owner && cur.approved === row.spender
        }
    }

    batch.tokenApprovals = [...approvals.values()]
}
