import {isH160} from './evm'

export type NftStandard = 'ERC721' | 'ERC1155'

export const UINT256_MAX = (1n << 256n) - 1n

export const NFT_TOTAL_SUPPLY_TIP = "Returned by the contract's totalSupply method"
export const NFT_TOKEN_IDS_TIP = 'Distinct token IDs currently held in this collection'
export const NFT_HOLDERS_TIP = 'Accounts holding the token'
export const NFT_TOKEN_HOLDERS_TIP = 'Number of the holders of this token ID'
export const NFT_TRANSFERS_TOTAL_TIP = 'The number of times this token was transferred'
export const NFT_TRANSFERS_YESTERDAY_TIP = "Number of the token's transfers for the last day (00:00:00 to 23:59:59 UTC), updated at 00:00:00 each day."
export const NFT_ISSUER_TIP = 'The account which issued the token'
export const NFT_ISSUING_TIME_TIP = "Date of token's issuance"
export const NFT_HOLDER_TIP = 'Current holder of this token ID'
export const NFT_RECENT_TRANSFERS_TIP = 'Latest transaction time of the token held by this account'
export const NFT_ID_TYPE_TIP = 'Type of the token ID held by this account'
export const NFT_LATEST_TXN_TIME_TIP = 'Latest transaction time of this token ID'

export const nftTokenIdTip = (standard: string) => (standard === 'ERC1155' ? 'ID of the ERC1155 Token' : 'ID of the ERC721 Token')

export const nftContractTip = (standard: string) =>
    standard === 'ERC1155' ? 'The smart contract which issued this ERC1155 token' : 'The smart contract which issued this ERC721 token'

// evm-proxy-detection's names for the kinds it tells apart, any other shows as stored
export const PROXY_KIND: Record<string, string> = {
    Eip1167: 'EIP-1167',
    Eip1967Direct: 'EIP-1967',
    Eip1967Beacon: 'EIP-1967 beacon',
    Eip1822: 'EIP-1822',
    Eip2535Diamond: 'EIP-2535',
    Eip897: 'EIP-897',
}

// an EIP-1167 clone has its target baked into its code
export const proxyUpgradeable = (kind: string) => (kind === 'Eip1167' ? 'fixed' : 'upgradeable')

export const DAY_MS = 86_400_000

export function utcYesterdayWindows(headIso: string | null) {
    if (headIso == null) return null
    const ms = Date.parse(headIso)
    if (!Number.isFinite(ms)) return null
    const todayMs = Math.floor(ms / DAY_MS) * DAY_MS
    return {
        prevDayStart: new Date(todayMs - 2 * DAY_MS).toISOString(),
        yesterdayStart: new Date(todayMs - DAY_MS).toISOString(),
        todayStart: new Date(todayMs).toISOString(),
    }
}

export function shortTokenId(id: string): string {
    if (id.length <= 14) return id
    return `${id.slice(0, 6)}…${id.slice(-6)}`
}

export function parseUint256(raw: string): string | null {
    const clean = raw.trim().replace(/^#/, '').replace(/[\s,]/g, '')
    if (!/^\d+$/.test(clean)) return null
    const n = BigInt(clean)
    if (n > UINT256_MAX) return null
    return n.toString()
}

export type NftInventorySearch =
    | {kind: 'empty'}
    | {kind: 'owner'; owner: string}
    | {kind: 'tokenId'; tokenId: string}
    | {kind: 'invalid'}

export function parseNftInventorySearch(raw: string, standard: string): NftInventorySearch {
    const trimmed = raw.trim()
    if (!trimmed) return {kind: 'empty'}
    if (standard === 'ERC721' && isH160(trimmed)) return {kind: 'owner', owner: trimmed.toLowerCase()}
    const tokenId = parseUint256(trimmed)
    if (tokenId != null) return {kind: 'tokenId', tokenId}
    return {kind: 'invalid'}
}
