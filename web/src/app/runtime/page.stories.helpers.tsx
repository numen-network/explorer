import type {StoryObj} from '@storybook/nextjs-vite'
import {addRuntimes, runtimeAt} from '@/lib/runtime'
import data from '../../../../mock/data.js'
import {GENESIS_HASH, HEAD, squidId} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'
import {specVersions} from '../../../.storybook/specVersions'

export const SPEC_BLOCKS: Record<number, {firstBlock: number; timestamp: string | null; refIndex?: number; refTitle?: string; codeHash?: string}> = {
    100: {firstBlock: 0, timestamp: null},
    10000: {
        firstBlock: 120_000,
        timestamp: '2026-10-01T08:00:00.000Z',
        refIndex: 1,
        refTitle: 'Runtime v10000',
        codeHash: '0x1111111111111111111111111111111111111111111111111111111111111111',
    },
    10100: {
        firstBlock: 437_945,
        timestamp: '2026-11-03T12:46:09.000Z',
        refIndex: 3,
        refTitle: 'Runtime v10100',
        codeHash: '0x4b2de8bf7b0bcaf5f7602da227f713c225a173a6e8ea67dab35ece191a7dacb0',
    },
    10200: {
        firstBlock: 520_212,
        timestamp: '2026-11-13T01:43:28.000Z',
        refIndex: 5,
        refTitle: 'Runtime v10200',
        codeHash: '0x1cb71566357ad245360671f782302713b14b4609ceb8068f99528eae206d5095',
    },
}

export interface RuntimeSpecFixture {
    specVersion: number
    cloneFrom?: number
    firstBlock: number
    timestamp: string | null
    implVersion?: number
    transactionVersion?: number
    refIndex?: number
    refTitle?: string | null
    codeHash?: string
    extrinsicId?: string | null
    eventIndex?: number
}

export const ALL_FIXTURES: RuntimeSpecFixture[] = [100, 10000, 10100, 10200].map(specVersion => ({
    specVersion,
    ...SPEC_BLOCKS[specVersion],
}))

export interface RuntimeStoryOpts {
    versions?: RuntimeSpecFixture[]
    searchParams?: Record<string, string>
}

export function runtimeStory({versions = ALL_FIXTURES, searchParams = {}}: RuntimeStoryOpts = {}): StoryObj {
    const specsByVer = new Map(specVersions().map(v => [v.specVersion, v]))
    const runtimeVersionsRows = versions.map(v => {
        const base = specsByVer.get(v.cloneFrom ?? v.specVersion)!
        return {
            id: String(v.specVersion),
            specVersion: v.specVersion,
            specName: base.specName,
            implName: base.specName,
            implVersion: v.implVersion ?? 1,
            transactionVersion: v.transactionVersion ?? 1,
            firstBlock: v.firstBlock,
            metadata: base.metadata,
        }
    })
    const missingRuntimes = runtimeVersionsRows.filter(r => !runtimeAt(r.specVersion))
    if (missingRuntimes.length > 0) addRuntimes(missingRuntimes)

    const blocksByHeight = new Map<number, {height: number; hash: string; timestamp: string | null; specVersion: number}>()
    for (const v of versions) {
        blocksByHeight.set(v.firstBlock, {
            height: v.firstBlock,
            hash: v.firstBlock === 0 ? GENESIS_HASH : `0x${String(v.firstBlock).padStart(64, '0')}`,
            timestamp: v.timestamp,
            specVersion: v.specVersion,
        })
    }

    const codeEvents = versions
        .filter(v => v.firstBlock > 0)
        .map(v => {
            const height = v.firstBlock - 1
            const idx = v.eventIndex ?? 0
            return {
                id: squidId(height, idx),
                indexInBlock: idx,
                pallet: 'System',
                method: 'CodeUpdated',
                block: {height, timestamp: v.timestamp},
                extrinsic: v.extrinsicId ? {id: v.extrinsicId} : null,
            }
        })

    const upgradeRefs = versions
        .filter(v => v.firstBlock > 0 && v.refIndex != null)
        .map(v => ({
            index: v.refIndex!,
            title: v.refTitle ?? null,
            status: 'Approved',
            enactsAt: v.firstBlock - 1,
            enactmentStatus: 'Dispatched',
            proposalRuntime: {
                id: v.codeHash ?? `0x${String(v.specVersion).padStart(64, '0')}`,
                specVersion: v.specVersion,
            },
        }))

    return pageStory(
        {
            ...data,
            runtimeVersions: ({where}: {where?: {specVersion_in?: number[]}} = {}) =>
                where?.specVersion_in ? runtimeVersionsRows.filter(r => where.specVersion_in!.includes(r.specVersion)) : runtimeVersionsRows,
            blocks: ({where}: {where?: {height_in?: number[]; height_eq?: number}} = {}) => {
                if (where?.height_in) return where.height_in.map(h => blocksByHeight.get(h)).filter(Boolean)
                if (where?.height_eq === 0) return [blocksByHeight.get(0) ?? {height: 0, hash: GENESIS_HASH, timestamp: null, specVersion: 100}]
                if (where?.height_eq != null) return blocksByHeight.has(where.height_eq) ? [blocksByHeight.get(where.height_eq)] : []
                return [{height: HEAD, timestamp: '2026-12-07T12:00:00.000Z', specVersion: versions.at(-1)?.specVersion ?? 10200}]
            },
            events: ({where}: {where?: {blockHeight_in?: number[]; block?: {height_in?: number[]}}} = {}) => {
                const hs = where?.blockHeight_in ?? where?.block?.height_in
                return hs ? codeEvents.filter(e => hs.includes(e.block.height)) : codeEvents
            },
            referendums: ({where}: {where?: {proposalRuntime?: {specVersion_in?: number[]}}} = {}) =>
                where?.proposalRuntime?.specVersion_in
                    ? upgradeRefs.filter(r => where.proposalRuntime!.specVersion_in!.includes(r.proposalRuntime.specVersion))
                    : upgradeRefs,
        },
        {searchParams}
    )
}
