import type {Decorator} from '@storybook/nextjs-vite'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import {PRIME_KEY} from '../../../../mock/fixtures/accounts.js'
import {chainInfo, GENESIS_HASH, HEAD, issuance, numn} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'

export const PINNED_HEAD_AT = '2026-11-20T12:00:00.000Z'

export const pinnedBlocks = ({where}: {where?: {height_eq?: number}} = {}) =>
    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: HEAD, timestamp: PINNED_HEAD_AT, specVersion: 10200}]

export const genesisBlocks = ({where}: {where?: {height_eq?: number}} = {}) =>
    where?.height_eq === 0 ? [{height: 0, hash: GENESIS_HASH}] : [{height: 0, timestamp: null, specVersion: 10200}]

export const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

export const balanceRow = (who: object, balance: string, i: number) => ({
    ...who,
    balance,
    nonce: (i * 37) % 900,
    firstSeenBlock: 1_000 + i * 41_000,
    lastActiveBlock: HEAD - i * 1_300,
})

export const lockedRow = (who: object, {locked, frozen = locked, reserved = '0', balance = locked}: {locked: string; frozen?: string; reserved?: string; balance?: string}) => ({
    ...who,
    locked,
    frozen,
    reserved,
    balance,
})

export const transferDay = (who: object, day: string, {outVol = '0', outCnt = 0, inVol = '0', inCnt = 0}: {outVol?: string; outCnt?: number; inVol?: string; inCnt?: number}) => ({
    day,
    account: who,
    transferOutVolume: outVol,
    transfersOut: outCnt,
    transferInVolume: inVol,
    transfersIn: inCnt,
})

export const transferAllRow = (who: object, {outVol = '0', outCnt = 0, inVol = '0', inCnt = 0}: {outVol?: string; outCnt?: number; inVol?: string; inCnt?: number}) => ({
    ...who,
    transferOutVolume: outVol,
    transferOutCount: outCnt,
    transferInVolume: inVol,
    transferInCount: inCnt,
})

export const feeDay = (who: object, day: string, {treasury, miner, tip = '0'}: {treasury: string; miner: string; tip?: string}) => ({
    day,
    account: who,
    fees: String(BigInt(treasury) + BigInt(miner) + BigInt(tip)),
    feeTreasury: treasury,
    feeMiner: miner,
    tip,
})

export const feeAllRow = (who: object, {treasury, miner, tip = '0'}: {treasury: string; miner: string; tip?: string}) => ({
    ...who,
    feesPaid: String(BigInt(treasury) + BigInt(miner) + BigInt(tip)),
    feeTreasuryPaid: treasury,
    feeMinerPaid: miner,
    tipPaid: tip,
})

export const balanceStory = (
    rows: object[],
    {total = rows.length, issuanceTotal = issuance.issuanceTotal, searchParams}: {total?: number; issuanceTotal?: string | null; searchParams?: Record<string, string>} = {}
) =>
    pageStory(
        {
            accounts: rows,
            accountsConnection: {totalCount: total},
            dailyStats: issuanceTotal == null ? [] : [{issuanceTotal}],
        },
        searchParams ? {searchParams} : undefined
    )

export const lockedStory = (
    rows: object[],
    {total = rows.length, totalLocked = numn(52_530_589), searchParams = {tab: 'locked'}}: {total?: number; totalLocked?: string | null; searchParams?: Record<string, string>} = {}
) => {
    const issuanceTotal = BigInt(issuance.issuanceTotal)
    const locked = totalLocked == null ? 0n : BigInt(totalLocked)
    const issuanceTransferable = issuanceTotal > locked ? issuanceTotal - locked : 0n
    return pageStory(
        {
            accounts: ({limit = 20, offset = 0}: {limit?: number; offset?: number} = {}) => rows.slice(offset, offset + limit),
            accountsConnection: {totalCount: total},
            dailyStats: totalLocked == null ? [] : [{issuanceTotal: String(issuanceTotal > locked ? issuanceTotal : locked), issuanceTransferable: String(issuanceTransferable)}],
        },
        {searchParams}
    )
}

export const dayWindowStory = (rows: object[], searchParams: Record<string, string>) =>
    pageStory(
        {
            blocks: pinnedBlocks,
            accountDays: ({where}: {where?: {day_gte?: string}} = {}) => (where?.day_gte == null ? rows : rows.filter((r: any) => r.day >= where.day_gte!)),
        },
        {searchParams}
    )
