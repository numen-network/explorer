import type {RequestHandler} from 'msw'
import {HEAD, PEOPLE, hashOf, paged} from '../../../../../mock/fixtures.js'
import {evmTxHash, heartbeat, mined, pick, timestampSet, vestingPayout} from '../../../../../mock/fixtures/blocks.js'
import {expectInContentBox} from '../../../../.storybook/fit'
import {pageStory} from '../../../../.storybook/page'

type Picked = ReturnType<typeof pick>
export type Spec = Parameters<typeof mined>[1][number]

export const H = HEAD - 120

export const of = (spec: Spec) => pick(mined(H, [timestampSet, spec]), 1)

export function detail(
    {extrinsics, calls, events, transfers = [], multisigOps = []}: Picked,
    {tab = '', page = '1', evm = false, prev = null as string | null, next = null as string | null, msw = [] as RequestHandler[]} = {}
) {
    const [x, ...rest] = extrinsics
    const totalVolume = String(transfers.reduce((sum: bigint, t: {amount: string}) => sum + BigInt(t.amount), 0n))
    const resolved = [{...x, transferCount: transfers.length, transferVolume: totalVolume}, ...rest]
    const data = {
        extrinsics: ({where}: {where?: {id_lt?: string; id_gt?: string}}) =>
            where?.id_lt ? (prev ? [{id: prev}] : []) : where?.id_gt ? (next ? [{id: next}] : []) : resolved,
        transfers: paged(transfers),
        transfersConnection: {totalCount: transfers.length},
        calls: (args: {where?: {pallet_eq?: string; method_eq?: string; method_in?: string[]}; offset?: number; limit: number}) => {
            if (args.where?.method_eq === 'note_preimage') return calls.filter((c: {method: string}) => c.method === 'note_preimage')
            if (args.where?.pallet_eq && args.where?.method_in) {
                return calls.filter((c: {pallet: string; method: string}) => c.pallet === args.where!.pallet_eq && args.where!.method_in!.includes(c.method))
            }
            return paged(calls)(args)
        },
        callsConnection: {totalCount: calls.length},
        events: (args: {where?: {pallet_eq?: string}; offset?: number; limit: number}) => (args.where?.pallet_eq ? events.filter((e: {pallet: string}) => e.pallet === args.where!.pallet_eq) : paged(events)(args)),
        eventsConnection: {totalCount: events.length},
        multisigOps: ({where}: {where?: {id_in?: string[]}}) => (where?.id_in ? multisigOps.filter((o: {id: string}) => where.id_in!.includes(o.id)) : multisigOps),
        accounts: ({where}: {where?: {id_in?: string[]}}) => PEOPLE.filter(p => !where?.id_in || where.id_in.includes(p.id)),
        evmTransactions: evm ? [{id: evmTxHash(H)}] : [],
    }
    return pageStory(data, {params: {id: `${x.block.height}-${x.indexInBlock}`}, searchParams: {tab, page}, msw})
}

// each call row keeps whatever its lines hold, from its name and event count
// to the events it raised, clear of its padding
export function expectCallRowsFit(root: HTMLElement) {
    for (const row of root.querySelectorAll('[data-slot=collapsible]')) expectInContentBox(row, ...row.querySelectorAll('[data-slot=collapsible-trigger] > *, [data-slot=collapsible-content] > * > *'))
}

export const payout = pick(mined(H, [timestampSet, heartbeat, vestingPayout]), 2)

export const wasm = '0x' + Array.from({length: 31_250}, (_, i) => hashOf('wasm', i).slice(2)).join('')
