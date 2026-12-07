import type {StoryObj} from '@storybook/nextjs-vite'
import {runtimeAt} from '@/lib/runtime'
import data, {referenda} from '../../../../mock/data.js'
import {at, hashOf, HEAD, PEOPLE, squidId} from '../../../../mock/fixtures.js'
import {counted, listed, proposal} from '../../../../mock/fixtures/governance.js'
import {pageStory} from '../../../.storybook/page'

export const lookupId = (who: {id: string}) => ({__kind: 'Id', value: who.id})

export function moduleError(palletName: string, errorName: string, specVersion = 10000) {
    const meta = runtimeAt(specVersion)!.metadata
    if (meta.__kind !== 'V14') throw new Error('expected V14 metadata')
    const pallet = meta.value.pallets.find(p => p.name === palletName)!
    const def = meta.value.lookup.types.find(t => t.id === pallet.errors!.type)!.type.def
    const err = (def as {value: {variants: {name: string; index: number}[]}}).value.variants.find(v => v.name === errorName)!
    return {__kind: 'Module', value: {index: pallet.index, error: `0x${err.index.toString(16).padStart(2, '0')}000000`}}
}

export interface ScheduledTaskSpec {
    n: number
    when?: number
    index?: number
    status?: string
    origin?: unknown
    call?: unknown
    callHash?: string | null
    period?: number | null
    repetitions?: number | null
    scheduledBlock?: number
    endedBlock?: number | null
    endedIndexInBlock?: number | null
    result?: unknown
    referendum?: {index: number; title: string | null} | null
    preimage?: {id: string; status: string; len: number | null; notedBlock: number | null} | null
    periodicFailed?: boolean
    retryFailed?: boolean
}

export function scheduledTask({
    n,
    when = HEAD + 600 * (n + 1),
    index = 0,
    status = 'Scheduled',
    origin = {__kind: 'system', value: {__kind: 'Root'}},
    call,
    callHash = hashOf('task-call', n),
    period = null,
    repetitions = null,
    scheduledBlock = HEAD - 600 - n * 60,
    endedBlock = status === 'Scheduled' ? null : HEAD - 100 - n * 60,
    endedIndexInBlock = status === 'Scheduled' ? null : 1,
    result = status === 'Dispatched' ? {__kind: 'Ok'} : null,
    referendum = null,
    preimage = null,
    periodicFailed = false,
    retryFailed = false,
}: ScheduledTaskSpec) {
    const decoded = call ? proposal(call) : null
    return {
        id: squidId(scheduledBlock, 10 + n),
        when,
        index,
        status,
        name: referendum ? hashOf('enactment', referendum.index) : null,
        priority: referendum ? 63 : 128,
        origin,
        call: call ? {__kind: 'Inline', value: '0x00'} : callHash ? {__kind: 'Lookup', hash: callHash, len: 96} : null,
        callHash,
        callPallet: decoded?.proposalPallet ?? null,
        callMethod: decoded?.proposalMethod ?? null,
        calls: decoded?.proposalCalls ?? null,
        period,
        repetitions,
        totalRetries: null,
        remainingRetries: null,
        retryPeriod: null,
        scheduledBlock,
        scheduledAt: at(scheduledBlock),
        endedBlock,
        endedIndexInBlock,
        endedAt: endedBlock == null ? null : at(endedBlock),
        result,
        periodicFailed,
        retryFailed,
        extrinsic: referendum ? null : {id: squidId(scheduledBlock, 1)},
        endEvent: endedBlock == null || endedIndexInBlock == null ? null : {id: squidId(endedBlock, endedIndexInBlock), indexInBlock: endedIndexInBlock},
        preimage,
        referendum,
    }
}

export function schedulerStory({
    scheduled = [],
    executed = [],
    searchParams = {},
}: {
    scheduled?: ReturnType<typeof scheduledTask>[]
    executed?: ReturnType<typeof scheduledTask>[]
    searchParams?: Record<string, string>
} = {}): StoryObj {
    const allTasks = [...scheduled, ...executed]
    const knownAccounts = new Map(PEOPLE.map(a => [a.id, a]))
    return pageStory(
        {
            ...data,
            accounts: ({where}: {where?: {id_in?: string[]}}) => (where?.id_in ?? []).map(id => knownAccounts.get(id) ?? {id, identityDisplay: null}),
            referendums: listed(referenda),
            scheduledTasks: listed(allTasks),
            scheduledTasksConnection: counted(allTasks),
        },
        {searchParams}
    )
}
