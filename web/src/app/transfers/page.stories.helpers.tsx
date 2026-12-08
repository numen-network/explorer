import type {Decorator} from '@storybook/nextjs-vite'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {PRIME_KEY} from '../../../../mock/fixtures/accounts.js'
import {evmAddress, nftCollection, token, WTMR} from '../../../../mock/fixtures/evm.js'
import {chainInfo, GENESIS_HASH, HEAD} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'

export const PINNED_HEAD_AT = '2026-11-20T12:00:00.000Z'

export const HYPERLANE_BRIDGE = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
export const ORBIT_TOKEN = token(0)
export const POLARIS_TOKEN = token(1)
export const CONTRACT_ADDR = evmAddress(301)
export const GENESIS_STONES = nftCollection(0, 'ERC721')
export const POSCAN_ARTIFACTS = nftCollection(1, 'ERC721')
export const NUMEN_BADGES = nftCollection(3, 'ERC1155')
export const FOUNDING_VALIDATORS = nftCollection(4, 'ERC1155')

export const wellKnown: Decorator = Story => (
    <WellKnownProvider
        treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)}
        prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)}
        evmChainId={chainInfo.evmChainId}
        nativeErc20={chainInfo.nativeErc20}
        symbol={chainInfo.symbol}
    >
        <Story />
    </WellKnownProvider>
)

interface ConnectionWhere {
    timestamp_gte?: string
    standard_eq?: string
    AND?: unknown[]
}

export interface TransfersStoryOptions {
    transfers?: unknown[]
    tokenTransfers?: unknown[]
    nftTransfers?: unknown[]
    counts?: {
        native?: number
        erc20?: number
        erc20Filtered?: number
        erc721?: number
        erc1155?: number
    }
    headAt?: string | null
    totalVolume?: string
    yesterday?: {
        native?: number
        erc20?: number
        nft?: number
        volume?: string
    } | null
    tokens?: unknown[]
    nftCollections?: unknown[]
    contracts?: string[]
    searchParams?: Record<string, string>
}

export function transfersStory(opts: TransfersStoryOptions = {}) {
    const {
        transfers = [],
        tokenTransfers = [],
        nftTransfers = [],
        counts = {},
        headAt = PINNED_HEAD_AT,
        totalVolume = '0',
        yesterday = {native: 0, erc20: 0, nft: 0, volume: '0'},
        tokens = [WTMR, ORBIT_TOKEN, POLARIS_TOKEN],
        nftCollections = [GENESIS_STONES, POSCAN_ARTIFACTS, NUMEN_BADGES, FOUNDING_VALIDATORS],
        contracts = [HYPERLANE_BRIDGE, WTMR.id, ORBIT_TOKEN.id, POLARIS_TOKEN.id, CONTRACT_ADDR, GENESIS_STONES.id, POSCAN_ARTIFACTS.id, NUMEN_BADGES.id, FOUNDING_VALIDATORS.id],
        searchParams = {},
    } = opts

    const nativeTotal = counts.native ?? transfers.length
    const erc20Total = counts.erc20 ?? tokenTransfers.length
    const erc20Filtered = counts.erc20Filtered ?? tokenTransfers.length
    const erc721Total = counts.erc721 ?? nftTransfers.filter(t => (t as {standard?: string}).standard === 'ERC721').length
    const erc1155Total = counts.erc1155 ?? nftTransfers.filter(t => (t as {standard?: string}).standard === 'ERC1155').length

    return pageStory(
        {
            blocks: ({where}: {where?: {height_eq?: number}} = {}) =>
                where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH, cumTransfers: '0'}] : [{height: HEAD, timestamp: headAt, specVersion: 10200, cumTransfers: String(nativeTotal)}],
            transfers,
            transfersConnection: () => ({totalCount: nativeTotal}),
            tokenTransfers,
            tokenTransfersConnection: ({where}: {where?: ConnectionWhere} = {}) => {
                if (where?.timestamp_gte != null) return {totalCount: yesterday?.erc20 ?? 0}
                if (where?.AND != null) return {totalCount: erc20Filtered}
                return {totalCount: erc20Total}
            },
            nftTransfers,
            nftTransfersConnection: ({where}: {where?: ConnectionWhere} = {}) => {
                if (where?.timestamp_gte != null) return {totalCount: yesterday?.nft ?? 0}
                if (where?.standard_eq === 'ERC721') return {totalCount: erc721Total}
                if (where?.standard_eq === 'ERC1155') return {totalCount: erc1155Total}
                return {totalCount: erc721Total + erc1155Total}
            },
            dailyStats: ({where}: {where?: {id_eq?: string}} = {}) => {
                if (where?.id_eq != null) {
                    return yesterday == null ? [] : [{id: where.id_eq, transfers: yesterday.native ?? 0, transferVolume: yesterday.volume ?? '0'}]
                }
                return headAt == null ? [] : [{id: '2026-11-20', cumTransferVolume: totalVolume}]
            },
            tokens: ({where}: {where?: {id_in?: string[]}} = {}) => {
                const want = where?.id_in ? new Set(where.id_in.map(s => s.toLowerCase())) : null
                return (tokens as {id: string}[]).filter(t => !want || want.has(t.id.toLowerCase()))
            },
            nftCollections: ({where}: {where?: {id_in?: string[]}} = {}) => {
                const want = where?.id_in ? new Set(where.id_in.map(s => s.toLowerCase())) : null
                return (nftCollections as {id: string}[]).filter(c => !want || want.has(c.id.toLowerCase()))
            },
            evmAddresses: ({where}: {where?: {id_in?: string[]}} = {}) => {
                const want = where?.id_in ? new Set(where.id_in.map(s => s.toLowerCase())) : null
                return contracts.filter(c => !want || want.has(c.toLowerCase())).map(id => ({id}))
            },
        },
        {searchParams}
    )
}
