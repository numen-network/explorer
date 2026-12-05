import type {ApprovalsView} from './actionFilters'
import {fmtBalance, fmtInt, shortHash} from './format'
import type {ApprovalNftInfo, ApprovalTokenInfo} from './gql'

// allowances at or above half of uint256 max read as unlimited in wallets and explorers
export const UNLIMITED_THRESHOLD = 1n << 255n
export const UINT256_MAX = (1n << 256n) - 1n

export type ApprovalAsset =
    | {kind: 'native'; address: string; symbol: string; decimals: number}
    | {kind: 'token'; token: ApprovalTokenInfo}
    | {kind: 'nft'; nft: ApprovalNftInfo}

export function isUnlimitedApproval(amount: string | bigint | null | undefined): boolean {
    if (amount == null) return false
    return BigInt(amount) >= UNLIMITED_THRESHOLD
}

export function approvalAmountTip(amount: string, decimals: number | null, symbol?: string | null): string {
    return decimals != null ? fmtBalance(amount, decimals, symbol ?? undefined) : fmtInt(amount)
}

export function approvalAssetLabel(addr: string, asset: ApprovalAsset | undefined): string {
    if (!asset) return shortHash(addr)
    switch (asset.kind) {
        case 'native':
            return `${asset.symbol} (native)`
        case 'token':
            return asset.token.symbol ?? asset.token.name ?? shortHash(addr)
        case 'nft':
            return asset.nft.name ?? asset.nft.symbol ?? shortHash(addr)
    }
}

export function approvalsHref(basePath: string, params: {view?: ApprovalsView; token?: string; spender?: string} = {}): string {
    const q = new URLSearchParams({tab: 'approvals'})
    if (params.view === 'history') {
        q.set('view', 'history')
        if (params.token) q.set('token', params.token)
        if (params.spender) q.set('spender', params.spender)
    }
    return `${basePath}?${q}`
}
