import type {Decorator, StoryObj} from '@storybook/nextjs-vite'
import {WellKnownProvider} from '@/components/wellKnown'
import {ss58Encode} from '@/lib/ss58'
import data, {referenda} from '../../../../mock/data.js'
import {PRIME_KEY} from '../../../../mock/fixtures/accounts.js'
import {acct, at, chainInfo, GENESIS_HASH, HEAD, hex, PEOPLE, squidId} from '../../../../mock/fixtures.js'
import {bounty, counted, listed, spend} from '../../../../mock/fixtures/governance.js'
import {pageStory} from '../../../.storybook/page'

export {PRIME_KEY}

export const OLD_PRIME = acct(91)
export const EXTRA_PRIME = acct(92)
export const SINCE_BLOCK = 412_800
export const SINCE_ISO = '2026-10-31T18:12:00.000Z'

export const wellKnown: Decorator = Story => (
    <WellKnownProvider treasury={ss58Encode(chainInfo.treasuryAccount, chainInfo.ss58)} prime={ss58Encode(PRIME_KEY.id, chainInfo.ss58)} evmChainId={chainInfo.evmChainId}>
        <Story />
    </WellKnownProvider>
)

export interface PrimeCallSpec {
    height: number
    extIndex?: number
    address?: number[]
    pallet: string
    method: string
    args: Record<string, unknown>
    origin?: {id: string} | null
    signer?: {id: string; identityDisplay?: string | null} | null
    wrapper?: {pallet: string; method: string} | null
    success?: boolean | null
    events?: {pallet: string; method: string; args: unknown}[]
    specVersion?: number
    timestamp?: string
}

export function primeCall({
    height,
    extIndex = 1,
    address = [],
    pallet,
    method,
    args,
    origin = PRIME_KEY,
    signer = origin,
    wrapper = null,
    success = true,
    events = [],
    specVersion = 10200,
    timestamp = at(height),
}: PrimeCallSpec) {
    const extId = squidId(height, extIndex)
    const id = address.length > 0 ? `${extId}-${address.join('-')}` : extId
    return {
        id,
        address,
        pallet,
        method,
        args,
        success,
        origin,
        block: {height, timestamp, specVersion},
        extrinsic: origin === null && signer === null ? null : {id: extId, pallet: wrapper?.pallet ?? pallet, method: wrapper?.method ?? method, signer},
        subcalls: [],
        events,
    }
}

export function keyChangeEvent(height: number, indexInBlock: number, oldWho: {id: string}, newWho: {id: string}, extIndex: number | null = 1, timestamp = at(height)) {
    return {
        id: squidId(height, indexInBlock),
        indexInBlock,
        phase: extIndex == null ? 'Initialization' : 'ApplyExtrinsic',
        pallet: 'Prime',
        method: 'KeyChanged',
        args: {old: oldWho.id, new: newWho.id},
        extrinsic: extIndex == null ? null : {id: squidId(height, extIndex)},
        block: {height, timestamp, specVersion: 10200},
    }
}

export const lookupId = (who: {id: string}) => ({__kind: 'Id', value: who.id})
export const utf8Hex = (s: string) => hex(s)

const DEFAULT_BOUNTIES = [bounty(0, 'Active')]
const DEFAULT_SPENDS = [
    spend(0, 'SpendApproved', {referendum: null}),
    spend(2, 'AssetSpendApproved', {referendum: {index: 10, title: (referenda.find(r => r.index === 10) as {title?: string | null})?.title ?? null}}),
    spend(3, 'AssetSpendApproved', {referendum: {index: 3, title: null}}),
]
const DEFAULT_REGISTRARS = [
    {index: 0, account: PEOPLE[1]},
    {index: 1, account: null},
]

export interface PrimeStoryOpts {
    prime?: {since: number; account: object} | null
    calls?: ReturnType<typeof primeCall>[]
    keyChanges?: ReturnType<typeof keyChangeEvent>[]
    callCount?: number
    keyChangeCount?: number
    searchParams?: Record<string, string>
}

export function primeStory({
    prime = {since: SINCE_BLOCK, account: PRIME_KEY},
    calls = [],
    keyChanges = [keyChangeEvent(SINCE_BLOCK, 4, OLD_PRIME, PRIME_KEY, 1, SINCE_ISO)],
    callCount,
    keyChangeCount,
    searchParams = {},
}: PrimeStoryOpts = {}): StoryObj {
    const knownAccounts = new Map([...PEOPLE, PRIME_KEY, OLD_PRIME, EXTRA_PRIME].map(a => [a.id, a]))
    const eventsFn = ({where, orderBy, limit, offset = 0}: {where?: Record<string, unknown>; orderBy?: string[]; limit?: number; offset?: number} = {}) => {
        if (Array.isArray(where?.id_in)) return (where.id_in as string[]).map(id => ({id, indexInBlock: Number(/-(\d+)$/.exec(id)?.[1] ?? 0)}))
        const matched = keyChanges.filter(e => (!where?.pallet_eq || e.pallet === where.pallet_eq) && (!where?.method_eq || e.method === where.method_eq))
        const ordered = orderBy?.includes('blockHeight_ASC') || orderBy?.includes('block_height_ASC') ? matched.toReversed() : matched
        return limit == null ? ordered : ordered.slice(offset, offset + limit)
    }
    return pageStory(
        {
            ...data,
            primeStates: prime ? [prime] : [],
            calls: listed(calls),
            callsConnection: callCount != null ? {totalCount: callCount} : counted(calls),
            events: eventsFn,
            eventsConnection: keyChangeCount != null ? {totalCount: keyChangeCount} : counted(keyChanges),
            accounts: ({where}: {where?: {id_in?: string[]}}) => (where?.id_in ?? []).map(id => knownAccounts.get(id) ?? {id, identityDisplay: null}),
            referendums: listed(referenda),
            bounties: listed(DEFAULT_BOUNTIES),
            treasurySpends: listed(DEFAULT_SPENDS),
            registrars: listed(DEFAULT_REGISTRARS),
            blocks: ({where}: {where?: {height_eq?: number; timestamp_in?: string[]}} = {}) => {
                if (where?.timestamp_in != null) return []
                if (where?.height_eq === 0) return [{height: 0, hash: GENESIS_HASH, timestamp: null, specVersion: 100}]
                if (where?.height_eq != null) {
                    return [{height: where.height_eq, timestamp: where.height_eq === prime?.since ? SINCE_ISO : at(where.height_eq), specVersion: 10200}]
                }
                return [{height: HEAD, timestamp: new Date().toISOString(), specVersion: 10200}]
            },
        },
        {searchParams}
    )
}
