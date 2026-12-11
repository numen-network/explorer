import type {MultisigStep} from '@/lib/gql'
import {account, at, base, hashOf, HEAD, numn, PEOPLE, person, squidId} from '../../../../../mock/fixtures.js'
import {multisigCall, SIGNATORIES} from '../../../../../mock/fixtures/accounts.js'
import {batchAll, NOT_VOTER} from '../../../../../mock/fixtures/blocks.js'
import {pageStory} from '../../../../.storybook/page'

export const MSIG_ACCOUNT = person(4)
export const OP_SIGNATORIES = SIGNATORIES

export const SPEC_VERSION = 10200

export interface OpFixture {
    id: string
    callHash: string
    deposit: string | null
    approvals: string[]
    threshold: number
    signatories: string[]
    status: string
    result: unknown
    createdBlock: number
    updatedBlock: number
    multisig: (typeof PEOPLE)[number]
    depositor: (typeof PEOPLE)[number]
    call: {id: string; pallet: string; method: string; block: {specVersion: number}; extrinsic: {id: string} | null} | null
    timeline: MultisigStep[]
}

export function opWithCall(spec: unknown, multisig = MSIG_ACCOUNT, height = HEAD - 120) {
    const tree = multisigCall(multisig, spec, height)
    const call = {...tree.call, block: {specVersion: SPEC_VERSION}}
    return {call, calls: tree.calls}
}

export function makeTimeline(approvals: string[], status: string, createdBlock: number, updatedBlock: number): MultisigStep[] {
    const steps: {name: string; account: string; block: number; indexInBlock: number}[] = approvals.map((who, i) => ({
        name: i === 0 ? 'Multisig.NewMultisig' : 'Multisig.MultisigApproval',
        account: who,
        block: createdBlock + i * 240,
        indexInBlock: 3 + i,
    }))
    if (status === 'MultisigExecuted') {
        steps.at(-1)!.name = 'Multisig.MultisigExecuted'
        steps.at(-1)!.block = updatedBlock
    }
    if (status === 'MultisigCancelled') {
        steps.push({name: 'Multisig.MultisigCancelled', account: approvals[0], block: updatedBlock, indexInBlock: 4})
    }
    return steps.map(s => ({
        event: squidId(s.block, s.indexInBlock),
        name: s.name,
        account: s.account,
        block: s.block,
        timestamp: at(s.block),
        extrinsic: squidId(s.block, 1),
    }))
}

export function makeOp(overrides: Partial<OpFixture> = {}): OpFixture {
    const createdBlock = overrides.createdBlock ?? HEAD - 1200
    const updatedBlock = overrides.updatedBlock ?? HEAD - 300
    const signatories = overrides.signatories ?? OP_SIGNATORIES
    const approvals = overrides.approvals ?? signatories.slice(0, 2)
    const status = overrides.status ?? 'MultisigApproval'
    const multisig = overrides.multisig ?? MSIG_ACCOUNT
    const callHash = overrides.callHash ?? hashOf('msig-detail', status, approvals.length)
    const id = overrides.id ?? `${multisig.id}-${callHash}-${createdBlock}-1`
    const depositor = overrides.depositor ?? (PEOPLE.find(p => p.id === approvals[0]) ?? {id: approvals[0], identityDisplay: null})
    const deposit = overrides.deposit !== undefined ? overrides.deposit : status === 'NewMultisig' || status === 'MultisigApproval' ? numn(20.088) : null
    const timeline = overrides.timeline ?? makeTimeline(approvals, status, createdBlock, updatedBlock)
    return {
        id,
        callHash,
        deposit,
        approvals,
        threshold: 3,
        signatories,
        status,
        result: null,
        createdBlock,
        updatedBlock,
        multisig,
        depositor,
        call: null,
        ...overrides,
        timeline,
    }
}

export const FAILED_RESULT = {__kind: 'Err', value: NOT_VOTER}
export const BAD_ORIGIN_RESULT = {__kind: 'Err', value: {__kind: 'BadOrigin'}}

export const defaultBatch = () => opWithCall(batchAll)

export function extraSignatories(n: number): string[] {
    return Array.from({length: n}, (_, i) => (i < PEOPLE.length ? PEOPLE[i].id : account(500 + i)))
}

export function detail(
    op: OpFixture,
    {calls = [], tab = '', refs = PEOPLE, blockSpec}: {calls?: object[]; tab?: string; refs?: (typeof PEOPLE)[number][]; blockSpec?: number | null} = {}
) {
    // eventsByIds returns steps in TIMELINE_ORDER (newest first)
    const events = [...op.timeline].reverse().map(s => ({
        id: s.event,
        indexInBlock: Number(s.event.split('-').at(-1)),
        args: {},
        extrinsic: s.extrinsic ? {id: s.extrinsic} : null,
        call: null,
    }))
    return pageStory(
        {
            multisigOpById: op,
            ...(blockSpec !== undefined && {
                blocks: ({where}: {where?: {height_eq?: number; timestamp_in?: string[]}} = {}) =>
                    where?.height_eq === op.updatedBlock
                        ? blockSpec == null
                            ? []
                            : [{height: op.updatedBlock, specVersion: blockSpec}]
                        : base.blocks({where}),
            }),
            accounts: ({where}: {where?: {id_in?: string[]}}) => (where?.id_in ? refs.filter(a => where.id_in!.includes(a.id)) : refs),
            calls: ({where, limit}: {where?: {id_startsWith?: string}; limit?: number}) => {
                const matched = where?.id_startsWith ? calls.filter((c: {id?: string}) => c.id?.startsWith(where.id_startsWith!)) : calls
                return limit != null ? matched.slice(0, limit) : matched
            },
            callsConnection: ({where}: {where?: {id_startsWith?: string}}) => {
                const matched = where?.id_startsWith ? calls.filter((c: {id?: string}) => c.id?.startsWith(where.id_startsWith!)) : calls
                return {totalCount: matched.length}
            },
            events: ({where}: {where?: {id_in?: string[]}}) => (where?.id_in ? events.filter(e => where.id_in!.includes(e.id)) : events),
        },
        {params: {id: op.id}, searchParams: tab ? {tab} : {}}
    )
}
